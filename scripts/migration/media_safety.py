"""Fail-closed resource checks for the synthetic planner and future importer.

These helpers validate byte counts, decoder metadata, elapsed time, and
per-instance admission. They do not transform, upload, or persist media.
Decoding must happen in a terminable worker, and the caller must check
dimensions before full pixel buffers are allocated.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from math import isfinite
from threading import BoundedSemaphore, Lock
from time import monotonic


def _is_finite_number(value: object) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    try:
        return isfinite(value)
    except OverflowError:
        return False


@dataclass(frozen=True)
class MediaLimits:
    max_source_bytes: int = 100 * 1024 * 1024
    max_width: int = 16_000
    max_height: int = 16_000
    max_pixels: int = 40_000_000
    max_processing_seconds: float = 30.0
    max_concurrent: int = 2

    def __post_init__(self) -> None:
        for name in ('max_source_bytes', 'max_width', 'max_height', 'max_pixels', 'max_concurrent'):
            value = getattr(self, name)
            if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
                raise ValueError(f'{name} must be a positive integer')
        if not _is_finite_number(self.max_processing_seconds) or self.max_processing_seconds <= 0:
            raise ValueError('max_processing_seconds must be a positive finite number')


@dataclass(frozen=True)
class ImageDimensions:
    width: int
    height: int


class FatalMediaCleanupError(RuntimeError):
    """A worker may still be alive; this slot set must not admit more work."""

    def __init__(self, worker_pid: int, reason: str):
        self.worker_pid = worker_pid
        super().__init__(
            f'Fatal media worker cleanup failure for pid {worker_pid}: {reason}'
        )


def validate_source_size(size_bytes: int, limits: MediaLimits) -> None:
    if isinstance(size_bytes, bool) or not isinstance(size_bytes, int) or size_bytes < 0:
        raise ValueError('source size must be a non-negative integer')
    if size_bytes > limits.max_source_bytes:
        raise ValueError('source exceeds byte limit')


def validate_image_dimensions(dimensions: ImageDimensions, limits: MediaLimits) -> int:
    """Return estimated decoded pixels after validating dimensions, before decode."""
    width, height = dimensions.width, dimensions.height
    if any(isinstance(value, bool) or not isinstance(value, int) or value <= 0 for value in (width, height)):
        raise ValueError('image dimensions must be positive integers')
    if width > limits.max_width or height > limits.max_height:
        raise ValueError('image dimensions exceed limit')
    pixels = width * height
    if pixels > limits.max_pixels:
        raise ValueError('image pixel count exceeds limit')
    return pixels


def validate_processing_time(started_at: float, limits: MediaLimits, now: float | None = None) -> None:
    """Fail after the processing deadline; callers must abort their worker on failure."""
    current_time = monotonic() if now is None else now
    if not _is_finite_number(started_at) or not _is_finite_number(current_time):
        raise ValueError('processing timestamps must be finite numbers')
    elapsed = current_time - started_at
    if elapsed < 0:
        raise ValueError('processing start time is in the future')
    if elapsed > limits.max_processing_seconds:
        raise TimeoutError('media processing exceeded time limit')


class MediaWorkSlots:
    """Bound per-instance work; fatal cleanup permanently disables admission."""

    def __init__(self, limits: MediaLimits, queue_timeout_seconds: float | None = None):
        self._slots = BoundedSemaphore(limits.max_concurrent)
        self._failure_lock = Lock()
        self._fatal_failure: FatalMediaCleanupError | None = None
        self._queue_timeout = (
            limits.max_processing_seconds if queue_timeout_seconds is None else queue_timeout_seconds
        )
        if not _is_finite_number(self._queue_timeout) or self._queue_timeout <= 0:
            raise ValueError('queue_timeout_seconds must be a positive finite number')

    def _acquire(self, timeout_seconds: float) -> None:
        self._raise_if_failed()
        if not _is_finite_number(timeout_seconds) or timeout_seconds <= 0:
            raise TimeoutError('media processing deadline elapsed before admission')
        if not self._slots.acquire(timeout=timeout_seconds):
            raise TimeoutError('media processing concurrency limit queue timed out')
        try:
            self._raise_if_failed()
        except FatalMediaCleanupError:
            self._slots.release()
            raise

    def _raise_if_failed(self) -> None:
        with self._failure_lock:
            failure = self._fatal_failure
        if failure is not None:
            raise FatalMediaCleanupError(
                failure.worker_pid,
                f'admission is disabled after an earlier cleanup failure: {failure}',
            ) from failure

    def _mark_failed(self, failure: FatalMediaCleanupError) -> None:
        with self._failure_lock:
            if self._fatal_failure is None:
                self._fatal_failure = failure

    @contextmanager
    def hold(self, timeout_seconds: float | None = None):
        """Hold a slot within both its queue limit and the caller's budget."""
        if timeout_seconds is None:
            effective_timeout = self._queue_timeout
        else:
            if not _is_finite_number(timeout_seconds) or timeout_seconds <= 0:
                raise TimeoutError('media processing deadline elapsed before admission')
            effective_timeout = min(self._queue_timeout, timeout_seconds)
        self._acquire(effective_timeout)
        retain_capacity = False
        try:
            yield self
        except FatalMediaCleanupError as error:
            self._mark_failed(error)
            retain_capacity = True
            raise
        finally:
            if not retain_capacity:
                self._slots.release()

    def __enter__(self) -> MediaWorkSlots:
        self._acquire(self._queue_timeout)
        return self

    def __exit__(self, exc_type: object, exc: object, traceback: object) -> None:
        if isinstance(exc, FatalMediaCleanupError):
            self._mark_failed(exc)
        else:
            self._slots.release()
