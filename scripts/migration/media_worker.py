"""Run image checks with a deadline and bounded, fail-closed cleanup."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from time import monotonic

from media_safety import (
    FatalMediaCleanupError,
    ImageDimensions,
    MediaLimits,
    MediaWorkSlots,
    validate_image_dimensions,
    validate_source_size,
)

WORKER_PATH = Path(__file__).with_name('sharp_image_worker.mjs')
CLEANUP_WAIT_SECONDS = 1.0


def _kill_and_reap(process: subprocess.Popen[bytes]) -> None:
    try:
        process.kill()
    except BaseException as kill_error:
        # A failed signal is not proof of exit; bounded wait below decides.
        kill_failure = kill_error
    else:
        kill_failure = None
    try:
        process.wait(timeout=CLEANUP_WAIT_SECONDS)
    except BaseException as wait_error:
        reason = (
            'termination could not be confirmed within the bounded cleanup wait '
            f'of {CLEANUP_WAIT_SECONDS:g} seconds'
        )
        if kill_failure is not None:
            reason += f' after kill raised {type(kill_failure).__name__}'
        raise FatalMediaCleanupError(process.pid, reason) from wait_error
    finally:
        for stream in (process.stdin, process.stdout, process.stderr):
            if stream is not None and not stream.closed:
                try:
                    stream.close()
                except BaseException:
                    pass


class MediaWorkerError(ValueError):
    """The image worker could not validate the synthetic fixture."""


def inspect_image_bytes(
    image_bytes: bytes,
    limits: MediaLimits,
    slots: MediaWorkSlots,
    *,
    worker_path: Path = WORKER_PATH,
) -> dict[str, int]:
    """Validate and fully decode bytes in a killable Sharp child process.

    The one deadline covers admission wait, child lifetime, stdin transfer, and
    decoding after process creation. Failure cleanup can add up to one bounded
    grace period; if exit cannot be confirmed, admission is permanently
    disabled for this slot set and a fatal error stops planner work. Archive
    preparation and OS process creation are outside the interruptible boundary.
    """
    validate_source_size(len(image_bytes), limits)
    deadline = monotonic() + limits.max_processing_seconds
    command = [
        'node',
        str(worker_path),
        str(limits.max_width),
        str(limits.max_height),
        str(limits.max_pixels),
    ]
    with slots.hold(timeout_seconds=deadline - monotonic()):
        process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env={
                'PATH': os.environ.get('PATH', ''),
                'NODE_OPTIONS': '--max-old-space-size=256',
            },
        )
        try:
            remaining = deadline - monotonic()
            if remaining <= 0:
                raise TimeoutError('media processing deadline elapsed during worker startup')
            stdout, _ = process.communicate(input=image_bytes, timeout=remaining)
        except subprocess.TimeoutExpired as error:
            _kill_and_reap(process)
            raise TimeoutError('media worker exceeded its deadline and was terminated') from error
        except BaseException:
            _kill_and_reap(process)
            raise

    if monotonic() > deadline:
        raise TimeoutError('media worker exceeded its deadline')
    if process.returncode != 0:
        raise MediaWorkerError('image worker rejected the input or failed to decode it')
    try:
        metadata = json.loads(stdout.decode('utf-8'))
        dimensions = ImageDimensions(metadata['width'], metadata['height'])
        frame_pixels = validate_image_dimensions(dimensions, limits)
        pages = metadata['pages']
        if isinstance(pages, bool) or not isinstance(pages, int) or pages <= 0:
            raise ValueError('image worker returned invalid frame count')
        if pages > limits.max_pixels // frame_pixels:
            raise ValueError('image frame aggregate exceeds pixel limit')
        pixels = frame_pixels * pages
        if metadata['pixels'] != pixels:
            raise ValueError('image worker returned inconsistent aggregate pixels')
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as error:
        raise MediaWorkerError('image worker returned invalid metadata') from error
    return {
        'width': dimensions.width,
        'height': dimensions.height,
        'pages': pages,
        'pixels': pixels,
    }
