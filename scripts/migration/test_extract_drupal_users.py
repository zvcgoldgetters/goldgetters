import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from extract_drupal_users import extract_users_projection

FIXTURE_SQL = """
CREATE TABLE `users` (
  `uid` int(10) unsigned NOT NULL,
  `name` varchar(60) NOT NULL,
  `mail` varchar(254) DEFAULT '',
  `status` tinyint(4) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `role` (
  `rid` int(10) unsigned NOT NULL,
  `name` varchar(64) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `users_roles` (
  `uid` int(10) unsigned NOT NULL,
  `rid` int(10) unsigned NOT NULL
) ENGINE=InnoDB;

INSERT INTO `role` VALUES
  (1,'anonymous user'),
  (2,'authenticated user'),
  (3,'administrator'),
  (4,'speler'),
  (5,'organisator'),
  (6,'verslaggever'),
  (7,'artikelschrijver'),
  (8,'penningmeester'),
  (9,'supporter'),
  (10,'afgevaardigde'),
  (11,'fotograaf');

INSERT INTO `users` VALUES
  (0,'','',0),
  (10,'Synthetic Admin','admin@example.invalid',1),
  (20,'Synthetic Player Treasurer','player.treasurer@example.invalid',1),
  (30,'Synthetic Manager Editor','manager.editor@example.invalid',1),
  (40,'Synthetic Supporter','supporter@example.invalid',1),
  (50,'Synthetic Blocked','blocked@example.invalid',0);

INSERT INTO `users_roles` VALUES
  (10,3),
  (20,4),(20,8),
  (30,5),(30,6),(30,11),
  (40,9),
  (50,4);
"""


class ExtractDrupalUsersTests(unittest.TestCase):
    def test_maps_roles_excludes_supporter_and_blocked_and_requires_admin_allowlist(self):
        with self.assertRaisesRegex(ValueError, "Administrator role requires explicit allowlist"):
            extract_users_projection(FIXTURE_SQL)

        records, report = extract_users_projection(
            FIXTURE_SQL,
            allow_admin_uids={10},
            role_overrides={30: ["director", "team-manager", "editor"]},
        )
        self.assertEqual(
            records,
            [
                {
                    "uid": 10,
                    "email": "admin@example.invalid",
                    "display_name": "Synthetic Admin",
                    "roles": ["administrator"],
                },
                {
                    "uid": 20,
                    "email": "player.treasurer@example.invalid",
                    "display_name": "Synthetic Player Treasurer",
                    "roles": ["treasurer", "member"],
                },
                {
                    "uid": 30,
                    "email": "manager.editor@example.invalid",
                    "display_name": "Synthetic Manager Editor",
                    "roles": ["director", "team-manager", "editor"],
                },
            ],
        )
        self.assertEqual(report["selected_uids"], [10, 20, 30])
        self.assertEqual(report["excluded_blocked_uids"], [50])
        self.assertEqual(report["excluded_supporter_or_unassigned_uids"], [40])
        self.assertEqual(report["admin_uids"], [10])
        self.assertNotIn("example.invalid", json.dumps(report))
        self.assertNotIn("Synthetic", json.dumps(report))

    def test_fails_closed_on_duplicate_email_or_unknown_uid(self):
        dup = FIXTURE_SQL.replace(
            "player.treasurer@example.invalid",
            "ADMIN@example.invalid",
        )
        with self.assertRaisesRegex(ValueError, "Duplicate email"):
            extract_users_projection(dup, allow_admin_uids={10})
        with self.assertRaisesRegex(ValueError, "unknown uid"):
            extract_users_projection(FIXTURE_SQL, allow_admin_uids={10, 999})

    def test_cli_writes_projection_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_path = tmp_path / "dump.sql"
            out_path = tmp_path / "users.json"
            rep_path = tmp_path / "report.json"
            sql_path.write_text(FIXTURE_SQL, encoding="utf-8")
            script = Path(__file__).with_name("extract_drupal_users.py")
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
                    "--allow-admin-uids",
                    "10",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            self.assertEqual(len(json.loads(out_path.read_text())), 3)
            self.assertIn("source_sha256", json.loads(rep_path.read_text()))
            again = subprocess.run(
                [
                    sys.executable,
                    str(script),
                    "--sql",
                    str(sql_path),
                    "--output",
                    str(out_path),
                    "--report",
                    str(rep_path),
                    "--allow-admin-uids",
                    "10",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(again.returncode, 0)

    def test_role_overrides_enforce_admin_allowlist_and_allow_demotion(self):
        with self.assertRaisesRegex(ValueError, "Administrator role requires explicit allowlist"):
            extract_users_projection(
                FIXTURE_SQL,
                allow_admin_uids={10},
                role_overrides={20: ["administrator"]},
            )
        records, report = extract_users_projection(
            FIXTURE_SQL,
            role_overrides={10: ["member"]},
        )
        self.assertEqual(records[0]["uid"], 10)
        self.assertEqual(records[0]["roles"], ["member"])
        self.assertEqual(report["admin_uids"], [])

    def test_skips_binary_cache_page_blobs_and_sanitizes_decode_errors(self):
        blob_sql = (
            FIXTURE_SQL.encode("utf-8")
            + b"\nINSERT INTO `cache_page` VALUES ('k','\x1f\x8b\x08\x00\xff\xfe');\n"
        )
        records, _ = extract_users_projection(blob_sql, allow_admin_uids={10})
        self.assertEqual(len(records), 3)

        bad_users_sql = FIXTURE_SQL.encode("utf-8").replace(
            b"Synthetic Admin",
            b"Bad\xffAdmin",
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sql_path = tmp_path / "bad.sql"
            out_path = tmp_path / "users.json"
            rep_path = tmp_path / "report.json"
            sql_path.write_bytes(bad_users_sql)
            script = Path(__file__).with_name("extract_drupal_users.py")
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
                    "--allow-admin-uids",
                    "10",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(res.returncode, 0)
            self.assertEqual(
                res.stderr.strip(),
                "Error: Failed to read or decode SQL input",
            )
