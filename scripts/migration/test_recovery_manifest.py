import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from recovery_manifest import (
    MAX_MANIFEST_BYTES,
    MAX_MIGRATION_IDS,
    MAX_VALIDATION_ERRORS,
    load_manifest,
    validate_manifest,
)


def synthetic_manifest():
    return {
        "schema_version": 1,
        "environment": "synthetic",
        "manifest_id": "synthetic-manifest-001",
        "recovery_point_id": "synthetic-recovery-point-001",
        "database": {
            "snapshot_id": "synthetic-db-snapshot-001",
            "recovery_point_id": "synthetic-recovery-point-001",
            "captured_at": "2026-01-02T03:04:05Z",
            "sha256": "a" * 64,
        },
        "media": {
            "checkpoint_id": "synthetic-media-checkpoint-001",
            "recovery_point_id": "synthetic-recovery-point-001",
            "captured_at": "2026-01-02T03:04:10Z",
            "objects": [
                {
                    "object_id": "synthetic-object-001",
                    "version_id": "synthetic-version-001",
                    "sha256": "b" * 64,
                }
            ],
        },
        "application": {
            "revision": "c" * 40,
            "schema_fingerprint": "d" * 64,
            "migration_ids": ["synthetic-migration-001"],
        },
        "access_policy": "private",
        "evidence": {
            "database_backup": "unverified",
            "media_backup": "unverified",
            "pair_consistency": "unverified",
            "provider_state": "unverified",
            "restore": "unverified",
        },
        "production_decisions": {
            key: {"selection": "unresolved", "value": None, "verification": "unverified"}
            for key in (
                "rpo",
                "rto",
                "retention",
                "encryption",
                "key_custody",
                "key_expiry",
                "access_expiry",
                "least_privilege",
                "monitoring",
                "alert_owner",
            )
        },
    }


class RecoveryManifestTests(unittest.TestCase):
    def test_synthetic_pair_structure_is_valid_without_claiming_recovery_evidence(self):
        manifest = synthetic_manifest()

        self.assertEqual(validate_manifest(manifest), [])
        self.assertEqual(manifest["evidence"]["restore"], "unverified")

    def test_database_and_media_must_share_recovery_point(self):
        manifest = synthetic_manifest()
        manifest["media"]["recovery_point_id"] = "synthetic-other-point"

        self.assertIn(
            "manifest.media recovery point does not match the pair",
            validate_manifest(manifest),
        )

    def test_database_and_media_checkpoint_identifiers_must_differ(self):
        manifest = synthetic_manifest()
        manifest["media"]["checkpoint_id"] = manifest["database"]["snapshot_id"]

        self.assertIn(
            "manifest database and media checkpoint identifiers must differ",
            validate_manifest(manifest),
        )

    def test_checkpoint_metadata_and_private_policy_are_required(self):
        manifest = synthetic_manifest()
        manifest["database"]["captured_at"] = "not-a-time"
        manifest["media"]["objects"][0]["sha256"] = "not-a-digest"
        manifest["access_policy"] = "public"
        errors = validate_manifest(manifest)

        self.assertIn("manifest.database.captured_at must be an ISO-8601 UTC timestamp", errors)
        self.assertIn("manifest.media.objects[0].sha256 must be a SHA-256 hex digest", errors)
        self.assertIn("manifest.access_policy must be private", errors)

    def test_production_decisions_and_evidence_cannot_be_marked_verified(self):
        manifest = synthetic_manifest()
        manifest["production_decisions"]["rpo"]["selection"] = "user_selected"
        manifest["production_decisions"]["rpo"]["value"] = "synthetic target"
        manifest["production_decisions"]["rpo"]["verification"] = "verified"
        manifest["evidence"]["restore"] = "verified"
        errors = validate_manifest(manifest)

        self.assertIn(
            "manifest.production_decisions.rpo.verification must remain unverified",
            errors,
        )
        self.assertIn("manifest.evidence.restore must remain unverified", errors)

    def test_selected_policy_value_is_distinguished_from_unverified_provider_state(self):
        manifest = synthetic_manifest()
        manifest["production_decisions"]["retention"] = {
            "selection": "user_selected",
            "value": "synthetic seven-day period",
            "verification": "unverified",
        }

        self.assertEqual(validate_manifest(manifest), [])

    def test_duplicate_media_identifiers_and_unknown_fields_are_rejected(self):
        manifest = synthetic_manifest()
        manifest["media"]["objects"].append(dict(manifest["media"]["objects"][0]))
        manifest["database"]["private_export_path"] = "/private/source.sql"
        errors = validate_manifest(manifest)

        self.assertIn("manifest.database contains unsupported fields", errors)
        self.assertIn("manifest.media.objects contains duplicate object identifiers", errors)
        self.assertNotIn("/private/source.sql", " ".join(errors))

    def test_loader_rejects_duplicate_json_keys_and_oversized_input(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic.json"
            path.write_text('{"schema_version": 1, "schema_version": 1}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON object key"):
                load_manifest(path)

            path.write_bytes(b" " * (MAX_MANIFEST_BYTES + 1))
            with self.assertRaisesRegex(ValueError, "supported size limit"):
                load_manifest(path)

    def test_migration_ids_and_validation_errors_are_bounded(self):
        manifest = synthetic_manifest()
        manifest["application"]["migration_ids"] = ["bad id"] * (MAX_MIGRATION_IDS + 1)

        errors = validate_manifest(manifest)

        self.assertLessEqual(len(errors), MAX_VALIDATION_ERRORS)
        self.assertIn(
            "manifest.application.migration_ids exceeds the supported entry limit", errors
        )
        self.assertFalse(any("migration_ids[" in error for error in errors))
        self.assertNotIn("bad id", " ".join(errors))

        manifest["application"]["migration_ids"] = ["bad id"]
        manifest["media"]["objects"] = [{}] * 1_000
        errors = validate_manifest(manifest)
        self.assertEqual(len(errors), MAX_VALIDATION_ERRORS)
        self.assertEqual(errors[-1], "validation stopped after the supported error limit")
        self.assertNotIn("bad id", " ".join(errors))

    def test_loader_and_cli_reject_excessive_json_nesting_without_traceback(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic-deep.json"
            path.write_text("[" * 10_000 + "0" + "]" * 10_000, encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "nesting limit"):
                load_manifest(path)

            result = subprocess.run(
                [sys.executable, "scripts/migration/recovery_manifest.py", str(path)],
                capture_output=True,
                check=False,
                text=True,
            )

        self.assertEqual(result.returncode, 2)
        self.assertEqual(
            result.stderr,
            "manifest could not be read as a supported JSON document\n",
        )
        self.assertNotIn("Traceback", result.stderr)

        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic-brackets-in-string.json"
            expected = "[" * 1_000 + "]" * 1_000
            path.write_text(json.dumps(expected), encoding="utf-8")
            self.assertEqual(load_manifest(path), expected)

    def test_cli_reports_only_structural_validation_and_unverified_claims(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic.json"
            path.write_text(json.dumps(synthetic_manifest()), encoding="utf-8")
            result = subprocess.run(
                [sys.executable, "scripts/migration/recovery_manifest.py", str(path)],
                capture_output=True,
                check=False,
                text=True,
            )

        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report["status"], "structure_valid_only")
        self.assertFalse(report["backup_existence_verified"])
        self.assertFalse(report["pairing_verified"])
        self.assertFalse(report["provider_state_verified"])
        self.assertFalse(report["restore_verified"])
        self.assertNotIn("synthetic-object-001", result.stdout)


if __name__ == "__main__":
    unittest.main()
