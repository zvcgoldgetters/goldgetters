import base64
import io
import json
import os
import struct
import subprocess
import sys
import tarfile
import threading
import tempfile
import time
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

import media_worker
import plan_drupal_media
from media_safety import FatalMediaCleanupError, MediaLimits, MediaWorkSlots
from media_worker import CLEANUP_WAIT_SECONDS, MediaWorkerError, inspect_image_bytes
from plan_drupal_media import digest_file, validate_planned_images


def png_chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def synthetic_png(width=2, height=2):
    header = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    rows = b''.join(b'\x00' + bytes([30, 60, 90, 255]) * width for _ in range(height))
    return (
        b'\x89PNG\r\n\x1a\n'
        + png_chunk(b'IHDR', header)
        + png_chunk(b'IDAT', zlib.compress(rows))
        + png_chunk(b'IEND', b'')
    )


def synthetic_animated_gif():
    return base64.b64decode(
        'R0lGODlhAQABAIAAAExpcf8AACH/C05FVFNDQVBFMi4wAwEAAAAh+QQFCgAAACwAAAAAAQABAAACAkwB'
        'ACH5BAUKAAAALAAAAAABAAEAgExpcQD/AAICTAEAOw=='
    )


def corrupt_later_gif_frame(gif_bytes):
    image = bytearray(gif_bytes)
    offset = 13
    packed = image[10]
    if packed & 0x80:
        offset += 3 * (2 ** ((packed & 0x07) + 1))
    frame_index = 0
    while offset < len(image):
        marker = image[offset]
        offset += 1
        if marker == 0x3B:
            break
        if marker == 0x21:
            offset += 1
            while image[offset] != 0:
                offset += image[offset] + 1
            offset += 1
            continue
        if marker != 0x2C:
            raise ValueError('invalid synthetic GIF marker')
        offset += 8
        descriptor_flags = image[offset]
        offset += 1
        if descriptor_flags & 0x80:
            offset += 3 * (2 ** ((descriptor_flags & 0x07) + 1))
        offset += 1
        block_length = image[offset]
        offset += 1
        if frame_index == 1:
            image[offset:offset + block_length] = b'\xff' * block_length
            return bytes(image)
        offset += block_length
        while image[offset] != 0:
            block_length = image[offset]
            offset += block_length + 1
        offset += 1
        frame_index += 1
    raise ValueError('synthetic GIF did not contain a second frame')


def write_hung_worker(path, marker_path):
    path.write_text(
        "import fs from 'node:fs';\n"
        f"fs.writeFileSync({json.dumps(str(marker_path))}, String(process.pid));\n"
        'setInterval(() => {}, 1000);\n'
    )


class MediaWorkerTests(unittest.TestCase):
    def test_synthetic_image_is_fully_decoded_with_bounded_metadata(self):
        limits = MediaLimits(max_processing_seconds=5)
        result = inspect_image_bytes(synthetic_png(), limits, MediaWorkSlots(limits))

        self.assertEqual(result, {'width': 2, 'height': 2, 'pages': 1, 'pixels': 4})

    def test_decodes_all_synthetic_frames_and_rejects_a_corrupt_later_frame(self):
        limits = MediaLimits(max_processing_seconds=5)
        valid = inspect_image_bytes(
            synthetic_animated_gif(), limits, MediaWorkSlots(limits)
        )
        self.assertEqual(valid, {'width': 1, 'height': 1, 'pages': 2, 'pixels': 2})

        corrupted = corrupt_later_gif_frame(synthetic_animated_gif())
        with self.assertRaisesRegex(MediaWorkerError, 'rejected'):
            inspect_image_bytes(corrupted, limits, MediaWorkSlots(limits))

    def test_aggregate_frame_pixels_are_bounded(self):
        limits = MediaLimits(max_pixels=1, max_processing_seconds=5)
        with self.assertRaisesRegex(MediaWorkerError, 'rejected'):
            inspect_image_bytes(synthetic_animated_gif(), limits, MediaWorkSlots(limits))

    def test_planner_worker_keeps_all_source_ids_and_performs_no_writes(self):
        image = synthetic_png()
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / 'synthetic.tar.gz'
            with tarfile.open(archive_path, 'w:gz') as archive:
                for name in ('files/a.png', 'files/b.png'):
                    member = tarfile.TarInfo(name)
                    member.size = len(image)
                    archive.addfile(member, io.BytesIO(image))
            plan = {
                'objects': [{
                    'mime': 'image/png',
                    'sha256': 'a' * 64,
                    'sources': [
                        {'fid': 21, 'archive_path': 'files/a.png'},
                        {'fid': 22, 'archive_path': 'files/b.png'},
                    ],
                }],
            }

            report = validate_planned_images(plan, archive_path)

        self.assertEqual(report['validated_objects'][0]['source_ids'], ['21', '22'])
        self.assertTrue(report['validated_objects'][0]['fully_decoded'])
        self.assertEqual(report['summary'], {
            'validated_objects': 1,
            'issues': 0,
            'skipped_objects': 0,
        })
        self.assertTrue(report['dry_run_only'])
        self.assertFalse(report['payload_writes_performed'])
        self.assertFalse(report['storage_writes_performed'])
        self.assertFalse(report['deletions_performed'])
        self.assertFalse(report['temporary_files_created'])
        self.assertFalse(report['resource_limits']['native_memory_hard_cap'])

    def test_cli_runs_the_optional_synthetic_worker_dry_run(self):
        image = synthetic_png()
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / 'synthetic.tar.gz'
            with tarfile.open(archive_path, 'w:gz') as archive:
                for fid, name in ((21, 'files/a.png'), (22, 'files/b.png')):
                    member = tarfile.TarInfo(name)
                    member.size = len(image)
                    archive.addfile(member, io.BytesIO(image))
            inventory_path = Path(directory) / 'inventory.json'
            output_path = Path(directory) / 'plan.json'
            inventory_path.write_text(json.dumps({
                'files_export': {
                    'sha256': digest_file(archive_path),
                    'managed_files': [
                        {
                            'fid': fid,
                            'archive_path': name,
                            'uri': f'public://{name.rsplit("/", 1)[-1]}',
                            'filemime': 'image/png',
                            'filesize': len(image),
                            'archive_category': 'source_candidate',
                            'references': [{'entity_id': fid, 'table': 'synthetic'}],
                        }
                        for fid, name in ((21, 'files/a.png'), (22, 'files/b.png'))
                    ],
                    'dangling_file_references': [],
                },
            }))

            result = subprocess.run(
                [
                    sys.executable,
                    str(Path(__file__).with_name('plan_drupal_media.py')),
                    '--inventory', str(inventory_path),
                    '--archive', str(archive_path),
                    '--output', str(output_path),
                    '--validate-synthetic-images',
                ],
                check=False,
                capture_output=True,
                text=True,
            )

            self.assertEqual(result.returncode, 0, result.stderr)
            report = json.loads(output_path.read_text())
            output_mode = output_path.stat().st_mode & 0o777

        self.assertEqual(report['image_validation']['summary'], {
            'validated_objects': 1,
            'issues': 0,
            'skipped_objects': 0,
        })
        self.assertEqual(report['image_validation']['validated_objects'][0]['source_ids'], ['21', '22'])
        self.assertEqual(output_mode, 0o600)

    def test_worker_deadline_covers_queue_and_child_time_with_one_budget(self):
        limits = MediaLimits(max_processing_seconds=1.5, max_concurrent=1)
        slots = MediaWorkSlots(limits, queue_timeout_seconds=1.5)
        with tempfile.TemporaryDirectory() as directory:
            marker = Path(directory) / 'worker-started'
            worker = Path(directory) / 'hung_worker.mjs'
            write_hung_worker(worker, marker)
            entered = threading.Event()
            release = threading.Event()

            def hold_slot():
                with slots:
                    entered.set()
                    release.wait(timeout=3)

            holder = threading.Thread(target=hold_slot)
            holder.start()
            self.assertTrue(entered.wait(timeout=1))

            def release_slot():
                time.sleep(0.8)
                release.set()

            releaser = threading.Thread(target=release_slot)
            releaser.start()
            started_at = time.monotonic()
            try:
                with self.assertRaisesRegex(TimeoutError, 'deadline'):
                    inspect_image_bytes(b'synthetic', limits, slots, worker_path=worker)
            finally:
                release.set()
                holder.join(timeout=1)
                releaser.join(timeout=1)
            elapsed = time.monotonic() - started_at
            worker_pid = int(marker.read_text())
            with self.assertRaises(ProcessLookupError):
                os.kill(worker_pid, 0)
            self.assertLess(elapsed, 2.0)

        with slots:
            pass

    def test_deadline_terminates_worker_stalled_during_stdin_preparation(self):
        limits = MediaLimits(max_processing_seconds=1.5)
        slots = MediaWorkSlots(limits)
        with tempfile.TemporaryDirectory() as directory:
            marker = Path(directory) / 'worker-started'
            worker = Path(directory) / 'stalled_stdin_worker.mjs'
            write_hung_worker(worker, marker)
            image_bytes = b'x' * (8 * 1024 * 1024)
            with self.assertRaisesRegex(TimeoutError, 'deadline'):
                inspect_image_bytes(image_bytes, limits, slots, worker_path=worker)
            worker_pid = int(marker.read_text())
            with self.assertRaises(ProcessLookupError):
                os.kill(worker_pid, 0)

        with slots:
            pass

    def test_unexpected_communication_error_reaps_worker_before_slot_reuse(self):
        limits = MediaLimits(max_processing_seconds=5)
        slots = MediaWorkSlots(limits)
        with tempfile.TemporaryDirectory() as directory:
            marker = Path(directory) / 'worker-started'
            worker = Path(directory) / 'hung_worker.mjs'
            write_hung_worker(worker, marker)
            original_communicate = subprocess.Popen.communicate
            first_call = True

            def fail_first_communication(process, *args, **kwargs):
                nonlocal first_call
                if first_call and process.args[1] == str(worker):
                    first_call = False
                    deadline = time.monotonic() + 2
                    while not marker.exists() and time.monotonic() < deadline:
                        time.sleep(0.01)
                    self.assertTrue(marker.exists(), 'synthetic worker did not start')
                    raise OSError('synthetic communication failure')
                return original_communicate(process, *args, **kwargs)

            with patch.object(subprocess.Popen, 'communicate', fail_first_communication):
                with self.assertRaisesRegex(OSError, 'synthetic communication failure'):
                    inspect_image_bytes(b'synthetic', limits, slots, worker_path=worker)

            worker_pid = int(marker.read_text())
            with self.assertRaises(ProcessLookupError):
                os.kill(worker_pid, 0)
            with slots:
                pass

    def test_configured_queue_timeout_caps_worker_admission_wait(self):
        limits = MediaLimits(max_processing_seconds=1, max_concurrent=1)
        slots = MediaWorkSlots(limits, queue_timeout_seconds=0.05)
        entered = threading.Event()
        release = threading.Event()

        def hold_slot():
            with slots:
                entered.set()
                release.wait(timeout=1)

        holder = threading.Thread(target=hold_slot)
        holder.start()
        self.assertTrue(entered.wait(timeout=1))
        started_at = time.monotonic()
        try:
            with self.assertRaisesRegex(TimeoutError, 'queue timed out'):
                inspect_image_bytes(b'synthetic', limits, slots, worker_path=Path('unused'))
        finally:
            release.set()
            holder.join(timeout=1)
        self.assertLess(time.monotonic() - started_at, 0.5)
        with slots:
            pass

    def test_unconfirmed_cleanup_poison_slots_and_stops_future_admission(self):
        limits = MediaLimits(max_processing_seconds=5, max_concurrent=1)
        slots = MediaWorkSlots(limits)
        with tempfile.TemporaryDirectory() as directory:
            marker = Path(directory) / 'worker-started'
            worker = Path(directory) / 'hung_worker.mjs'
            write_hung_worker(worker, marker)
            real_popen = subprocess.Popen
            processes = []

            def capture_process(*args, **kwargs):
                process = real_popen(*args, **kwargs)
                processes.append(process)
                return process

            def fail_communication(process, *args, **kwargs):
                if process.args[1] == str(worker):
                    deadline = time.monotonic() + 2
                    while not marker.exists() and time.monotonic() < deadline:
                        time.sleep(0.01)
                    self.assertTrue(marker.exists(), 'synthetic worker did not start')
                    raise OSError('synthetic communication failure')
                return real_popen.communicate(process, *args, **kwargs)

            def fail_kill(process):
                raise OSError('synthetic kill failure')

            def fail_wait(process, timeout=None):
                self.assertEqual(timeout, CLEANUP_WAIT_SECONDS)
                raise OSError('synthetic wait failure')

            try:
                with (
                    patch.object(real_popen, 'communicate', new=fail_communication),
                    patch.object(real_popen, 'kill', new=fail_kill),
                    patch.object(real_popen, 'wait', new=fail_wait),
                    patch.object(media_worker.subprocess, 'Popen', side_effect=capture_process),
                ):
                    with self.assertRaises(FatalMediaCleanupError) as raised:
                        inspect_image_bytes(b'synthetic', limits, slots, worker_path=worker)

                self.assertIn('termination could not be confirmed', str(raised.exception))
                self.assertTrue(marker.exists())
                process = processes[0]
                self.assertIsNone(real_popen.poll(process), 'failure fixture must remain alive')
                self.assertFalse(slots._slots.acquire(blocking=False))
                with self.assertRaisesRegex(FatalMediaCleanupError, 'admission is disabled'):
                    with slots.hold():
                        self.fail('poisoned admission slot was reused')
            finally:
                for process in processes:
                    if real_popen.poll(process) is None:
                        real_popen.kill(process)
                    real_popen.wait(process, timeout=3)
                    for stream in (process.stdin, process.stdout, process.stderr):
                        if stream is not None and not stream.closed:
                            stream.close()

    def test_planner_propagates_fatal_cleanup_failure_instead_of_continuing(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / 'synthetic.tar.gz'
            with tarfile.open(archive_path, 'w:gz') as archive:
                content = synthetic_png()
                member = tarfile.TarInfo('synthetic.png')
                member.size = len(content)
                archive.addfile(member, io.BytesIO(content))
            plan = {
                'objects': [
                    {
                        'sources': [{'fid': str(index), 'archive_path': 'synthetic.png'}],
                        'mime': 'image/png',
                        'sha256': 'synthetic',
                    }
                    for index in (1, 2)
                ]
            }
            fatal = FatalMediaCleanupError(12345, 'synthetic unconfirmed worker')
            with patch.object(plan_drupal_media, 'inspect_image_bytes', side_effect=fatal) as inspect:
                with self.assertRaises(FatalMediaCleanupError) as raised:
                    validate_planned_images(plan, archive_path)
            self.assertIs(raised.exception, fatal)
            inspect.assert_called_once()


if __name__ == '__main__':
    unittest.main()
