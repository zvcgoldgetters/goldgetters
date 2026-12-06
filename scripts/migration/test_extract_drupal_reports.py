import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_reports import extract_reports

FIXTURE = b"""
CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `type` varchar(32) NOT NULL,
  `title` varchar(255) NOT NULL,
  `uid` int(11) NOT NULL,
  `status` int(11) NOT NULL,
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
CREATE TABLE `field_data_field_wedstrijdverslag_wedstrijd` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijdverslag_wedstrijd_nid` int(10) unsigned
);
CREATE TABLE `field_data_field_blikvanger` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_blikvanger_nid` int(10) unsigned
);
INSERT INTO `node` VALUES
  (1010, 'wedstrijd', 'Match 1', 1, 1, 1700000000),
  (1011, 'wedstrijd', 'Match 2', 1, 1, 1700000000),
  (1012, 'blikvanger', 'Banner 1', 1, 1, 1700000000),
  (2100, 'wedstrijdverslag', 'Report A', 2002, 1, 1700000100),
  (2101, 'wedstrijdverslag', 'Report B', 2002, 1, 1700000200),
  (2102, 'wedstrijdverslag', 'Report Draft', 2002, 0, 1700000300);
INSERT INTO `field_data_body` VALUES
  ('node', 'wedstrijdverslag', 0, 2100, 0, 'und', '<p>First<br>line</p>', 'filtered_html'),
  ('node', 'wedstrijdverslag', 0, 2101, 0, 'und', '<p>Unsupported <strong>tag</strong></p>', 'filtered_html'),
  ('node', 'wedstrijdverslag', 0, 2102, 0, 'und', '<p>Unpublished</p>', 'filtered_html');
INSERT INTO `field_data_field_wedstrijdverslag_wedstrijd` VALUES
  ('node', 'wedstrijdverslag', 0, 2100, 0, 1010),
  ('node', 'wedstrijdverslag', 0, 2101, 0, 1011),
  ('node', 'wedstrijdverslag', 0, 2102, 0, 1010);
INSERT INTO `field_data_field_blikvanger` VALUES
  ('node', 'wedstrijdverslag', 0, 2100, 0, 1012),
  ('node', 'wedstrijdverslag', 0, 2101, 0, NULL);
"""


class ReportExtractionTests(unittest.TestCase):
    def test_extracts_supported_reports_and_reports_deferred_blikvanger(self):
        records, report = extract_reports(FIXTURE)
        self.assertEqual(report['report_count'], 1)
        self.assertEqual(records[0]['source_type'], 'report')
        self.assertEqual(records[0]['source_id'], '2100')
        self.assertEqual(
            [r['type'] for r in records[0]['data']['body']['root']['children'][0]['children']],
            ['text', 'linebreak', 'text'],
        )
        self.assertEqual(
            report['skipped_for_review'],
            [{'nid': 2101, 'reason': 'unsupported_markup'}],
        )
        self.assertEqual(
            report['deferred_for_review'],
            [{
                'nid': 2100,
                'field': 'field_blikvanger',
                'target_nid': 1012,
                'reason': 'deferred_until_m4_media',
            }],
        )

    def test_rejects_invalid_blikvanger_target_and_mixed_break_markup(self):
        bad_blikvanger = FIXTURE.replace(
            b"(1012, 'blikvanger', 'Banner 1'",
            b"(1012, 'article', 'Not a banner'",
        )
        with self.assertRaises(ValueError):
            extract_reports(bad_blikvanger)

        records, report = extract_reports(
            FIXTURE.replace(b'<p>First<br>line</p>', b'<br><p>First paragraph</p>')
        )
        self.assertEqual(len(records), 0)
        self.assertEqual(len(report['skipped_for_review']), 2)
        self.assertEqual(report['deferred_for_review'], [])


class ReportArtifactPrivacyTests(unittest.TestCase):
    def test_creates_private_directory_and_files_under_standard_umask(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql = root / 'fixture.sql'
            sql.write_bytes(FIXTURE)
            directory = root / 'private-reports'
            output, report = directory / 'reports.json', directory / 'report.json'
            result = subprocess.run(
                [sys.executable, str(Path(__file__).with_name('extract_drupal_reports.py')),
                 '--sql', str(sql), '--output', str(output), '--report', str(report)],
                capture_output=True, text=True, preexec_fn=lambda: os.umask(0o022), check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(stat.S_IMODE(directory.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            self.assertEqual(stat.S_IMODE(report.stat().st_mode), 0o600)
