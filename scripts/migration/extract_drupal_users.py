#!/usr/bin/env python3
"""Extract a reviewed drupal-users projection from a private Drupal SQL dump.

Reads only users (uid, name, mail, status), role, and users_roles.
Never emits password hashes, session data, or PII in error messages or reports.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
from pathlib import Path

from extract_drupal_reference_entities import (
    read_sql_bytes,
    sql_statements_bytes,
)
from extract_drupal_user_players import (
    INSERT_WITH_COLS_RE,
    _parse_int,
    _strip_leading_comments,
    parse_value_tuples,
)
from inventory import CREATE_TABLE_RE, parse_columns, sha256

NEEDED_TABLES = {"users", "role", "users_roles"}
NEEDED_MARKERS = tuple(f"`{table}`".encode("ascii") for table in NEEDED_TABLES)
VALID_PAYLOAD_ROLES = (
    "administrator",
    "director",
    "team-manager",
    "treasurer",
    "editor",
    "member",
)
DRUPAL_ROLE_MAP = {
    "penningmeester": "treasurer",
    "verslaggever": "editor",
    "artikelschrijver": "editor",
    "fotograaf": "editor",
    "organisator": "team-manager",
    "afgevaardigde": "team-manager",
    "speler": "member",
}
IGNORED_DRUPAL_ROLES = {"anonymous user", "authenticated user", "supporter"}


def _parse_uid_set(raw: str | None) -> set[int]:
    if not raw:
        return set()
    uids: set[int] = set()
    for part in raw.split(","):
        token = part.strip()
        if not token:
            continue
        uid = _parse_int(token, "uid option")
        if uid <= 0:
            raise ValueError("UID options must be positive integers")
        uids.add(uid)
    return uids


def _parse_role_overrides(raw: str | None) -> dict[int, list[str]]:
    if not raw:
        return {}
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError("Role overrides must be a JSON object")
    overrides: dict[int, list[str]] = {}
    for key, value in parsed.items():
        uid = _parse_int(str(key), "role override uid")
        if uid <= 0 or not isinstance(value, list) or not value:
            raise ValueError("Invalid role override entry")
        roles: list[str] = []
        for role in value:
            if not isinstance(role, str) or role not in VALID_PAYLOAD_ROLES:
                raise ValueError("Invalid Payload role in overrides")
            if role not in roles:
                roles.append(role)
        overrides[uid] = roles
    return overrides


def _collect_tables(
    dump: bytes,
) -> tuple[dict[str, list[str]], dict[str, list[list[str | None]]]]:
    """Filter needed tables at the byte level before strict UTF-8 decoding."""
    columns: dict[str, list[str]] = {}
    rows: dict[str, list[list[str | None]]] = {name: [] for name in NEEDED_TABLES}
    for raw_stmt in sql_statements_bytes(dump):
        head = raw_stmt[:300]
        if not any(marker in head for marker in NEEDED_MARKERS):
            continue
        statement = _strip_leading_comments(
            raw_stmt.decode("utf-8", errors="strict")
        )
        if not statement:
            continue
        create_match = CREATE_TABLE_RE.match(statement)
        if create_match:
            name = create_match.group("name")
            if name in NEEDED_TABLES:
                columns[name] = [
                    col["name"]
                    for col in parse_columns(create_match.group("body"))
                    if col["name"]
                ]
            continue
        insert_match = INSERT_WITH_COLS_RE.match(statement)
        if insert_match:
            name = insert_match.group("name")
            if name not in NEEDED_TABLES:
                continue
            if name not in columns:
                raise ValueError(f"Missing schema for {name}")
            explicit_cols = insert_match.group("cols")
            col_order = (
                [c.strip().strip("`") for c in explicit_cols.split(",")]
                if explicit_cols
                else columns[name]
            )
            col_index = {col: idx for idx, col in enumerate(col_order)}
            for tuple_row in parse_value_tuples(insert_match.group("values")):
                if len(tuple_row) != len(col_order):
                    raise ValueError(f"Column arity mismatch in {name}")
                rows[name].append(
                    [tuple_row[col_index[col]] for col in columns[name]]
                )
    return columns, rows


def extract_users_projection(
    dump: bytes | str,
    *,
    allow_admin_uids: set[int] | None = None,
    include_uids: set[int] | None = None,
    exclude_uids: set[int] | None = None,
    role_overrides: dict[int, list[str]] | None = None,
) -> tuple[list[dict[str, object]], dict[str, object]]:
    allow_admins = allow_admin_uids or set()
    includes = include_uids or set()
    excludes = exclude_uids or set()
    overrides = role_overrides or {}

    if includes & excludes:
        raise ValueError("include_uids and exclude_uids cannot overlap")

    dump_bytes = dump.encode("utf-8") if isinstance(dump, str) else dump
    columns, rows = _collect_tables(dump_bytes)
    for table in NEEDED_TABLES:
        if table not in columns:
            raise ValueError(f"Missing required table {table}")

    u_idx = {col: idx for idx, col in enumerate(columns["users"])}
    r_idx = {col: idx for idx, col in enumerate(columns["role"])}
    ur_idx = {col: idx for idx, col in enumerate(columns["users_roles"])}

    role_names: dict[int, str] = {}
    for row in rows["role"]:
        rid = _parse_int(row[r_idx["rid"]], "role.rid")
        name = (row[r_idx["name"]] or "").strip()
        if not name:
            raise ValueError("Empty role name")
        role_names[rid] = name

    user_roles_by_uid: dict[int, set[str]] = {}
    for row in rows["users_roles"]:
        uid = _parse_int(row[ur_idx["uid"]], "users_roles.uid")
        rid = _parse_int(row[ur_idx["rid"]], "users_roles.rid")
        if rid not in role_names:
            raise ValueError("Unknown role reference in users_roles")
        user_roles_by_uid.setdefault(uid, set()).add(role_names[rid])

    parsed_users: dict[int, tuple[str, str, int]] = {}
    for row in rows["users"]:
        uid = _parse_int(row[u_idx["uid"]], "users.uid")
        if uid <= 0:
            continue
        if uid in parsed_users:
            raise ValueError("Duplicate uid in users table")
        name = (row[u_idx["name"]] or "").strip()
        mail = (row[u_idx["mail"]] or "").strip().lower()
        status = _parse_int(row[u_idx["status"]], "users.status")
        parsed_users[uid] = (name, mail, status)

    unknown_uids = (
        allow_admins | includes | excludes | set(overrides)
    ) - set(parsed_users)
    if unknown_uids:
        raise ValueError("Option references unknown uid")

    records: list[dict[str, object]] = []
    seen_emails: set[str] = set()
    excluded_blocked_uids: list[int] = []
    excluded_ineligible_uids: list[int] = []
    admin_uids: list[int] = []
    role_counts: dict[str, int] = {}

    for uid in sorted(parsed_users):
        name, mail, status = parsed_users[uid]
        if uid in excludes:
            excluded_ineligible_uids.append(uid)
            continue
        if status != 1:
            if uid in includes or uid in allow_admins or uid in overrides:
                raise ValueError("Cannot include or override blocked user")
            excluded_blocked_uids.append(uid)
            continue

        drupal_roles = user_roles_by_uid.get(uid, set())
        mapped_set: set[str] = set()
        for role_name in drupal_roles:
            if role_name == "administrator":
                mapped_set.add("administrator")
            elif role_name in DRUPAL_ROLE_MAP:
                mapped_set.add(DRUPAL_ROLE_MAP[role_name])
            elif role_name not in IGNORED_DRUPAL_ROLES:
                raise ValueError(f"Unsupported Drupal role {role_name}")

        if uid in overrides:
            roles = list(overrides[uid])
        else:
            roles = [
                role for role in VALID_PAYLOAD_ROLES if role in mapped_set
            ]

        if "administrator" in roles and uid not in allow_admins:
            raise ValueError("Administrator role requires explicit allowlist")

        if not roles and uid not in includes:
            excluded_ineligible_uids.append(uid)
            continue
        if not roles:
            raise ValueError("Included user requires at least one Payload role")
        if not name:
            raise ValueError("Selected user has empty display name")
        if not mail or "@" not in mail or any(ch.isspace() for ch in mail):
            raise ValueError("Selected user has invalid email")
        if mail in seen_emails:
            raise ValueError("Duplicate email among selected users")
        seen_emails.add(mail)

        if "administrator" in roles:
            admin_uids.append(uid)
        for role in roles:
            role_counts[role] = role_counts.get(role, 0) + 1

        records.append(
            {
                "uid": uid,
                "email": mail,
                "display_name": name,
                "roles": roles,
            }
        )

    report: dict[str, object] = {
        "selected_count": len(records),
        "selected_uids": [r["uid"] for r in records],
        "excluded_blocked_uids": excluded_blocked_uids,
        "excluded_supporter_or_unassigned_uids": excluded_ineligible_uids,
        "admin_uids": admin_uids,
        "role_counts": role_counts,
    }
    return records, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--allow-admin-uids", default="")
    parser.add_argument("--include-uids", default="")
    parser.add_argument("--exclude-uids", default="")
    parser.add_argument("--role-overrides", default="")
    args = parser.parse_args()

    sql_path = args.sql.resolve()
    out_path = args.output.resolve()
    rep_path = args.report.resolve()
    if out_path == sql_path or rep_path == sql_path or out_path == rep_path:
        raise ValueError(
            "Output paths must be distinct from each other and the SQL input"
        )
    if out_path.exists() or rep_path.exists():
        raise ValueError("Refusing to overwrite existing output or report file")

    dump = read_sql_bytes(sql_path)
    records, report = extract_users_projection(
        dump,
        allow_admin_uids=_parse_uid_set(args.allow_admin_uids),
        include_uids=_parse_uid_set(args.include_uids),
        exclude_uids=_parse_uid_set(args.exclude_uids),
        role_overrides=_parse_role_overrides(args.role_overrides),
    )
    report["source_sha256"] = sha256(sql_path)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    rep_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
    rep_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, gzip.BadGzipFile, UnicodeDecodeError, json.JSONDecodeError):
        print("Error: Failed to read or decode SQL input", file=sys.stderr)
        raise SystemExit(1)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        raise SystemExit(1)
    except Exception:
        print("Error: Unexpected extraction failure", file=sys.stderr)
        raise SystemExit(1)
