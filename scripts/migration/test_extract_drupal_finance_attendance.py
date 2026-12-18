import unittest
import os
import stat
import tempfile
from pathlib import Path

from extract_drupal_finance_attendance import _write_private, extract


def field_table(name, value_column):
    return f"""CREATE TABLE `{name}` (
      `entity_type` varchar(32) NOT NULL,
      `bundle` varchar(32) NOT NULL,
      `deleted` tinyint NOT NULL,
      `entity_id` int NOT NULL,
      `delta` int NOT NULL,
      `{value_column}` varchar(255) DEFAULT NULL
    );"""


def row(name, value, entity_id=500):
    return f"INSERT INTO `{name}` VALUES ('node','boeking',0,{entity_id},0,'{value}');"


FIXTURE = """
CREATE TABLE `node` (
  `nid` int NOT NULL,
  `type` varchar(32),
  `status` int,
  `changed` int
);
INSERT INTO `node` VALUES (500,'boeking',1,1760000000),(501,'boeking',1,1760000001),(300,'wedstrijd',1,1760000002),(400,'article',1,1760000003),(401,'wedstrijd',0,1760000004);
""" + "\n".join([
    field_table("field_data_field_boeking_status", "field_boeking_status_value"),
    field_table("field_data_field_boeking_type", "field_boeking_type_value"),
    field_table("field_data_field_boeking_bedrag", "field_boeking_bedrag_value"),
    field_table("field_data_field_boeking_datum", "field_boeking_datum_value"),
    field_table("field_data_field_boeking_categorie", "field_boeking_categorie_value"),
    field_table("field_data_field_boeking_seizoen", "field_boeking_seizoen_nid"),
    field_table("field_data_field_boeking_speler", "field_boeking_speler_uid"),
    field_table("field_data_field_boeking_wedstrijd", "field_boeking_wedstrijd_nid"),
]) + "\n" + "\n".join([
    row("field_data_field_boeking_status", "1"),
    row("field_data_field_boeking_status", "0", 501),
    row("field_data_field_boeking_type", "Uitgave"),
    row("field_data_field_boeking_type", "Inkomst", 501),
    row("field_data_field_boeking_bedrag", "12.50"),
    row("field_data_field_boeking_bedrag", "30.00", 501),
    row("field_data_field_boeking_datum", "2025-01-15"),
    row("field_data_field_boeking_datum", "2025-02-15", 501),
    row("field_data_field_boeking_categorie", "Lidgeld"),
    row("field_data_field_boeking_categorie", "Inschrijving", 501),
]) + """
CREATE TABLE `rsvp` (
  `rsvp_id` int NOT NULL,
  `nid` int NOT NULL
);
INSERT INTO `rsvp` VALUES (77,300),(78,400),(79,401),(80,402);
CREATE TABLE `rsvp_invite` (
  `rsvp_id` int NOT NULL,
  `uid` int DEFAULT NULL,
  `response` varchar(16)
);
INSERT INTO `rsvp_invite` VALUES (77,14,'yes'),(77,14,'yes'),(77,15,'no'),(77,16,'maybe'),(77,0,'yes'),(77,NULL,'yes'),(78,17,'yes'),(79,18,'yes'),(80,19,'yes'),(81,20,'yes');
"""


class ExtractDrupalFinanceAttendanceTests(unittest.TestCase):
    def test_projects_booking_and_yes_response_without_personal_fields(self):
        bookings, appearances, report = extract(FIXTURE.encode())
        self.assertEqual(len(bookings), 2)
        self.assertEqual(bookings[0]["source_id"], "500")
        self.assertEqual(bookings[0]["data"]["amount"], -12.5)
        self.assertEqual(bookings[0]["data"]["status"], "paid")
        self.assertEqual(bookings[0]["data"]["category"], "Lidgeld")
        self.assertEqual(bookings[0]["references"], [])
        self.assertEqual(bookings[1]["source_id"], "501")
        self.assertEqual(bookings[1]["data"]["amount"], 30.0)
        self.assertEqual(bookings[1]["data"]["status"], "confirmed")
        self.assertEqual(bookings[1]["references"], [])
        self.assertEqual(appearances, [{
            "source_type": "match", "source_id": "300", "data": {},
            "references": [{
                "field": "appearances", "source_type": "drupal-user-player",
                "source_id": "14", "target_collection": "players",
            }],
        }])
        self.assertEqual(report["rsvp_response_counts"], {"maybe": 1, "no": 1, "yes": 8})
        reconciliation = report["appearance_reconciliation"]
        self.assertEqual(reconciliation["yes_response_count"], 8)
        self.assertEqual(reconciliation["eligible_yes_response_count"], 2)
        self.assertEqual(reconciliation["excluded_yes_invite_count"], 6)
        self.assertEqual(reconciliation["distinct_match_player_links"], 1)
        self.assertEqual(reconciliation["excluded_yes_counts"], {
            "intentional_non_match_event": 1,
            "unresolved_event_reference": 1,
            "unresolved_match_reference": 2,
            "unresolved_user_reference": 2,
        })
        self.assertEqual(len(reconciliation["private_review_items"]), 6)
        self.assertIn({
            "reason": "intentional_non_match_event",
            "rsvp_event_id": "78",
            "rsvp_user_id": "17",
            "match_source_id": "400",
        }, reconciliation["private_review_items"])
        self.assertIn({
            "reason": "unresolved_match_reference",
            "rsvp_event_id": "79",
            "rsvp_user_id": "18",
            "match_source_id": "401",
        }, reconciliation["private_review_items"])
        self.assertNotIn("comment", str(reconciliation))
        self.assertNotIn("name", str(bookings))

    def test_includes_players_with_match_events_without_yes_rsvp(self):
        fixture = FIXTURE + """
CREATE TABLE `wedstrijdverloop` (
  `id` int NOT NULL,
  `wedstrijd` int NOT NULL,
  `minuut` int NOT NULL,
  `speler1` int NOT NULL,
  `speler2` int NOT NULL,
  `type` varchar(32) NOT NULL
);
INSERT INTO `wedstrijdverloop` VALUES
  (1, 300, 5, 15, 16, 'doelpunt'),
  (2, 300, 12, 14, 21, 'doelpunt'),
  (3, 300, 20, 22, -1, 'geel'),
  (4, 300, 25, -2, 15, 'doelpunt'),
  (5, 300, 30, -1, -1, 'doelpunt'),
  (6, 401, 10, 23, -1, 'doelpunt');
"""
        _, appearances, report = extract(fixture.encode())
        self.assertEqual(appearances, [{
            "source_type": "match", "source_id": "300", "data": {},
            "references": [
                {"field": "appearances", "source_type": "drupal-user-player", "source_id": uid, "target_collection": "players"}
                for uid in ("14", "15", "16", "21", "22")
            ],
        }])
        reconciliation = report["appearance_reconciliation"]
        self.assertEqual(reconciliation["eligible_yes_response_count"], 2)
        self.assertEqual(reconciliation["event_inferred_appearance_count"], 4)
        self.assertEqual(reconciliation["distinct_match_player_links"], 5)

    def test_skips_published_match_without_yes_rsvp_when_events_have_no_players(self):
        fixture = FIXTURE.replace(
            "(401,'wedstrijd',0,1760000004);",
            "(401,'wedstrijd',0,1760000004),(301,'wedstrijd',1,1760000005),(302,'wedstrijd',1,1760000006);",
        ) + """
CREATE TABLE `wedstrijdverloop` (
  `id` int NOT NULL,
  `wedstrijd` int NOT NULL,
  `minuut` int NOT NULL,
  `speler1` int NOT NULL,
  `speler2` int NOT NULL,
  `type` varchar(32) NOT NULL
);
INSERT INTO `wedstrijdverloop` VALUES
  (1, 301, 10, -1, -1, 'doelpunt'),
  (2, 301, 20, -2, 24, 'doelpunt'),
  (3, 302, 15, 25, -1, 'doelpunt');
"""
        _, appearances, report = extract(fixture.encode())
        self.assertEqual(appearances, [
            {
                "source_type": "match",
                "source_id": "300",
                "data": {},
                "references": [{
                    "field": "appearances",
                    "source_type": "drupal-user-player",
                    "source_id": "14",
                    "target_collection": "players",
                }],
            },
            {
                "source_type": "match",
                "source_id": "302",
                "data": {},
                "references": [{
                    "field": "appearances",
                    "source_type": "drupal-user-player",
                    "source_id": "25",
                    "target_collection": "players",
                }],
            },
        ])
        reconciliation = report["appearance_reconciliation"]
        self.assertEqual(reconciliation["linked_match_count"], 2)
        self.assertEqual(reconciliation["event_inferred_appearance_count"], 1)
        self.assertEqual(reconciliation["distinct_match_player_links"], 2)

    def test_undated_source_paid_booking_stays_open_and_is_flagged_repeatably(self):
        fixture = FIXTURE.replace(
            "(500,'boeking',1,1760000000),(501,'boeking',1,1760000001),",
            "(500,'boeking',1,1760000000),(501,'boeking',1,1760000001),(502,'boeking',1,1760000002),",
        ) + "\n".join([
            row("field_data_field_boeking_status", "1", 502),
            row("field_data_field_boeking_type", "Inkomst", 502),
            row("field_data_field_boeking_bedrag", "45.00", 502),
            row("field_data_field_boeking_categorie", "Lidgeld", 502),
            row("field_data_field_boeking_seizoen", "9", 502),
        ])

        first = extract(fixture.encode())
        second = extract(fixture.encode())
        bookings, _, report = first
        undated = next(record for record in bookings if record["source_id"] == "502")
        self.assertEqual(undated["source_type"], "booking")
        self.assertIsNone(undated["data"]["date"])
        self.assertEqual(undated["data"]["status"], "confirmed")
        self.assertEqual(undated["references"][0]["source_id"], "9")
        reconciliation = report["booking_reconciliation"]
        self.assertEqual(reconciliation["missing_date_count"], 1)
        self.assertEqual(reconciliation["undated_source_paid_status_mismatch_count"], 1)
        self.assertEqual(reconciliation["private_review_items"], [{
            "source_id": "502",
            "source_status": "1",
            "target_status": "confirmed",
            "reason": "missing_date_means_unpaid",
        }])
        self.assertEqual(first, second)

    def test_unknown_payment_or_response_values_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "Unknown booking payment status"):
            extract(FIXTURE.replace("('node','boeking',0,500,0,'1')", "('node','boeking',0,500,0,'2')").encode())
        with self.assertRaisesRegex(ValueError, "Unknown RSVP response"):
            extract(FIXTURE.replace("(77,15,'no')", "(77,15,'attended')").encode())

    def test_private_output_is_restricted_and_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "private"
            directory.mkdir(mode=0o700)
            os.chmod(directory, 0o700)
            output = directory / "projection.json"
            _write_private(output, "[]\\n")
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            with self.assertRaises(FileExistsError):
                _write_private(output, "[]\\n")


if __name__ == "__main__":
    unittest.main()
