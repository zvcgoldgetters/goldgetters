import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_reference_entities import extract_reference_entities

FIXTURE_SQL = b"""
CREATE TABLE `cache_page` (
  `cid` varchar(255) NOT NULL,
  `data` longblob
) ENGINE=InnoDB;
INSERT INTO `cache_page` VALUES ('http://example.invalid/node/1', '\x1f\x8b\x08\x00binary;quote\\'blob');

CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `vid` int(10) unsigned NOT NULL,
  `type` varchar(32) NOT NULL,
  `language` varchar(12) NOT NULL,
  `title` varchar(255) NOT NULL,
  `uid` int(11) NOT NULL,
  `status` int(11) NOT NULL,
  `created` int(11) NOT NULL,
  `changed` int(11) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_liga_type` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_liga_type_value` varchar(255) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_liga_website` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_liga_website_url` varchar(2048) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_zaal_adres` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_zaal_adres_value` text
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_zaal_id` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_zaal_id_value` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_seizoen_periode` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_seizoen_periode_value` varchar(20) DEFAULT NULL,
  `field_seizoen_periode_value2` varchar(20) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_seizoen_reeks` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_seizoen_reeks_value` varchar(255) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_seizoen_klassement_url` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_seizoen_klassement_url_value` varchar(255) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_seizoen_ploegen` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_seizoen_ploegen_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_ploeg_website` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_ploeg_website_url` varchar(2048) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_ploeg_logo` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_ploeg_logo_fid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_ploeg_image` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_ploeg_image_fid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_zaal_image` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_zaal_image_fid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

-- reference nodes
INSERT INTO `node` VALUES
(10,10,'liga','und','Competitie',1,1,1700000000,1700000100),
(20,20,'zaal','und','Sporthal ''t Centrum',1,1,1700000000,1700000200),
(30,30,'seizoen','und','2025-2026',1,1,1700000000,1700000300),
(40,40,'ploeg','und','Example Team',1,1,1700000000,1700000400),
(41,41,'ploeg','und','Unpublished Team',1,0,1700000000,1700000400),
(50,50,'article','und','Ignored Article',1,1,1700000000,1700000500);

INSERT INTO `field_data_field_liga_type` VALUES ('node','liga',0,10,10,'und',0,'Competitie');
INSERT INTO `field_data_field_liga_website` VALUES ('node','liga',0,10,10,'und',0,'https://league.example.invalid');
INSERT INTO `field_data_field_zaal_adres` VALUES ('node','zaal',0,20,20,'und',0,'Kerkstraat 1, 1980 Zemst');
INSERT INTO `field_data_field_zaal_id` VALUES ('node','zaal',0,20,20,'und',0,42);
INSERT INTO `field_data_field_seizoen_periode` VALUES ('node','seizoen',0,30,30,'und',0,'2025-07-01 00:00:00','2026-06-30 00:00:00');
INSERT INTO `field_data_field_seizoen_reeks` VALUES ('node','seizoen',0,30,30,'und',0,'Reeks A');
INSERT INTO `field_data_field_seizoen_klassement_url` VALUES ('node','seizoen',0,30,30,'und',0,'https://rank.example.invalid');
INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'und',0,40);
INSERT INTO `field_data_field_ploeg_website` VALUES ('node','ploeg',0,40,40,'und',0,'https://team.example.invalid');
INSERT INTO `field_data_field_ploeg_logo` VALUES ('node','ploeg',0,40,40,'und',0,400);
INSERT INTO `field_data_field_ploeg_image` VALUES ('node','ploeg',0,40,40,'und',0,401);
INSERT INTO `field_data_field_zaal_image` VALUES ('node','zaal',0,20,20,'und',0,200);
"""

SCRIPT = Path(__file__).with_name("extract_drupal_reference_entities.py")


class ExtractDrupalReferenceEntitiesTests(unittest.TestCase):
    def test_extracts_published_reference_entities_and_skips_binary_cache_blobs(self):
        collections, report = extract_reference_entities(FIXTURE_SQL)
        self.assertEqual(
            collections["leagues"],
            [
                {
                    "source_type": "league",
                    "source_id": "10",
                    "data": {"name": "Competitie", "type": "Competitie", "website": "https://league.example.invalid"},
                    "updated_at": "2023-11-14T22:15:00+00:00",
                }
            ],
        )
        self.assertEqual(
            collections["venues"],
            [
                {
                    "source_type": "venue",
                    "source_id": "20",
                    "data": {"name": "Sporthal 't Centrum", "address": "Kerkstraat 1, 1980 Zemst", "legacyVenueId": 42},
                    "references": [{"field": "image", "source_type": "file", "source_id": "200", "target_collection": "media"}],
                    "updated_at": "2023-11-14T22:16:40+00:00",
                }
            ],
        )
        self.assertEqual(
            collections["seasons"],
            [
                {
                    "source_type": "season",
                    "source_id": "30",
                    "reconcile_teams": True,
                    "references": [{"field": "teams", "source_type": "team", "source_id": "40", "target_collection": "teams"}],
                    "data": {
                        "name": "2025-2026",
                        "period": "2025-07-01 / 2026-06-30",
                        "series": "Reeks A",
                        "rankingUrl": "https://rank.example.invalid",
                    },
                    "updated_at": "2023-11-14T22:18:20+00:00",
                }
            ],
        )
        self.assertEqual(
            collections["teams"],
            [
                {
                    "source_type": "team",
                    "source_id": "40",
                    "data": {"name": "Example Team", "website": "https://team.example.invalid"},
                    "references": [
                        {"field": "logo", "source_type": "file", "source_id": "400", "target_collection": "media"},
                        {"field": "image", "source_type": "file", "source_id": "401", "target_collection": "media"},
                    ],
                    "updated_at": "2023-11-14T22:20:00+00:00",
                }
            ],
        )
        self.assertEqual(report["counts"], {"leagues": 1, "venues": 1, "seasons": 1, "teams": 1})
        self.assertEqual(report["skipped_unpublished_count"], 1)

    def test_fails_closed_on_duplicate_nid_missing_node_or_bad_utf8_in_needed_table(self):
        with self.assertRaisesRegex(ValueError, "Duplicate node NID"):
            extract_reference_entities(
                FIXTURE_SQL.replace(
                    b"(50,50,'article','und','Ignored Article',1,1,1700000000,1700000500);",
                    b"(50,50,'article','und','Ignored Article',1,1,1700000000,1700000500),\n(40,40,'ploeg','und','Dup',1,1,1700000000,1700000400);",
                )
            )
        with self.assertRaisesRegex(ValueError, "node schema or rows"):
            extract_reference_entities(b"CREATE TABLE `other` (`id` int);")
        with self.assertRaises(UnicodeDecodeError):
            extract_reference_entities(FIXTURE_SQL.replace(b"Example Team", b"Bad\xffTeam"))

    def test_season_team_references_are_ordered_and_fail_closed(self):
        rows = b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'und',0,40);"
        more = b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'und',2,999),('node','seizoen',0,30,30,'und',0,40);"
        collections, report = extract_reference_entities(FIXTURE_SQL.replace(rows, more))
        refs = collections["seasons"][0]["references"]
        self.assertEqual([r["source_id"] for r in refs], ["40", "999"])
        self.assertEqual(report["season_team_references"], 2)
        cases = [
            b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'und',0,40),('node','seizoen',0,30,30,'und',1,40);",
            b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'und',0,10);",
            b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,99,'und',0,40);",
            b"INSERT INTO `field_data_field_seizoen_ploegen` VALUES ('node','seizoen',0,30,30,'nl',0,40);",
        ]
        for invalid in cases:
            with self.subTest(case=invalid), self.assertRaises(ValueError):
                extract_reference_entities(FIXTURE_SQL.replace(rows, invalid))
        empty, _ = extract_reference_entities(FIXTURE_SQL.replace(rows, b""))
        self.assertTrue(empty["seasons"][0]["reconcile_teams"])
        self.assertEqual(empty["seasons"][0]["references"], [])

    def test_cli_writes_outputs_and_sanitizes_errors(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_gz = tmp_path / "export.sql.gz"
            out_dir = tmp_path / "out"
            report_json = tmp_path / "report.json"
            with gzip.open(sql_gz, "wb") as handle:
                handle.write(FIXTURE_SQL)

            res = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(sql_gz), "--output-dir", str(out_dir), "--report", str(report_json)],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertEqual(res.stdout, "")
            for name in ("leagues", "venues", "seasons", "teams"):
                self.assertEqual(len(json.loads((out_dir / f"{name}.json").read_text(encoding="utf-8"))), 1)
            self.assertEqual(json.loads(report_json.read_text(encoding="utf-8"))["counts"]["teams"], 1)

            sentinel = "SYNTHETIC_PRIVATE_VALUE"
            bad_sql = tmp_path / "bad.sql"
            bad_sql.write_bytes(FIXTURE_SQL.replace(b"(10,", f"('{sentinel}',".encode("utf-8")))
            err_res = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(bad_sql), "--output-dir", str(out_dir)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(err_res.returncode, 0)
            self.assertNotIn(sentinel, err_res.stdout + err_res.stderr)
            self.assertNotIn("Traceback", err_res.stderr)

            overwrite_res = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(bad_sql), "--output-dir", str(out_dir), "--report", str(out_dir / "teams.json")],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(overwrite_res.returncode, 0)


if __name__ == "__main__":
    unittest.main()
