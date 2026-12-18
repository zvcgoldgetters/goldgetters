import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_news import extract_news

FIXTURE = b"""
CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `type` varchar(32) NOT NULL,
  `title` varchar(255) NOT NULL,
  `uid` int(11) NOT NULL,
  `status` int(11) NOT NULL,
  `created` int(11) NOT NULL,
  `changed` int(11) NOT NULL
);
CREATE TABLE `field_data_body` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `body_value` longtext,
  `body_format` varchar(255)
);
CREATE TABLE `field_data_field_artikel_image` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_artikel_image_fid` int(10) unsigned
);
CREATE TABLE `field_data_field_blikvanger` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_blikvanger_nid` int(10) unsigned
);
CREATE TABLE `field_data_field_blikvanger_afbeelding` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_blikvanger_afbeelding_fid` int(10) unsigned
);
INSERT INTO `node` VALUES
  (3012, 'blikvanger', 'Banner', 1, 1, 1700000000, 1700000000),
  (3100, 'article', 'Season Kickoff!', 3002, 1, 1700000000, 1700000100),
  (3101, 'article', 'Season Kickoff!', 3002, 1, 1700000050, 1700000150),
  (3102, 'article', 'Bad Markup', 3002, 1, 1700000080, 1700000200),
  (3103, 'article', 'Draft News', 3002, 0, 1700000090, 1700000300);
INSERT INTO `field_data_body` VALUES
  ('node', 'article', 0, 3100, 0, 'und', '<p>Welcome<br>back</p>', 'filtered_html'),
  ('node', 'article', 0, 3101, 0, 'und', 'Plain text body', 'plain_text'),
  ('node', 'article', 0, 3102, 0, 'und', '<br><p>Mixed</p>', 'filtered_html'),
  ('node', 'article', 0, 3103, 0, 'und', '<p>Unpublished</p>', 'filtered_html');
INSERT INTO `field_data_field_artikel_image` VALUES
  ('node', 'article', 0, 3100, 0, 501),
  ('node', 'article', 0, 3101, 0, NULL);
INSERT INTO `field_data_field_blikvanger` VALUES
  ('node', 'article', 0, 3100, 0, 3012),
  ('node', 'article', 0, 3101, 0, 3012);
INSERT INTO `field_data_field_blikvanger_afbeelding` VALUES
  ('node', 'blikvanger', 0, 3012, 0, 502);
"""


class NewsExtractionTests(unittest.TestCase):
    def test_extracts_articles_with_unique_slugs_published_at_and_deferred_media(self):
        records, report = extract_news(FIXTURE)
        self.assertEqual(report['news_count'], 2)
        self.assertEqual([r['source_id'] for r in records], ['3100', '3101'])
        self.assertEqual(records[0]['data']['slug'], 'season-kickoff')
        self.assertEqual(records[1]['data']['slug'], 'season-kickoff-3101')
        self.assertEqual(records[0]['data']['publishedAt'], '2023-11-14T22:13:20.000Z')
        self.assertEqual(
            report['skipped_for_review'],
            [{'nid': 3102, 'reason': 'unsupported_markup'}],
        )
        self.assertEqual(
            report['deferred_for_review'],
            [
                {
                    'nid': 3100,
                    'field': 'field_artikel_image',
                    'target_fid': 501,
                    'reason': 'deferred_until_m4_media',
                },
                {
                    'nid': 3100,
                    'field': 'field_blikvanger',
                    'target_nid': 3012,
                    'reason': 'deferred_until_m4_media',
                },
                {
                    'nid': 3101,
                    'field': 'field_blikvanger',
                    'target_nid': 3012,
                    'reason': 'deferred_until_m4_media',
                },
            ],
        )

    def test_include_media_resolves_artikel_image_or_blikvanger_fallback(self):
        records, report = extract_news(FIXTURE, include_media=True, skip_user_refs=True)
        self.assertEqual(report['deferred_for_review'], [])
        self.assertEqual(records[0]['data']['_status'], 'published')
        self.assertEqual(
            records[0]['references'],
            [{'field': 'image', 'source_type': 'file', 'source_id': '501', 'target_collection': 'media'}],
        )
        self.assertEqual(
            records[1]['references'],
            [{'field': 'image', 'source_type': 'file', 'source_id': '502', 'target_collection': 'media'}],
        )

    def test_rejects_invalid_image_or_blikvanger_references(self):
        bad_image = FIXTURE.replace(b'3100, 0, 501', b'3100, 0, 0')
        with self.assertRaises(ValueError):
            extract_news(bad_image)
        bad_blikvanger = FIXTURE.replace(
            b"(3012, 'blikvanger', 'Banner'",
            b"(3012, 'article', 'Not a banner'",
        )
        with self.assertRaises(ValueError):
            extract_news(bad_blikvanger)


class NewsArtifactPrivacyTests(unittest.TestCase):
    def test_creates_private_files_and_sanitizes_unsafe_directory_errors(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql = root / 'fixture.sql'
            sql.write_bytes(FIXTURE)
            private_dir = root / 'private-news'
            output, report = private_dir / 'news.json', private_dir / 'report.json'
            result = subprocess.run(
                [sys.executable, str(Path(__file__).with_name('extract_drupal_news.py')),
                 '--sql', str(sql), '--output', str(output), '--report', str(report)],
                capture_output=True, text=True, preexec_fn=lambda: os.umask(0o022), check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(stat.S_IMODE(private_dir.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            self.assertEqual(stat.S_IMODE(report.stat().st_mode), 0o600)

            unsafe = root / 'public'
            unsafe.mkdir(mode=0o755)
            os.chmod(unsafe, 0o755)
            bad = subprocess.run(
                [sys.executable, str(Path(__file__).with_name('extract_drupal_news.py')),
                 '--sql', str(sql), '--output', str(unsafe / 'news.json'), '--report', str(unsafe / 'report.json')],
                capture_output=True, text=True, check=False,
            )
            self.assertNotEqual(bad.returncode, 0)
            self.assertNotIn('Traceback', bad.stderr)
            self.assertFalse((unsafe / 'news.json').exists())
