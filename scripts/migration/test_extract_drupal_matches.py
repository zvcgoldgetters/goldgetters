import json
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

from extract_drupal_matches import extract_matches

FIXTURE_SQL = b"""
CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `vid` int(10) unsigned DEFAULT NULL,
  `type` varchar(32) NOT NULL,
  `title` varchar(255) NOT NULL,
  `status` int(11) NOT NULL,
  `changed` int(11) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_datum` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_datum_value` varchar(32) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_seizoen` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_seizoen_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_liga` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_liga_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_thuisploeg` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_thuisploeg_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_bezoekers` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_bezoekers_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_zaal` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_zaal_nid` int(10) unsigned DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_doelpunten_thuis` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_doelpunten_thuis_value` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_doelpunten_bezoe` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_doelpunten_bezoe_value` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_uitgesteld` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_uitgesteld_value` tinyint(4) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE `field_data_field_wedstrijd_forfait` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `language` varchar(32) NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_wedstrijd_forfait_value` tinyint(4) DEFAULT NULL
) ENGINE=InnoDB;

INSERT INTO `node` VALUES
  (10,10,'liga','Example League',1,1700000000),
  (20,20,'zaal','Example Venue',1,1700000000),
  (30,30,'seizoen','2025-2026',1,1700000000),
  (40,40,'ploeg','Home FC',1,1700000000),
  (41,41,'ploeg','Away FC',1,1700000000),
  (100,100,'wedstrijd','Home FC - Away FC',1,1700000100),
  (101,101,'wedstrijd','Scheduled Match',1,1700000200),
  (102,102,'wedstrijd','Draft Match',0,1700000300);

INSERT INTO `field_data_field_wedstrijd_datum` VALUES
  ('node','wedstrijd',0,100,'und',0,'2025-09-10 20:00:00'),
  ('node','wedstrijd',0,101,'und',0,'2025-09-17T20:30:00'),
  ('node','wedstrijd',0,102,'und',0,'2025-09-24T20:00:00');
INSERT INTO `field_data_field_wedstrijd_seizoen` VALUES ('node','wedstrijd',0,100,'und',0,30),('node','wedstrijd',0,101,'und',0,30);
INSERT INTO `field_data_field_wedstrijd_liga` VALUES ('node','wedstrijd',0,100,'und',0,10),('node','wedstrijd',0,101,'und',0,10);
INSERT INTO `field_data_field_wedstrijd_thuisploeg` VALUES ('node','wedstrijd',0,100,'und',0,40),('node','wedstrijd',0,101,'und',0,40);
INSERT INTO `field_data_field_wedstrijd_bezoekers` VALUES ('node','wedstrijd',0,100,'und',0,41);
INSERT INTO `field_data_field_wedstrijd_zaal` VALUES ('node','wedstrijd',0,100,'und',0,20);
INSERT INTO `field_data_field_wedstrijd_doelpunten_thuis` VALUES ('node','wedstrijd',0,100,'und',0,3);
INSERT INTO `field_data_field_wedstrijd_doelpunten_bezoe` VALUES ('node','wedstrijd',0,100,'und',0,1);
INSERT INTO `field_data_field_wedstrijd_uitgesteld` VALUES ('node','wedstrijd',0,100,'und',0,0);
INSERT INTO `field_data_field_wedstrijd_forfait` VALUES ('node','wedstrijd',0,100,'und',0,0);

INSERT INTO `cache_page` VALUES ('k','\x1f\x8b\x08\x00\xff\xfe');
"""


class ExtractDrupalMatchesTests(unittest.TestCase):
    def test_extracts_published_matches_skips_unpublished_and_binary_blobs(self):
        records, report = extract_matches(FIXTURE_SQL, today=date(2025, 9, 10))
        self.assertEqual(len(records), 2)
        self.assertEqual(report["skipped_unpublished_count"], 1)
        self.assertEqual(report["status_counts"], {"played": 1, "scheduled": 1})
        self.assertEqual(
            records[0],
            {
                "source_type": "match",
                "source_id": "100",
                "updated_at": "2023-11-14T22:15:00Z",
                "data": {
                    "title": "Home FC - Away FC",
                    "date": "2025-09-10T20:00:00.000Z",
                    "status": "played",
                    "homeScore": 3,
                    "awayScore": 1,
                },
                "references": [
                    {"field": "season", "source_type": "season", "source_id": "30", "target_collection": "seasons"},
                    {"field": "league", "source_type": "league", "source_id": "10", "target_collection": "leagues"},
                    {"field": "homeTeam", "source_type": "team", "source_id": "40", "target_collection": "teams"},
                    {"field": "awayTeam", "source_type": "team", "source_id": "41", "target_collection": "teams"},
                    {"field": "venue", "source_type": "venue", "source_id": "20", "target_collection": "venues"},
                ],
            },
        )
        self.assertEqual(records[1]["data"]["status"], "scheduled")

    def test_past_no_score_matches_are_cancelled_unless_postponed(self):
        records, report = extract_matches(FIXTURE_SQL, today=date(2025, 9, 18))
        self.assertEqual(report["status_counts"], {"played": 1, "cancelled": 1})
        self.assertEqual(records[1]["data"]["status"], "cancelled")

        # Match date equal to today remains scheduled.
        records_same_day, _ = extract_matches(FIXTURE_SQL, today=date(2025, 9, 17))
        self.assertEqual(records_same_day[1]["data"]["status"], "scheduled")

        # Postponed past no-score match remains postponed.
        postponed = b"INSERT INTO `field_data_field_wedstrijd_uitgesteld` VALUES ('node','wedstrijd',0,100,'und',0,0)"
        postponed_101 = postponed + b",('node','wedstrijd',0,101,'und',0,1)"
        records_postponed, _ = extract_matches(
            FIXTURE_SQL.replace(postponed, postponed_101),
            today=date(2025, 9, 18),
        )
        self.assertEqual(records_postponed[1]["data"]["status"], "postponed")

        # Past training and tournament entries without a score remain scheduled.
        for label in (b"Training", b"Tornooi", b"Tournament"):
            with self.subTest(label=label):
                records_non_cancelled, _ = extract_matches(
                    FIXTURE_SQL.replace(b"Scheduled Match", label),
                    today=date(2025, 9, 18),
                )
                self.assertEqual(records_non_cancelled[1]["data"]["status"], "scheduled")

        # Past match with the same home and away team is treated as training.
        away_insert = b"INSERT INTO `field_data_field_wedstrijd_bezoekers` VALUES ('node','wedstrijd',0,100,'und',0,41)"
        away_same_team = away_insert + b",('node','wedstrijd',0,101,'und',0,40)"
        records_same_team, _ = extract_matches(
            FIXTURE_SQL.replace(away_insert, away_same_team),
            today=date(2025, 9, 18),
        )
        self.assertEqual(records_same_team[1]["data"]["status"], "scheduled")

    def test_postponed_and_forfeit_cases_are_reported(self):
        postponed = b"INSERT INTO `field_data_field_wedstrijd_uitgesteld` VALUES ('node','wedstrijd',0,100,'und',0,0)"
        forfeit = b"INSERT INTO `field_data_field_wedstrijd_forfait` VALUES ('node','wedstrijd',0,100,'und',0,0)"
        true_postponed = postponed[:-2] + b"1)"
        true_forfeit = forfeit[:-2] + b"1)"
        records, report = extract_matches(FIXTURE_SQL.replace(postponed, true_postponed))
        self.assertEqual(records[0]["data"]["status"], "postponed")
        self.assertEqual(report["skipped_for_review"], [])
        for change, reason in ((FIXTURE_SQL.replace(forfeit, true_forfeit), "forfeit"),
                               (FIXTURE_SQL.replace(forfeit, true_forfeit).replace(postponed, true_postponed), "postponed_and_forfeit")):
            records, report = extract_matches(change)
            self.assertEqual([r["source_id"] for r in records], ["101"])
            self.assertEqual(report["skipped_for_review"], [{"nid": 100, "reason": reason}])

    def test_rejects_non_drupal_and_ambiguous_dates(self):
        for value in (b"2025-09-10", b"2025-09-10T20:00:00+02:00", b"2025-02-30 20:00:00"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                extract_matches(FIXTURE_SQL.replace(b"2025-09-10 20:00:00", value))

    def test_conflicting_translations_fail_in_both_orders(self):
        original = b"('node','wedstrijd',0,100,'und',0,'2025-09-10 20:00:00')"
        other = b"('node','wedstrijd',0,100,'nl',0,'2025-09-10 21:00:00')"
        for combined in (original + b"," + other, other + b"," + original):
            with self.subTest(combined=combined):
                with self.assertRaisesRegex(ValueError, "Conflicting values"):
                    extract_matches(FIXTURE_SQL.replace(original, combined))
        records, _ = extract_matches(FIXTURE_SQL.replace(original, original + b"," + original.replace(b"'und'", b"'nl'")))
        self.assertEqual(len(records), 2)

    def test_conflicting_score_and_reference_values_fail_in_both_orders(self):
        for original, other in (
            (b"('node','wedstrijd',0,100,'und',0,3)", b"('node','wedstrijd',0,100,'nl',0,4)"),
            (b"('node','wedstrijd',0,100,'und',0,40)", b"('node','wedstrijd',0,100,'nl',0,41)"),
        ):
            for combined in (original + b"," + other, other + b"," + original):
                with self.subTest(combined=combined), self.assertRaisesRegex(ValueError, "Conflicting values"):
                    extract_matches(FIXTURE_SQL.replace(original, combined))

    def test_rejects_unexpected_boolean_flags(self):
        for table in (b"uitgesteld", b"forfait"):
            original = b"INSERT INTO `field_data_field_wedstrijd_" + table + b"` VALUES ('node','wedstrijd',0,100,'und',0,0)"
            for bad_value in (b"2", b"-1", b"''"):
                bad = original[:-2] + bad_value + b")"
                with self.subTest(table=table, value=bad_value):
                    with self.assertRaisesRegex(ValueError, "Invalid flag"):
                        extract_matches(FIXTURE_SQL.replace(original, bad))

    def test_fails_closed_on_wrong_target_bundle_and_sanitizes_cli_errors(self):
        wrong_bundle = FIXTURE_SQL.replace(
            b"('node','wedstrijd',0,100,'und',0,20)",
            b"('node','wedstrijd',0,100,'und',0,10)",
        )
        with self.assertRaisesRegex(ValueError, "Wrong target bundle"):
            extract_matches(wrong_bundle)

        bad_utf8 = FIXTURE_SQL.replace(b"Home FC - Away FC", b"Bad\xffMatch")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_path = tmp_path / "bad.sql"
            out_path = tmp_path / "matches.json"
            rep_path = tmp_path / "report.json"
            sql_path.write_bytes(bad_utf8)
            script = Path(__file__).with_name("extract_drupal_matches.py")
            res = subprocess.run(
                [
                    sys.executable,
                    str(script),
                    "--sql",
                    str(sql_path),
                    "--output",
                    str(out_path),
                    "--report",
                    str(rep_path),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(res.returncode, 0)
            self.assertEqual(res.stderr.strip(), "Error: Failed to read or decode SQL input")
