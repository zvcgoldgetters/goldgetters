import threading
import time
import unittest

from media_safety import (
    ImageDimensions,
    MediaLimits,
    MediaWorkSlots,
    validate_image_dimensions,
    validate_processing_time,
    validate_source_size,
)


class MediaSafetyTests(unittest.TestCase):
    def setUp(self):
        self.limits = MediaLimits()

    def test_accepts_dimensions_at_pixel_and_edge_limits(self):
        self.assertEqual(validate_image_dimensions(ImageDimensions(5000, 8000), self.limits), 40_000_000)

    def test_rejects_dimensions_that_exceed_edge_or_decoded_pixel_limit(self):
        with self.assertRaisesRegex(ValueError, 'dimensions exceed'):
            validate_image_dimensions(ImageDimensions(16_001, 1), self.limits)
        with self.assertRaisesRegex(ValueError, 'pixel count exceeds'):
            validate_image_dimensions(ImageDimensions(8000, 6000), self.limits)

    def test_rejects_invalid_dimensions_and_oversized_source(self):
        for dimensions in (ImageDimensions(0, 1), ImageDimensions(True, 1)):
            with self.subTest(dimensions=dimensions), self.assertRaises(ValueError):
                validate_image_dimensions(dimensions, self.limits)
        with self.assertRaisesRegex(ValueError, 'byte limit'):
            validate_source_size(self.limits.max_source_bytes + 1, self.limits)
        with self.assertRaises(ValueError):
            MediaLimits(max_concurrent=0)

    def test_processing_deadline_is_enforced_by_caller_checkpoint(self):
        validate_processing_time(100, self.limits, now=129.9)
        with self.assertRaises(TimeoutError):
            validate_processing_time(100, self.limits, now=130.1)

    def test_rejects_non_finite_limits_and_processing_timestamps(self):
        for value in (float('nan'), float('inf'), float('-inf')):
            with self.subTest(limit=value), self.assertRaises(ValueError):
                MediaLimits(max_processing_seconds=value)
            with self.subTest(queue_timeout=value), self.assertRaises(ValueError):
                MediaWorkSlots(self.limits, queue_timeout_seconds=value)
            with self.subTest(started_at=value), self.assertRaises(ValueError):
                validate_processing_time(value, self.limits, now=0)
            with self.subTest(now=value), self.assertRaises(ValueError):
                validate_processing_time(0, self.limits, now=value)

    def test_work_slots_cap_concurrency_and_release_after_exception(self):
        slots = MediaWorkSlots(MediaLimits(max_concurrent=1), queue_timeout_seconds=0.01)
        entered = threading.Event()
        release = threading.Event()

        def hold_slot():
            with slots:
                entered.set()
                release.wait(timeout=1)

        worker = threading.Thread(target=hold_slot)
        worker.start()
        self.assertTrue(entered.wait(timeout=1))
        try:
            with self.assertRaises(TimeoutError):
                with slots:
                    self.fail('second concurrent operation entered')
        finally:
            release.set()
            worker.join(timeout=1)
        with self.assertRaisesRegex(RuntimeError, 'synthetic failure'):
            with slots:
                raise RuntimeError('synthetic failure')
        with slots:
            pass


if __name__ == '__main__':
    unittest.main()
