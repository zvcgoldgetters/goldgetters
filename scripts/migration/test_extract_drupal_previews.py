import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from extract_drupal_previews import extract_previews

FIXTURE = b"""
CREATE TABLE `node` (
 `nid` int NOT NULL,
 `type` varchar(32) NOT NULL,
 `title` varchar(255) NOT NULL,
 `uid` int NOT NULL,
 `status` int NOT NULL,
 `changed` int NOT NULL
) ENGINE=InnoDB;
CREATE TABLE `field_data_body` (
 `entity_type` varchar(128),
 `bundle` varchar(128),
 `deleted` int,
 `entity_id` int,
 `language` varchar(32),
 `delta` int,
 `body_value` text,
 `body_format` varchar(32)
) ENGINE=InnoDB;
CREATE TABLE `field_data_field_voorbeschouwing_wedstrijd` (
 `entity_type` varchar(128),
 `bundle` varchar(128),
 `deleted` int,
 `entity_id` int,
 `language` varchar(32),
 `delta` int,
 `field_voorbeschouwing_wedstrijd_nid` int
) ENGINE=InnoDB;
INSERT INTO `node` VALUES (10,'wedstrijd','Match',2,1,1700000000),(100,'voorbeschouwing','Preview',2,1,1700000001),(101,'voorbeschouwing','Skipped',2,1,1700000002);
INSERT INTO `field_data_body` VALUES ('node','voorbeschouwing',0,100,'und',0,'<p>Hello<br>world</p>','filtered_html'),('node','voorbeschouwing',0,101,'und',0,'<p><script>unsafe</script></p>','full_html');
INSERT INTO `field_data_field_voorbeschouwing_wedstrijd` VALUES ('node','voorbeschouwing',0,100,'und',0,10),('node','voorbeschouwing',0,101,'und',0,10);
INSERT INTO `cache_page` VALUES ('bad','\xff\xfe');
"""

class PreviewExtractionTests(unittest.TestCase):
    def test_extracts_supported_content_and_reports_unsupported(self):
        records, report = extract_previews(FIXTURE)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['source_id'], '100')
        self.assertEqual(records[0]['references'][0]['source_id'], '10')
        self.assertEqual(records[0]['references'][1]['source_id'], '2')
        children = records[0]['data']['body']['root']['children'][0]['children']
        self.assertEqual([x['type'] for x in children], ['text', 'linebreak', 'text'])
        self.assertEqual(report['skipped_for_review'], [{'nid': 101, 'reason': 'unsupported_markup'}])

    def test_rejects_conflicting_translations_regardless_of_order(self):
        row = b"('node','voorbeschouwing',0,100,'und',0,10)"
        other = b"('node','voorbeschouwing',0,100,'nl',0,11)"
        for combined in (row+b','+other, other+b','+row):
            with self.subTest(combined=combined), self.assertRaisesRegex(ValueError, 'Conflicting values'):
                extract_previews(FIXTURE.replace(row, combined))

    def test_rejects_conflicting_bodies_in_both_orders(self):
        first = b"('node','voorbeschouwing',0,100,'und',0,'<p>Hello<br>world</p>','filtered_html')"
        second = b"('node','voorbeschouwing',0,100,'nl',0,'<p>Different</p>','filtered_html')"
        for combined in (first+b','+second, second+b','+first):
            with self.subTest(combined=combined), self.assertRaisesRegex(ValueError, 'Conflicting values'):
                extract_previews(FIXTURE.replace(first, combined))

    def test_rejects_unclosed_and_styled_markup(self):
        for html in (b'<p>broken', b'<br><p>First paragraph</p>', b'<p style="color:red">x</p>', b'<iframe>x</iframe>', b'<p>x</p><br>', b'<!DOCTYPE html><p>x</p>'):
            records, report = extract_previews(FIXTURE.replace(b'<p>Hello<br>world</p>', html))
            self.assertEqual(len(records), 0)
            self.assertEqual(len(report['skipped_for_review']), 2)


class PreviewArtifactPrivacyTests(unittest.TestCase):
    def run_cli(self, sql, output, report):
        return subprocess.run(
            [sys.executable, str(Path(__file__).with_name('extract_drupal_previews.py')),
             '--sql', str(sql), '--output', str(output), '--report', str(report)],
            capture_output=True, text=True, preexec_fn=lambda: os.umask(0o022), check=False,
        )

    def test_creates_private_directory_and_files_under_standard_umask(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql = root / 'fixture.sql'
            sql.write_bytes(FIXTURE)
            directory = root / 'new-private'
            output, report = directory / 'out.json', directory / 'report.json'
            result = self.run_cli(sql, output, report)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(stat.S_IMODE(directory.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            self.assertEqual(stat.S_IMODE(report.stat().st_mode), 0o600)

    def test_rejects_unsafe_directories_and_symlink_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql = root / 'fixture.sql'
            sql.write_bytes(FIXTURE)
            unsafe = root / 'public'
            unsafe.mkdir(mode=0o755)
            os.chmod(unsafe, 0o755)
            result = self.run_cli(sql, unsafe / 'out.json', unsafe / 'report.json')
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((unsafe / 'out.json').exists())
            secure = root / 'private'
            secure.mkdir(mode=0o700)
            link = root / 'link'
            link.symlink_to(secure, target_is_directory=True)
            result = self.run_cli(sql, link / 'out.json', link / 'report.json')
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((secure / 'out.json').exists())
            subdir = secure / 'nested'
            subdir.mkdir(mode=0o700)
            result = self.run_cli(sql, link / 'nested' / 'out.json', link / 'nested' / 'report.json')
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((subdir / 'out.json').exists())

    def test_exclusive_files_preserve_existing_and_refuse_symlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql = root / 'fixture.sql'
            sql.write_bytes(FIXTURE)
            directory = root / 'private'
            directory.mkdir(mode=0o700)
            output, report = directory / 'out.json', directory / 'report.json'
            report.write_text('existing')
            result = self.run_cli(sql, output, report)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(report.read_text(), 'existing')
            self.assertFalse(output.exists())
            report.unlink()
            output.symlink_to(root / 'missing')
            result = self.run_cli(sql, output, report)
            self.assertNotEqual(result.returncode, 0)
            self.assertTrue(output.is_symlink())
            self.assertFalse(report.exists())
            self.assertFalse((root / 'missing').exists())
