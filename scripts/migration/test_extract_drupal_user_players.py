import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_user_players import extract_projection

FIXTURE_SQL = """
CREATE TABLE `users` (
  `uid` int(10) unsigned NOT NULL,
  `name` varchar(60) NOT NULL,
  `pass` varchar(128) NOT NULL,
  `mail` varchar(254) DEFAULT '',
  `status` tinyint(4) NOT NULL DEFAULT '0',
  PRIMARY KEY (`uid`)
) ENGINE=InnoDB;

CREATE TABLE `role` (
  `rid` int(10) unsigned NOT NULL,
  `name` varchar(64) NOT NULL,
  PRIMARY KEY (`rid`)
) ENGINE=InnoDB;

CREATE TABLE `users_roles` (
  `uid` int(10) unsigned NOT NULL,
  `rid` int(10) unsigned NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_gebruiker_reserve` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_gebruiker_reserve_value` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_boeking_speler` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_boeking_speler_uid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_reserve` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `revision_id` int(10) unsigned DEFAULT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_reserve_uid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

INSERT INTO `role` VALUES (1,'anonymous user'),(2,'authenticated user'),(3,'administrator'),(4,'speler'),(10,'afgevaardigde');

INSERT INTO `users` VALUES
(0,'','','',0),
(1,'Site Admin','$S$secret-hash-1','admin@example.invalid',1),
(14,'Player Active','$S$secret-hash-14','active@example.invalid',1),
(15,'Player Reserve','$S$secret-hash-15','reserve@example.invalid',1),
(154,'Player Historical','$S$secret-hash-154','hist@example.invalid',0),
(178,'Delegate Booking','$S$secret-hash-178','delegate@example.invalid',1),
(309,'Photographer Only','$S$secret-hash-309','photo@example.invalid',1);

INSERT INTO `users_roles` VALUES
(1,3),
(14,4),
(15,4),
(154,4),
(178,10);

INSERT INTO `field_data_field_gebruiker_reserve` VALUES
('user','user',0,14,14,'und',0,0),
('user','user',0,15,15,'und',0,1),
('user','user',0,154,154,'und',0,1),
('user','user',0,178,178,'und',0,1);

INSERT INTO `field_data_field_boeking_speler` VALUES
('node','boeking',0,500,500,'und',0,178);
"""

SCRIPT = Path(__file__).with_name("extract_drupal_user_players.py")


class ExtractDrupalUserPlayersTests(unittest.TestCase):
    def test_extracts_active_reserve_and_historical_players_and_flags_review(self):
        projection, report = extract_projection(FIXTURE_SQL)
        self.assertEqual(
            projection,
            [
                {"uid": 14, "player_name": "Player Active", "player_status": "active"},
                {"uid": 15, "player_name": "Player Reserve", "player_status": "reserve"},
                {"uid": 154, "player_name": "Player Historical", "player_status": "historical"},
            ],
        )
        self.assertEqual(report["selected_uids"], [14, 15, 154])
        self.assertEqual(report["excluded_uids"], [1, 178, 309])
        self.assertEqual(
            report["needs_review"],
            [{"uid": 178, "reasons": ["has_reserve_field", "referenced_by_boeking"]}],
        )
        report_text = json.dumps(report)
        self.assertNotIn("example.invalid", report_text)
        self.assertNotIn("secret-hash", report_text)
        self.assertNotIn("Player Active", report_text)
        self.assertNotIn("Delegate Booking", report_text)

    def test_handles_leading_comments_sql_escapes_and_explicit_insert_columns(self):
        sql = FIXTURE_SQL.replace(
            "INSERT INTO `users` VALUES",
            "-- users rows comment\nINSERT INTO `users` (`uid`, `status`, `name`) VALUES",
        ).replace(
            "(14,'Player Active','$S$secret-hash-14','active@example.invalid',1),",
            "(14, 1, 'O''Brien\\tJr'),",
        ).replace(
            "(0,'','','',0),",
            "(0, 0, ''),",
        ).replace(
            "(1,'Site Admin','$S$secret-hash-1','admin@example.invalid',1),",
            "(1, 1, 'Site Admin'),",
        ).replace(
            "(15,'Player Reserve','$S$secret-hash-15','reserve@example.invalid',1),",
            "(15, 1, 'Player Reserve'),",
        ).replace(
            "(154,'Player Historical','$S$secret-hash-154','hist@example.invalid',0),",
            "(154, 0, 'Player Historical'),",
        ).replace(
            "(178,'Delegate Booking','$S$secret-hash-178','delegate@example.invalid',1),",
            "(178, 1, 'Delegate Booking'),",
        ).replace(
            "(309,'Photographer Only','$S$secret-hash-309','photo@example.invalid',1);",
            "(309, 1, 'Photographer Only');",
        )
        projection, _ = extract_projection(sql)
        self.assertEqual(projection[0], {"uid": 14, "player_name": "O'Brien\tJr", "player_status": "active"})

    def test_supports_explicit_include_uids_and_status_overrides(self):
        projection, report = extract_projection(
            FIXTURE_SQL,
            include_uids=[178],
            status_overrides={154: "inactive", 178: "reserve"},
        )
        self.assertEqual(
            projection,
            [
                {"uid": 14, "player_name": "Player Active", "player_status": "active"},
                {"uid": 15, "player_name": "Player Reserve", "player_status": "reserve"},
                {"uid": 154, "player_name": "Player Historical", "player_status": "inactive"},
                {"uid": 178, "player_name": "Delegate Booking", "player_status": "reserve"},
            ],
        )
        self.assertEqual(report["needs_review"], [])

    def test_fails_closed_on_invalid_include_uids_unselected_overrides_and_duplicates(self):
        for bad_uid in (0, -5, 99999):
            with self.assertRaises(ValueError):
                extract_projection(FIXTURE_SQL, include_uids=[bad_uid])
        with self.assertRaisesRegex(ValueError, "not a selected player"):
            extract_projection(FIXTURE_SQL, status_overrides={178: "reserve"})
        with self.assertRaisesRegex(ValueError, "not a selected player"):
            extract_projection(FIXTURE_SQL, status_overrides={99999: "inactive"})
        dup_sql = FIXTURE_SQL.replace(
            "(309,'Photographer Only','$S$secret-hash-309','photo@example.invalid',1);",
            "(309,'Photographer Only','$S$secret-hash-309','photo@example.invalid',1),\n(14,'Dup','$S$x','d@example.invalid',1);",
        )
        with self.assertRaisesRegex(ValueError, "Duplicate user UID"):
            extract_projection(dup_sql)

    def test_fails_closed_on_missing_users_arity_mismatch_empty_name_or_missing_role(self):
        with self.assertRaisesRegex(ValueError, "users schema or rows"):
            extract_projection(
                "CREATE TABLE `role` (\n  `rid` int,\n  `name` varchar(64)\n);\nINSERT INTO `role` VALUES (4,'speler');"
            )
        bad_arity = FIXTURE_SQL.replace(
            "(14,'Player Active','$S$secret-hash-14','active@example.invalid',1),",
            "(14,'Player Active','$S$secret-hash-14',1),",
        )
        with self.assertRaisesRegex(ValueError, "Unexpected column count"):
            extract_projection(bad_arity)
        with self.assertRaisesRegex(ValueError, "empty name"):
            extract_projection(FIXTURE_SQL.replace("'Player Active'", "'   '"))
        with self.assertRaisesRegex(ValueError, "speler role"):
            extract_projection(FIXTURE_SQL.replace("'speler'", "'other'"))

    def test_cli_writes_projection_and_non_pii_report_from_gzipped_sql(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_gz = tmp_path / "export.sql.gz"
            out_json = tmp_path / "projection.json"
            report_json = tmp_path / "report.json"
            with gzip.open(sql_gz, "wt", encoding="utf-8") as handle:
                handle.write(FIXTURE_SQL)
            result = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(sql_gz), "--output", str(out_json), "--report", str(report_json)],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertEqual(result.stdout, "")
            projection = json.loads(out_json.read_text(encoding="utf-8"))
            report = json.loads(report_json.read_text(encoding="utf-8"))
            self.assertEqual(len(projection), 3)
            self.assertEqual(report["counts_by_status"], {"active": 1, "historical": 1, "inactive": 0, "reserve": 1})

    def test_cli_sanitizes_errors_and_prevents_output_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sentinel = "SYNTHETIC_PII_EMAIL@example.invalid"

            bad_sql = tmp_path / "bad.sql"
            bad_sql.write_text(FIXTURE_SQL.replace("(14,", f"('{sentinel}',"), encoding="utf-8")
            out_json = tmp_path / "out.json"
            res_sql = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(bad_sql), "--output", str(out_json)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res_sql.returncode, 0)
            self.assertNotIn(sentinel, res_sql.stdout + res_sql.stderr)
            self.assertNotIn("Traceback", res_sql.stderr)

            good_sql = tmp_path / "good.sql"
            good_sql.write_text(FIXTURE_SQL, encoding="utf-8")
            bad_overrides = tmp_path / "overrides.json"
            bad_overrides.write_text(json.dumps({sentinel: "active"}), encoding="utf-8")
            res_ovr = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(good_sql), "--output", str(out_json), "--status-overrides", str(bad_overrides)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res_ovr.returncode, 0)
            self.assertNotIn(sentinel, res_ovr.stdout + res_ovr.stderr)
            self.assertNotIn("Traceback", res_ovr.stderr)

            bad_utf8 = tmp_path / "bad-utf8.sql.gz"
            with gzip.open(bad_utf8, "wb") as handle:
                handle.write(b"CREATE TABLE `users` (`uid` int); INSERT INTO `users` VALUES (1);\xff\xfe")
            res_utf8 = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(bad_utf8), "--output", str(out_json)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res_utf8.returncode, 0)
            self.assertNotIn("Traceback", res_utf8.stderr)

            res_overwrite = subprocess.run(
                [sys.executable, str(SCRIPT), "--sql", str(good_sql), "--output", str(good_sql)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res_overwrite.returncode, 0)


if __name__ == "__main__":
    unittest.main()
