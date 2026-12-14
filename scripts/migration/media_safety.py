"""Fail-closed resource checks for a future Drupal media importer.

These helpers are deliberately separate from the dry-run planner: they do not
decode, transform, upload, or persist media. Callers must inspect dimensions
with the same decoder that will process the image, then apply these limits
before allocating decoded pixel buffers.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from threading import BoundedSemaphore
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
    """Bound active work and queue wait; always release the slot on exit."""

    def __init__(self, limits: MediaLimits, queue_timeout_seconds: float | None = None):
        self._slots = BoundedSemaphore(limits.max_concurrent)
        self._queue_timeout = (
            limits.max_processing_seconds if queue_timeout_seconds is None else queue_timeout_seconds
        )
        if not _is_finite_number(self._queue_timeout) or self._queue_timeout <= 0:
            raise ValueError('queue_timeout_seconds must be a positive finite number')

    def __enter__(self) -> MediaWorkSlots:
        if not self._slots.acquire(timeout=self._queue_timeout):
            raise TimeoutError('media processing concurrency limit queue timed out')
        return self

    def __exit__(self, exc_type: object, exc: object, traceback: object) -> None:
        self._slots.release()
