import gzip
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


SCRIPT = Path(__file__).with_name("url_manifest.py").resolve()
SQL = """INSERT INTO `node` (`nid`) VALUES (42);
INSERT INTO `url_alias` (`pid`, `source`, `alias`, `language`)
VALUES (1, 'node/42', 'old/team', 'und');
INSERT INTO `redirect` (`rid`, `hash`, `type`, `uid`, `source`, `source_options`,
  `redirect`, `redirect_options`, `language`, `status_code`, `last_used`, `count`)
VALUES (1, 'fixture-private-hash', 'redirect', 2, 'older/team', 'a:0:{}',
  'node/42', 'a:0:{}', 'und', 0, 0, 0);
INSERT INTO `menu_links` VALUES (1,'menu',0,'old/team','old/team','fixture title',
  NULL,'module',0,0,0,0,1,0,1,0,0,0,0,0,0,0,0,0,0);
INSERT INTO `menu_router` VALUES ('statistics/season/%',NULL,NULL,NULL,NULL,
  'fixture-private-callback',NULL,NULL,0,3,NULL,NULL,NULL,NULL,NULL,0,0,NULL);
INSERT INTO `views_display` VALUES (3,'page_1','page',0,'Statistics',
  'a:1:{s:4:"path";s:19:"statistics/season/%";}');
"""


class UrlManifestCliTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.sql = root / "dump.sql.gz"
        with gzip.open(self.sql, "wt", encoding="utf-8") as output:
            output.write(SQL)
        self.crawl = root / "crawl.json"
        self.output = root / "reports" / "manifest.json"

    def generate(self, records):
        self.crawl.write_text(json.dumps({"urls": records}), encoding="utf-8")
        return subprocess.run(
            [
                sys.executable, str(SCRIPT), "--sql", str(self.sql),
                "--crawl", str(self.crawl), "--output", str(self.output),
            ],
            capture_output=True,
            text=True,
            check=False,
        )

    def test_command_writes_deterministic_manifest_for_all_supported_sources(self):
        records = [
            {"url": "https://fixture.invalid/drupal?q=fixture-private-query#fixture-private-fragment"},
            {"path": "/old/team", "status": 308},
        ]
        result = self.generate(records)
        self.assertEqual(result.returncode, 0, result.stderr)
        written = self.output.read_bytes()
        manifest = json.loads(written)
        self.assertEqual(manifest["schema_version"], 1)
        self.assertEqual(manifest["sources"], ["sql", "crawl"])
        self.assertEqual(
            [
                (item["legacy_path"], item["query_parameters"], item["source"],
                 item["target_drupal_id"], item["expected_status"], item["redirect_required"])
                for item in manifest["entries"]
            ],
            [
                ("/drupal", ["q"], "crawl", None, 200, False),
                ("/node/42", [], "node", "node:42", 200, False),
                ("/old/team", [], "alias,crawl,menu", "node/42", 308, True),
                ("/older/team", [], "redirect", "node/42", 301, True),
                ("/statistics/season/%", [], "View,route", "view:3:page_1", 200, False),
            ],
        )
        self.assertNotIn(b"fixture-private-", written)
        self.assertNotIn(b"fixture.invalid", written)

        result = self.generate(list(reversed(records)))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.output.read_bytes(), written)

    def test_command_rejects_invalid_crawl_status_without_writing_a_report(self):
        result = self.generate([{"path": "/drupal", "status": 0}])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("status must be an HTTP status code", result.stderr)
        self.assertFalse(self.output.exists())
