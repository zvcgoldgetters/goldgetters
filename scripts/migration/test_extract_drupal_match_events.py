import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_match_events import extract_match_events

FIXTURE_SQL = b"""
CREATE TABLE `wedstrijdverloop` (
  `wedstrijd` int(4) NOT NULL,
  `id` int(2) NOT NULL,
  `minuut` int(2) NOT NULL,
  `speler1` int(4) NOT NULL,
  `speler2` int(4) NOT NULL,
  `type` enum('doelpunt','geel','rood') NOT NULL
) ENGINE=MyISAM DEFAULT CHARSET=latin1;

INSERT INTO `wedstrijdverloop` (`wedstrijd`, `id`, `minuut`, `speler1`, `speler2`, `type`) VALUES
(259, 2, 48, 14, 19, 'doelpunt'),
(259, 1, -1, -1, -1, ''),
(259, 3, 50, -2, 14, 'doelpunt'),
(259, 4, 52, -3, 19, 'doelpunt'),
(259, 5, 55, 14, -1, 'geel'),
(259, 6, 60, 19, -1, 'rood');
"""


class ExtractMatchEventsTests(unittest.TestCase):
    def test_extracts_events_ordered_by_id_with_special_sentinel_rules(self) -> None:
        records, report = extract_match_events(FIXTURE_SQL)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["source_type"], "match")
        self.assertEqual(records[0]["source_id"], "259")
        events = records[0]["data"]["events"]
        self.assertEqual(
            events,
            [
                {"eventType": "goal", "ownGoal": "none"},
                {
                    "eventType": "goal",
                    "ownGoal": "none",
                    "minute": 48,
                    "player_source_id": "14",
                    "assist_player_source_id": "19",
                },
                {
                    "eventType": "goal",
                    "ownGoal": "goldgetters",
                    "minute": 50,
                },
                {
                    "eventType": "goal",
                    "ownGoal": "opponent",
                    "minute": 52,
                    "assist_player_source_id": "19",
                },
                {
                    "eventType": "yellow-card",
                    "ownGoal": "none",
                    "minute": 55,
                    "player_source_id": "14",
                },
                {
                    "eventType": "red-card",
                    "ownGoal": "none",
                    "minute": 60,
                    "player_source_id": "19",
                },
            ],
        )
        self.assertEqual(
            report["counts"],
            {
                "matches": 1,
                "events": 6,
                "goals": 4,
                "yellow_cards": 1,
                "red_cards": 1,
                "unknown_minutes": 1,
                "unknown_players": 1,
                "goldgetters_own_goals": 1,
                "opponent_own_goals": 1,
                "dropped_goldgetters_own_goal_assists": 1,
            },
        )

    def test_cli_writes_output_and_report(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_path = tmp_path / "dump.sql"
            out_path = tmp_path / "match-events.json"
            report_path = tmp_path / "report.json"
            sql_path.write_bytes(FIXTURE_SQL)

            subprocess.run(
                [
                    sys.executable,
                    str(
                        Path(__file__).with_name(
                            "extract_drupal_match_events.py"
                        )
                    ),
                    "--sql",
                    str(sql_path),
                    "--output",
                    str(out_path),
                    "--report",
                    str(report_path),
                ],
                check=True,
            )

            records = json.loads(out_path.read_text(encoding="utf-8"))
            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertEqual(len(records), 1)
            self.assertEqual(report["counts"]["events"], 6)


if __name__ == "__main__":
    unittest.main()
