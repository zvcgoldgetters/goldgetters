import hashlib
import io
import json
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path

from plan_drupal_media import digest_file, plan_media
from inventory import build_report
from test_inventory import SQL_10_COLUMN_FILE_MANAGED, create_exports


class MediaPlanTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.archive = Path(self.temp.name) / 'files.tar.gz'
        with tarfile.open(self.archive, 'w:gz') as archive:
            for name, data in [('files/a.jpg', b'image'), ('files/b.jpg', b'image'), ('private/c.jpg', b'image')]:
                member = tarfile.TarInfo(name)
                member.size = len(data)
                archive.addfile(member, io.BytesIO(data))
            link = tarfile.TarInfo('files/link.jpg')
            link.type = tarfile.SYMTYPE
            link.linkname = 'a.jpg'
            archive.addfile(link)
        self.inventory = {'files_export': {'sha256': digest_file(self.archive), 'managed_files': [], 'dangling_file_references': []}}

    def row(self, fid, path, uri=None, size=5, references=None):
        return {'fid': fid, 'archive_path': path, 'uri': uri or 'public://a.jpg', 'filemime': 'image/jpeg', 'filesize': size, 'archive_category': 'source_candidate', 'references': references if references is not None else [{'entity_id': fid, 'table': 'field_data_field_fotoalbum_fotos', 'column': 'field_fotoalbum_fotos_fid'}]}

    def test_deduplicates_content_without_combining_privacy_and_preserves_sources(self):
        self.inventory['files_export']['managed_files'] = [self.row(2, 'files/b.jpg', 'public://b.jpg'), self.row(1, 'files/a.jpg'), self.row(3, 'private/c.jpg', 'private://c.jpg'), self.row(4, 'files/a.jpg', references=[])]
        result = plan_media(self.inventory, self.archive)
        self.assertEqual(result['summary']['referenced_files'], 3)
        self.assertEqual(result['summary']['planned_objects'], 2)
        public = next(item for item in result['objects'] if item['source_scheme'] == 'public')
        self.assertEqual([source['fid'] for source in public['sources']], [1, 2])
        self.assertEqual(public['sha256'], hashlib.sha256(b'image').hexdigest())
        self.assertEqual(public['sources'][1]['references'][0]['entity_id'], 2)
        self.assertEqual(result['issues'], [])

    def test_reports_missing_unsafe_symlink_and_size_mismatch(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, None), self.row(2, '../evil'), self.row(3, 'files/link.jpg', 'public://link.jpg'), self.row(4, 'files/a.jpg', size=99)]
        result = plan_media(self.inventory, self.archive)
        self.assertEqual([issue['reason'] for issue in result['issues']], ['inventory_archive_mapping_mismatch', 'unsafe_archive_path', 'ambiguous_or_nonregular_archive_file', 'size_mismatch'])
        self.assertEqual(result['summary']['planned_objects'], 0)

    def test_accepts_existing_inventory_and_reports_dangling_files(self):
        sql, archive = create_exports(Path(self.temp.name))
        inventory = build_report(sql, archive)
        result = plan_media(inventory, archive)
        self.assertEqual(result['summary']['planned_sources'], 1)
        self.assertEqual(result['objects'][0]['sources'][0]['fid'], 10)
        self.assertEqual(result['summary']['dangling_references'], 1)

    def test_planner_handles_ten_column_file_managed_schema(self):
        sql, archive = create_exports(Path(self.temp.name), SQL_10_COLUMN_FILE_MANAGED)
        inventory = build_report(sql, archive)

        result = plan_media(inventory, archive)

        self.assertEqual(result['summary']['referenced_files'], 2)
        self.assertEqual(result['summary']['planned_sources'], 1)
        self.assertEqual(result['summary']['dangling_references'], 1)
        self.assertEqual(result['summary']['issues'], 1)
        self.assertEqual(result['objects'][0]['sources'][0]['fid'], 10)

    def test_inventory_to_plan_rejects_competing_roots_in_any_order(self):
        sql, archive_path = create_exports(Path(self.temp.name))
        entries = [('files/images/photo.jpg', b'abc'), ('sites/default/files/images/photo.jpg', b'xyz')]
        for order in (entries, list(reversed(entries))):
            with self.subTest(order=order):
                with tarfile.open(archive_path, 'w:gz') as archive:
                    for name, data in order:
                        member = tarfile.TarInfo(name)
                        member.size = len(data)
                        archive.addfile(member, io.BytesIO(data))
                inventory = build_report(sql, archive_path)
                report = plan_media(inventory, archive_path)
                self.assertIsNone(inventory['files_export']['managed_files'][0]['archive_path'])
                self.assertEqual(report['summary']['planned_sources'], 0)
                self.assertEqual(report['issues'][0], {'fid': 10, 'reason': 'ambiguous_archive_mapping'})

    def test_unknown_root_and_cross_scheme_are_unverified_even_with_old_inventory(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg', 'private://a.jpg')]
        report = plan_media(self.inventory, self.archive)
        self.assertEqual(report['summary']['planned_sources'], 0)
        self.assertEqual(report['issues'][0]['reason'], 'unverified_archive_mapping')

    def test_private_competing_roots_and_unverified_suffix_are_not_selected(self):
        entries = [('private/a.jpg', b'image'), ('sites/default/private/a.jpg', b'other'), ('other/files/unknown.jpg', b'image')]
        for order in (entries, list(reversed(entries))):
            with self.subTest(order=order):
                with tarfile.open(self.archive, 'w:gz') as archive:
                    for name, data in order:
                        member = tarfile.TarInfo(name)
                        member.size = len(data)
                        archive.addfile(member, io.BytesIO(data))
                self.inventory['files_export']['sha256'] = digest_file(self.archive)
                self.inventory['files_export']['managed_files'] = [self.row(1, 'private/a.jpg', 'private://a.jpg'), self.row(2, 'other/files/unknown.jpg', 'public://unknown.jpg')]
                result = plan_media(self.inventory, self.archive)
                self.assertEqual([x['reason'] for x in result['issues']], ['ambiguous_archive_mapping', 'unverified_archive_mapping'])
                self.assertEqual(result['summary']['planned_sources'], 0)

    def test_cli_writes_private_report_and_never_overwrites(self):
        source = Path(self.temp.name) / 'inventory.json'
        output = Path(self.temp.name) / 'plan.json'
        source.write_text(json.dumps(self.inventory))
        command = [sys.executable, str(Path(__file__).with_name('plan_drupal_media.py')), '--inventory', str(source), '--archive', str(self.archive), '--output', str(output)]
        first = subprocess.run(command, capture_output=True, check=False)
        self.assertEqual(first.returncode, 0)
        self.assertEqual(output.stat().st_mode & 0o777, 0o600)
        original = output.read_bytes()
        second = subprocess.run(command, capture_output=True, check=False)
        self.assertNotEqual(second.returncode, 0)
        self.assertEqual(output.read_bytes(), original)

    def test_rejects_mismatched_archive_and_duplicate_source_ids(self):
        self.inventory['files_export']['sha256'] = 'wrong'
        with self.assertRaises(ValueError):
            plan_media(self.inventory, self.archive)
        self.inventory['files_export']['sha256'] = digest_file(self.archive)
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg'), self.row(1, 'files/b.jpg')]
        with self.assertRaises(ValueError):
            plan_media(self.inventory, self.archive)


if __name__ == '__main__':
    unittest.main()
