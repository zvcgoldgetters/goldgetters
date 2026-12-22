import hashlib
import io
import json
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path

from plan_drupal_media import digest_file, include_player_photos, plan_media, reconcile_payload_media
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

    def payload_state(self, media_records=None, source_records=None, environment='synthetic'):
        return {
            'schema_version': 1,
            'environment': environment,
            'media_records': media_records if media_records is not None else [],
            'source_records': source_records if source_records is not None else [],
        }

    def test_player_photos_are_included_without_mutating_inventory(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg', references=[])]
        players = [{'uid': 7, 'player_status': 'active', 'legacy_picture_fid': 1}]
        enriched = include_player_photos(self.inventory, players)
        self.assertEqual(self.inventory['files_export']['managed_files'][0]['references'], [])
        self.assertEqual(plan_media(enriched, self.archive)['summary']['planned_sources'], 1)
        self.assertEqual(include_player_photos(enriched, players), enriched)

    def test_non_image_player_picture_is_rejected(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg', references=[])]
        players = [{'uid': 7, 'player_status': 'active', 'legacy_picture_fid': 1}]
        for row in self.inventory['files_export']['managed_files']:
            row['filemime'] = 'application/pdf'
        with self.assertRaises(ValueError):
            include_player_photos(self.inventory, players)

    def test_missing_player_photo_is_reported(self):
        players = [{'uid': 7, 'player_status': 'reserve', 'legacy_picture_fid': 55}]
        enriched = include_player_photos(self.inventory, players)
        self.assertEqual(
            enriched['files_export']['dangling_file_references'][0],
            {'fid': 55, 'table': 'users', 'column': 'picture', 'entity_id': 7},
        )
        self.assertEqual(include_player_photos(enriched, players), enriched)

    def test_player_only_plan_excludes_other_references(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg'), self.row(2, 'files/b.jpg', 'public://b.jpg')]
        players = [{'uid': 7, 'player_status': 'active', 'legacy_picture_fid': 1}]
        scoped = include_player_photos(self.inventory, players, only_players=True)
        result = plan_media(scoped, self.archive)
        self.assertEqual(result['summary']['planned_sources'], 1)
        self.assertEqual(result['objects'][0]['sources'][0]['fid'], 1)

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
        upload_requirements = result['payload_upload_requirements']
        self.assertFalse(upload_requirements['uploads_performed'])
        self.assertFalse(upload_requirements['native_image_sizes_expected']['verified_by_planner'])
        self.assertEqual(upload_requirements['native_image_sizes_expected']['widths'], [480, 960, 1600])
        self.assertTrue(
            upload_requirements['native_image_sizes_expected'][
                'small_sources_may_have_same_dimension_derivatives'
            ]
        )
        self.assertIn('pixel_count', upload_requirements['additional_upload_bounds_required'])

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
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg')]
        source.write_text(json.dumps(self.inventory))
        payload_state = Path(self.temp.name) / 'payload-state.json'
        payload_state.write_text(json.dumps(self.payload_state()))
        command = [
            sys.executable,
            str(Path(__file__).with_name('plan_drupal_media.py')),
            '--inventory', str(source),
            '--archive', str(self.archive),
            '--payload-state', str(payload_state),
            '--output', str(output),
        ]
        first = subprocess.run(command, capture_output=True, check=False)
        self.assertEqual(first.returncode, 0)
        self.assertEqual(output.stat().st_mode & 0o777, 0o600)
        report = json.loads(output.read_text())
        self.assertEqual(report['payload_reconciliation']['summary']['upload_candidates'], 1)
        self.assertFalse(report['payload_reconciliation']['writes_performed'])
        original = output.read_bytes()
        second = subprocess.run(command, capture_output=True, check=False)
        self.assertNotEqual(second.returncode, 0)
        self.assertEqual(output.read_bytes(), original)

    def test_cli_rejects_production_payload_snapshot_without_report(self):
        source = Path(self.temp.name) / 'inventory.json'
        output = Path(self.temp.name) / 'plan.json'
        payload_state = Path(self.temp.name) / 'payload-state.json'
        source.write_text(json.dumps(self.inventory))
        payload_state.write_text(json.dumps(self.payload_state(environment='production')))
        command = [
            sys.executable,
            str(Path(__file__).with_name('plan_drupal_media.py')),
            '--inventory', str(source),
            '--archive', str(self.archive),
            '--payload-state', str(payload_state),
            '--output', str(output),
        ]

        result = subprocess.run(command, capture_output=True, check=False)

        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(output.exists())

    def test_rejects_mismatched_archive_and_duplicate_source_ids(self):
        self.inventory['files_export']['sha256'] = 'wrong'
        with self.assertRaises(ValueError):
            plan_media(self.inventory, self.archive)

    def test_reconciles_existing_mapping_and_adds_only_missing_source_mapping_suggestion(self):
        self.inventory['files_export']['managed_files'] = [
            self.row(1, 'files/a.jpg'),
            self.row(2, 'files/b.jpg', 'public://b.jpg'),
        ]
        plan = plan_media(self.inventory, self.archive)
        state = self.payload_state(
            media_records=[
                {
                    'id': 41,
                    'mime_type': 'image/jpeg',
                    'original_sha256': hashlib.sha256(b'image').hexdigest(),
                },
                {
                    'id': 77,
                    'mime_type': 'image/jpeg',
                    'original_sha256': hashlib.sha256(b'unused').hexdigest(),
                },
            ],
            source_records=[
                {
                    'source_type': 'file',
                    'source_id': '1',
                    'target_collection': 'media',
                    'target_id': '41',
                },
                {
                    'source_type': 'file',
                    'source_id': '99',
                    'target_collection': 'media',
                    'target_id': '77',
                },
            ],
        )

        first = reconcile_payload_media(plan, state)
        second = reconcile_payload_media(plan, state)

        self.assertEqual(first, second)
        group = first['groups'][0]
        self.assertEqual(group['action'], 'reuse_existing')
        self.assertEqual(group['target_id'], '41')
        self.assertEqual(group['source_ids'], ['1', '2'])
        self.assertEqual(
            [action['action'] for action in group['source_mapping_actions']],
            ['keep_existing_mapping', 'create_mapping_to_existing'],
        )
        self.assertEqual(first['retained_existing_source_mappings'], ['99'])
        self.assertEqual(first['summary']['source_mappings_to_create'], 1)
        self.assertEqual(first['summary']['source_mappings_unchanged'], 1)
        self.assertFalse(first['writes_performed'])
        self.assertFalse(first['deletions_performed'])

    def test_keeps_public_and_private_sources_separate_and_blocks_shared_target(self):
        self.inventory['files_export']['managed_files'] = [
            self.row(1, 'files/a.jpg', 'public://a.jpg'),
            self.row(2, 'private/c.jpg', 'private://c.jpg'),
        ]
        plan = plan_media(self.inventory, self.archive)
        shared_media = {
            'id': 41,
            'mime_type': 'image/jpeg',
            'original_sha256': hashlib.sha256(b'image').hexdigest(),
        }
        state = self.payload_state(
            media_records=[shared_media],
            source_records=[
                {
                    'source_type': 'file',
                    'source_id': '1',
                    'target_collection': 'media',
                    'target_id': '41',
                },
                {
                    'source_type': 'file',
                    'source_id': '2',
                    'target_collection': 'media',
                    'target_id': '41',
                },
            ],
        )

        result = reconcile_payload_media(plan, state)

        self.assertEqual(len(result['groups']), 2)
        self.assertEqual(
            {group['source_scheme'] for group in result['groups']},
            {'public', 'private'},
        )
        self.assertTrue(all(group['action'] == 'manual_review' for group in result['groups']))
        self.assertTrue(all(
            any(issue['reason'] == 'target_shared_across_source_schemes' for issue in group['issues'])
            for group in result['groups']
        ))
        self.assertEqual(result['summary']['upload_candidates'], 0)
        self.assertEqual(result['summary']['manual_review'], 2)

    def test_fails_closed_for_mismatched_dangling_wrong_collection_and_duplicate_mappings(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg')]
        plan = plan_media(self.inventory, self.archive)
        target = {
            'id': '41',
            'mime_type': 'image/jpeg',
            'original_sha256': hashlib.sha256(b'other').hexdigest(),
        }
        mapping = {
            'source_type': 'file',
            'source_id': '1',
            'target_collection': 'media',
            'target_id': '41',
        }
        cases = [
            ([target], [mapping], 'mapped_media_content_mismatch'),
            ([], [mapping], 'mapping_target_missing'),
            ([target], [{**mapping, 'target_collection': 'news'}], 'mapping_target_is_not_media'),
            ([target], [mapping, mapping], 'duplicate_source_mapping'),
        ]
        for media_records, source_records, expected_reason in cases:
            with self.subTest(reason=expected_reason):
                result = reconcile_payload_media(
                    plan,
                    self.payload_state(media_records, source_records),
                )
                group = result['groups'][0]
                self.assertEqual(group['action'], 'manual_review')
                self.assertEqual(group['issues'][0]['reason'], expected_reason)
                self.assertTrue(all(
                    action['action'] == 'manual_review'
                    for action in group['source_mapping_actions']
                ))
                self.assertFalse(result['writes_performed'])
                self.assertFalse(result['deletions_performed'])

    def test_requires_review_for_matching_media_without_stable_source_mapping(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg')]
        plan = plan_media(self.inventory, self.archive)
        state = self.payload_state(media_records=[{
            'id': '41',
            'mime_type': 'image/jpeg',
            'original_sha256': hashlib.sha256(b'image').hexdigest(),
        }])

        result = reconcile_payload_media(plan, state)

        self.assertEqual(result['groups'][0]['action'], 'manual_review')
        self.assertEqual(
            result['groups'][0]['issues'][0]['reason'],
            'matching_media_without_source_mapping',
        )

    def test_blocks_reusing_media_with_unplanned_file_provenance(self):
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg')]
        plan = plan_media(self.inventory, self.archive)
        state = self.payload_state(
            media_records=[{
                'id': 41,
                'mime_type': 'image/jpeg',
                'original_sha256': hashlib.sha256(b'image').hexdigest(),
            }],
            source_records=[
                {
                    'source_type': 'file',
                    'source_id': '1',
                    'target_collection': 'media',
                    'target_id': '41',
                },
                {
                    'source_type': 'file',
                    'source_id': '99',
                    'target_collection': 'media',
                    'target_id': '41',
                },
            ],
        )

        result = reconcile_payload_media(plan, state)

        self.assertEqual(result['groups'][0]['action'], 'manual_review')
        self.assertEqual(
            result['groups'][0]['issues'][0]['reason'],
            'target_shared_with_unplanned_source_mapping',
        )
        self.assertEqual(result['retained_existing_source_mappings'], ['99'])

    def test_plans_one_new_upload_for_a_content_group_without_target_matches(self):
        self.inventory['files_export']['managed_files'] = [
            self.row(1, 'files/a.jpg'),
            self.row(2, 'files/b.jpg', 'public://b.jpg'),
        ]
        plan = plan_media(self.inventory, self.archive)

        result = reconcile_payload_media(plan, self.payload_state())

        self.assertEqual(result['summary']['upload_candidates'], 1)
        self.assertEqual(result['summary']['source_mappings_to_create'], 2)
        group = result['groups'][0]
        self.assertEqual(group['action'], 'upload_candidate')
        self.assertEqual(group['source_ids'], ['1', '2'])
        self.assertTrue(all(
            action['action'] == 'create_mapping_after_upload'
            for action in group['source_mapping_actions']
        ))
        self.assertFalse(result['writes_performed'])

    def test_rejects_production_or_malformed_payload_state(self):
        plan = plan_media(self.inventory, self.archive)
        with self.assertRaises(ValueError):
            reconcile_payload_media(plan, self.payload_state(environment='production'))
        with self.assertRaises(ValueError):
            reconcile_payload_media(plan, self.payload_state(source_records=[{
                'source_type': 'file',
                'source_id': '01',
                'target_collection': 'media',
                'target_id': 1,
            }]))
        with self.assertRaises(ValueError):
            reconcile_payload_media(plan, self.payload_state(media_records=[{
                'id': 1,
                'mime_type': 'image/jpeg',
                'original_sha256': 'not-a-digest',
            }]))
        self.inventory['files_export']['sha256'] = digest_file(self.archive)
        self.inventory['files_export']['managed_files'] = [self.row(1, 'files/a.jpg'), self.row(1, 'files/b.jpg')]
        with self.assertRaises(ValueError):
            plan_media(self.inventory, self.archive)


if __name__ == '__main__':
    unittest.main()
