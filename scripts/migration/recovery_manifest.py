#!/usr/bin/env python3
"""Validate the structure of a synthetic paired-checkpoint manifest.

This validator checks identifiers and metadata only. It does not inspect a
database, object store, backup, provider setting, or restore result.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from typing import Any

MAX_MANIFEST_BYTES = 5 * 1024 * 1024
MAX_JSON_NESTING = 128
MAX_MEDIA_OBJECTS = 25_000
MAX_MIGRATION_IDS = 10_000
MAX_VALIDATION_ERRORS = 100
TOKEN_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
SHA256_RE = re.compile(r"^[a-fA-F0-9]{64}$")
REVISION_RE = re.compile(r"^[a-fA-F0-9]{40,64}$")
DECISION_FIELDS = (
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
EVIDENCE_FIELDS = (
    "database_backup",
    "media_backup",
    "pair_consistency",
    "provider_state",
    "restore",
)


class _BoundedErrors(list[str]):
    """Keep malformed-input reports small and independent of submitted values."""

    def append(self, error: str) -> None:
        if len(self) < MAX_VALIDATION_ERRORS - 1:
            super().append(error)
        elif len(self) == MAX_VALIDATION_ERRORS - 1:
            super().append("validation stopped after the supported error limit")


def _object(value: Any, path: str, keys: set[str], errors: list[str]) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        errors.append(f"{path} must be an object")
        return None
    missing = keys - value.keys()
    if missing:
        errors.append(f"{path} is missing required fields")
    if value.keys() - keys:
        errors.append(f"{path} contains unsupported fields")
    return value


def _token(value: Any, path: str, errors: list[str]) -> None:
    if not isinstance(value, str) or not TOKEN_RE.fullmatch(value):
        errors.append(f"{path} must be a short non-empty identifier")


def _sha256(value: Any, path: str, errors: list[str]) -> None:
    if not isinstance(value, str) or not SHA256_RE.fullmatch(value):
        errors.append(f"{path} must be a SHA-256 hex digest")


def _timestamp(value: Any, path: str, errors: list[str]) -> None:
    if not isinstance(value, str):
        errors.append(f"{path} must be an ISO-8601 UTC timestamp")
        return
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        errors.append(f"{path} must be an ISO-8601 UTC timestamp")
        return
    if parsed.tzinfo is None or parsed.utcoffset() != timezone.utc.utcoffset(parsed):
        errors.append(f"{path} must use UTC")


def validate_manifest(value: Any) -> list[str]:
    """Return safe, value-free validation errors for a manifest object."""
    errors: list[str] = _BoundedErrors()
    root = _object(
        value,
        "manifest",
        {
            "schema_version",
            "environment",
            "manifest_id",
            "recovery_point_id",
            "database",
            "media",
            "application",
            "access_policy",
            "evidence",
            "production_decisions",
        },
        errors,
    )
    if root is None:
        return errors

    if type(root.get("schema_version")) is not int or root["schema_version"] != 1:
        errors.append("manifest.schema_version must be 1")
    if root.get("environment") != "synthetic":
        errors.append("manifest.environment must be synthetic")
    _token(root.get("manifest_id"), "manifest.manifest_id", errors)
    _token(root.get("recovery_point_id"), "manifest.recovery_point_id", errors)
    if root.get("access_policy") != "private":
        errors.append("manifest.access_policy must be private")

    database = _object(
        root.get("database"),
        "manifest.database",
        {"snapshot_id", "recovery_point_id", "captured_at", "sha256"},
        errors,
    )
    if database is not None:
        _token(database.get("snapshot_id"), "manifest.database.snapshot_id", errors)
        _token(database.get("recovery_point_id"), "manifest.database.recovery_point_id", errors)
        _timestamp(database.get("captured_at"), "manifest.database.captured_at", errors)
        _sha256(database.get("sha256"), "manifest.database.sha256", errors)
        if database.get("recovery_point_id") != root.get("recovery_point_id"):
            errors.append("manifest.database recovery point does not match the pair")

    media = _object(
        root.get("media"),
        "manifest.media",
        {"checkpoint_id", "recovery_point_id", "captured_at", "objects"},
        errors,
    )
    if media is not None:
        _token(media.get("checkpoint_id"), "manifest.media.checkpoint_id", errors)
        _token(media.get("recovery_point_id"), "manifest.media.recovery_point_id", errors)
        _timestamp(media.get("captured_at"), "manifest.media.captured_at", errors)
        if database is not None and media.get("checkpoint_id") == database.get("snapshot_id"):
            errors.append("manifest database and media checkpoint identifiers must differ")
        if media.get("recovery_point_id") != root.get("recovery_point_id"):
            errors.append("manifest.media recovery point does not match the pair")
        objects = media.get("objects")
        if not isinstance(objects, list):
            errors.append("manifest.media.objects must be a list")
        elif len(objects) > MAX_MEDIA_OBJECTS:
            errors.append("manifest.media.objects exceeds the supported entry limit")
        else:
            seen_object_ids: set[str] = set()
            for index, item in enumerate(objects):
                path = f"manifest.media.objects[{index}]"
                obj = _object(item, path, {"object_id", "version_id", "sha256"}, errors)
                if obj is None:
                    continue
                for field in ("object_id", "version_id"):
                    field_value = obj.get(field)
                    _token(field_value, f"{path}.{field}", errors)
                object_id = obj.get("object_id")
                if isinstance(object_id, str):
                    if object_id in seen_object_ids:
                        errors.append(
                            "manifest.media.objects contains duplicate object identifiers"
                        )
                    seen_object_ids.add(object_id)
                _sha256(obj.get("sha256"), f"{path}.sha256", errors)

    application = _object(
        root.get("application"),
        "manifest.application",
        {"revision", "schema_fingerprint", "migration_ids"},
        errors,
    )
    if application is not None:
        if not isinstance(application.get("revision"), str) or not REVISION_RE.fullmatch(
            application["revision"]
        ):
            errors.append("manifest.application.revision must be a commit hash")
        _sha256(
            application.get("schema_fingerprint"),
            "manifest.application.schema_fingerprint",
            errors,
        )
        migrations = application.get("migration_ids")
        if not isinstance(migrations, list) or not migrations:
            errors.append("manifest.application.migration_ids must be a non-empty list")
        elif len(migrations) > MAX_MIGRATION_IDS:
            errors.append("manifest.application.migration_ids exceeds the supported entry limit")
        else:
            seen_migrations: set[str] = set()
            for index, migration_id in enumerate(migrations):
                _token(migration_id, f"manifest.application.migration_ids[{index}]", errors)
                if isinstance(migration_id, str):
                    if migration_id in seen_migrations:
                        errors.append("manifest.application.migration_ids contains duplicates")
                    seen_migrations.add(migration_id)

    for section, fields in (
        ("evidence", EVIDENCE_FIELDS),
    ):
        record = _object(root.get(section), f"manifest.{section}", set(fields), errors)
        if record is not None:
            for field in fields:
                if record.get(field) != "unverified":
                    errors.append(f"manifest.{section}.{field} must remain unverified")

    decisions = _object(
        root.get("production_decisions"),
        "manifest.production_decisions",
        set(DECISION_FIELDS),
        errors,
    )
    if decisions is not None:
        for field in DECISION_FIELDS:
            path = f"manifest.production_decisions.{field}"
            decision = _object(
                decisions.get(field),
                path,
                {"selection", "value", "verification"},
                errors,
            )
            if decision is None:
                continue
            selection = decision.get("selection")
            value = decision.get("value")
            if selection == "unresolved":
                if value is not None:
                    errors.append(f"{path}.value must be null for an unresolved decision")
            elif selection == "user_selected":
                if not isinstance(value, str) or not value.strip() or len(value) > 160:
                    errors.append(f"{path}.value must be a short selected value")
            else:
                errors.append(f"{path}.selection must be user_selected or unresolved")
            if decision.get("verification") != "unverified":
                errors.append(f"{path}.verification must remain unverified")

    return errors


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON object key")
        result[key] = value
    return result


def _check_json_nesting(raw: bytes) -> str:
    """Reject excessive container nesting before the JSON parser recurses."""
    text = raw.decode("utf-8")
    depth = 0
    in_string = False
    escaped = False
    for character in text:
        if in_string:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == '"':
                in_string = False
        elif character == '"':
            in_string = True
        elif character in "[{":
            depth += 1
            if depth > MAX_JSON_NESTING:
                raise ValueError("manifest exceeds the supported nesting limit")
        elif character in "]}":
            depth -= 1
    return text


def load_manifest(path: Path) -> Any:
    with path.open("rb") as source:
        raw = source.read(MAX_MANIFEST_BYTES + 1)
    if len(raw) > MAX_MANIFEST_BYTES:
        raise ValueError("manifest exceeds the supported size limit")
    try:
        text = _check_json_nesting(raw)
        return json.loads(text, object_pairs_hook=_reject_duplicate_keys)
    except RecursionError as error:
        raise ValueError("manifest exceeds the supported nesting limit") from error


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="private or synthetic JSON manifest path")
    args = parser.parse_args()
    try:
        data = load_manifest(args.manifest)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError):
        print("manifest could not be read as a supported JSON document", file=sys.stderr)
        return 2
    errors = validate_manifest(data)
    if errors:
        print(json.dumps({"status": "invalid_structure", "errors": errors}, sort_keys=True))
        return 1
    print(
        json.dumps(
            {
                "status": "structure_valid_only",
                "backup_existence_verified": False,
                "pairing_verified": False,
                "provider_state_verified": False,
                "restore_verified": False,
            },
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
