#!/usr/bin/env python3
"""Extract a reviewed drupal-user-players projection from a private Drupal SQL dump.

Reads only users (uid, name, status), role, users_roles, and player-relevant
field tables. Never reads or emits emails, password hashes, or session data.
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
from pathlib import Path
from typing import Iterable

from inventory import CREATE_TABLE_RE, parse_columns, sha256, sql_statements

VALID_STATUSES = {"active", "reserve", "inactive", "historical"}
NEEDED_TABLES = {
    "users",
    "role",
    "users_roles",
    "field_data_field_gebruiker_reserve",
    "field_data_field_gebruiker_rugnummer",
    "field_data_field_gebruiker_positie",
    "field_data_field_gebruiker_functie",
    "field_data_field_gebruiker_licentie",
    "field_data_field_gebruiker_aansluiting",
    "field_data_field_gebruiker_geboortedatum",
    "field_data_field_boeking_speler",
    "field_data_field_wedstrijd_reserve",
}
INSERT_WITH_COLS_RE = re.compile(
    r"^INSERT\s+INTO\s+`(?P<name>[^`]+)`\s*(?:\((?P<cols>[^)]*)\))?\s*VALUES\s*(?P<values>.*)$",
    re.DOTALL | re.IGNORECASE,
)
MYSQL_ESCAPES = {
    "0": "\0",
    "b": "\b",
    "n": "\n",
    "r": "\r",
    "t": "\t",
    "Z": "\x1a",
    "\\": "\\",
    "'": "'",
    '"': '"',
}


def read_sql_dump(path: Path) -> str:
    """Read a plain or gzipped SQL dump as strict UTF-8."""
    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8", errors="strict") as handle:
            return handle.read()
    return path.read_text(encoding="utf-8", errors="strict")


def _strip_leading_comments(statement: str) -> str:
    """Strip leading SQL `--` comments and whitespace from a statement."""
    lines = statement.splitlines()
    idx = 0
    while idx < len(lines):
        stripped = lines[idx].strip()
        if not stripped or stripped.startswith("--"):
            idx += 1
        else:
            break
    return "\n".join(lines[idx:]).strip()


def _parse_int(value: str | None, field: str) -> int:
    """Parse a strict base-10 integer without echoing invalid input values."""
    if value is None or not re.fullmatch(r"-?\d+", value.strip()):
        raise ValueError(f"Invalid integer for {field}")
    return int(value.strip())


def parse_value_tuples(values: str) -> list[list[str | None]]:
    """Decode MySQL INSERT VALUES tuples without logging row contents."""
    rows: list[list[str | None]] = []
    index = 0
    length = len(values)
    while index < length:
        while index < length and values[index] in " ,\n\r\t":
            index += 1
        if index >= length:
            break
        if values[index] != "(":
            raise ValueError("Malformed SQL VALUES tuple")
        index += 1
        row: list[str | None] = []
        closed = False
        while index < length:
            while index < length and values[index] in " \t\r\n":
                index += 1
            if index >= length:
                break
            if values[index] == "'":
                index += 1
                chars: list[str] = []
                terminated = False
                while index < length:
                    ch = values[index]
                    if ch == "'":
                        if index + 1 < length and values[index + 1] == "'":
                            chars.append("'")
                            index += 2
                        else:
                            index += 1
                            terminated = True
                            break
                    elif ch == "\\":
                        if index + 1 >= length:
                            raise ValueError("Unterminated escape in SQL string")
                        esc = values[index + 1]
                        chars.append(MYSQL_ESCAPES.get(esc, esc))
                        index += 2
                    else:
                        chars.append(ch)
                        index += 1
                if not terminated:
                    raise ValueError("Unterminated string in SQL tuple")
                row.append("".join(chars))
            else:
                end = index
                while end < length and values[end] not in ",)":
                    end += 1
                token = values[index:end].strip()
                if not token:
                    raise ValueError("Empty unquoted token in SQL tuple")
                row.append(None if token.upper() == "NULL" else token)
                index = end
            while index < length and values[index] in " \t\r\n":
                index += 1
            if index < length and values[index] == ",":
                index += 1
            elif index < length and values[index] == ")":
                index += 1
                closed = True
                break
            else:
                raise ValueError("Malformed delimiter in SQL tuple")
        if not closed:
            raise ValueError("Unterminated SQL tuple")
        rows.append(row)
    return rows


def collect_tables(dump: str) -> tuple[dict[str, list[str]], dict[str, list[list[str | None]]]]:
    """Extract column lists and validated row tuples for the needed Drupal tables only."""
    columns: dict[str, list[str]] = {}
    rows: dict[str, list[list[str | None]]] = {name: [] for name in NEEDED_TABLES}
    for raw_statement in sql_statements(dump):
        statement = _strip_leading_comments(raw_statement)
        if not statement:
            continue
        create_match = CREATE_TABLE_RE.match(statement)
        if create_match:
            name = create_match.group("name")
            if name in NEEDED_TABLES:
                columns[name] = [col["name"] for col in parse_columns(create_match.group("body")) if col["name"]]
            continue
        insert_match = INSERT_WITH_COLS_RE.match(statement)
        if insert_match:
            name = insert_match.group("name")
            if name not in NEEDED_TABLES:
                continue
            if name not in columns:
                raise ValueError(f"Missing table schema before INSERT for {name}")
            table_cols = columns[name]
            cols_spec = insert_match.group("cols")
            if cols_spec is not None:
                insert_cols = [c.strip().strip("`") for c in cols_spec.split(",") if c.strip()]
                if not insert_cols or any(c not in table_cols for c in insert_cols):
                    raise ValueError(f"Invalid INSERT column list for {name}")
                col_positions = [table_cols.index(c) for c in insert_cols]
                for parsed_row in parse_value_tuples(insert_match.group("values")):
                    if len(parsed_row) != len(insert_cols):
                        raise ValueError(f"Unexpected column count in {name}")
                    normalized: list[str | None] = [None] * len(table_cols)
                    for src_idx, dst_idx in enumerate(col_positions):
                        normalized[dst_idx] = parsed_row[src_idx]
                    rows[name].append(normalized)
            else:
                for parsed_row in parse_value_tuples(insert_match.group("values")):
                    if len(parsed_row) != len(table_cols):
                        raise ValueError(f"Unexpected column count in {name}")
                    rows[name].append(parsed_row)
    return columns, rows


def _require_col_index(columns: dict[str, list[str]], table: str, column: str) -> int:
    cols = columns.get(table)
    if not cols or column not in cols:
        raise ValueError(f"Missing required column {table}.{column}")
    return cols.index(column)


def extract_projection(
    dump: str,
    *,
    include_uids: Iterable[int] = (),
    status_overrides: dict[int, str] | None = None,
) -> tuple[list[dict[str, object]], dict[str, object]]:
    """Build the reviewed player projection and a non-PII reconciliation report."""
    included_list = list(include_uids)
    for uid in included_list:
        if uid <= 0:
            raise ValueError("Included UIDs must be positive integers")
    included_set = set(included_list)

    overrides = status_overrides or {}
    for uid, status in overrides.items():
        if uid <= 0 or status not in VALID_STATUSES:
            raise ValueError("Invalid status override")

    columns, rows = collect_tables(dump)
    if "users" not in columns or not rows["users"]:
        raise ValueError("Drupal export is missing users schema or rows")

    role_name_idx = _require_col_index(columns, "role", "name")
    role_rid_idx = _require_col_index(columns, "role", "rid")
    speler_rids = {
        row[role_rid_idx]
        for row in rows["role"]
        if row[role_name_idx] == "speler" and row[role_rid_idx] is not None
    }
    if not speler_rids:
        raise ValueError("Drupal export does not define the speler role")

    ur_uid_idx = _require_col_index(columns, "users_roles", "uid")
    ur_rid_idx = _require_col_index(columns, "users_roles", "rid")
    speler_uids = {
        _parse_int(row[ur_uid_idx], "users_roles.uid")
        for row in rows["users_roles"]
        if row[ur_uid_idx] is not None and row[ur_rid_idx] in speler_rids
    }

    reserve_by_uid: dict[int, str | None] = {}
    if "field_data_field_gebruiker_reserve" in columns:
        res_eid_idx = _require_col_index(columns, "field_data_field_gebruiker_reserve", "entity_id")
        res_del_idx = _require_col_index(columns, "field_data_field_gebruiker_reserve", "deleted")
        res_val_idx = _require_col_index(
            columns, "field_data_field_gebruiker_reserve", "field_gebruiker_reserve_value"
        )
        for row in rows["field_data_field_gebruiker_reserve"]:
            if row[res_del_idx] == "0" and row[res_eid_idx] is not None:
                reserve_by_uid[_parse_int(row[res_eid_idx], "field_gebruiker_reserve.entity_id")] = row[res_val_idx]

    boeking_uids: set[int] = set()
    if "field_data_field_boeking_speler" in columns:
        boeking_del_idx = _require_col_index(columns, "field_data_field_boeking_speler", "deleted")
        boeking_uid_idx = _require_col_index(columns, "field_data_field_boeking_speler", "field_boeking_speler_uid")
        boeking_uids = {
            _parse_int(row[boeking_uid_idx], "field_boeking_speler.uid")
            for row in rows["field_data_field_boeking_speler"]
            if row[boeking_del_idx] == "0" and row[boeking_uid_idx] is not None
        }

    wres_uids: set[int] = set()
    if "field_data_field_wedstrijd_reserve" in columns:
        wres_del_idx = _require_col_index(columns, "field_data_field_wedstrijd_reserve", "deleted")
        wres_uid_idx = _require_col_index(columns, "field_data_field_wedstrijd_reserve", "field_wedstrijd_reserve_uid")
        wres_uids = {
            _parse_int(row[wres_uid_idx], "field_wedstrijd_reserve.uid")
            for row in rows["field_data_field_wedstrijd_reserve"]
            if row[wres_del_idx] == "0" and row[wres_uid_idx] is not None
        }

    u_uid_idx = _require_col_index(columns, "users", "uid")
    u_name_idx = _require_col_index(columns, "users", "name")
    u_status_idx = _require_col_index(columns, "users", "status")
    u_picture_idx = columns["users"].index("picture") if "picture" in columns["users"] else None

    def _collect_field(table: str, value_col: str) -> dict[int, str | None]:
        result: dict[int, str | None] = {}
        if table in columns:
            eid_idx = _require_col_index(columns, table, "entity_id")
            del_idx = _require_col_index(columns, table, "deleted")
            val_idx = _require_col_index(columns, table, value_col)
            for row in rows[table]:
                if row[del_idx] == "0" and row[eid_idx] is not None:
                    result[_parse_int(row[eid_idx], f"{table}.entity_id")] = row[val_idx]
        return result

    shirt_by_uid = _collect_field(
        "field_data_field_gebruiker_rugnummer", "field_gebruiker_rugnummer_value"
    )
    position_by_uid = _collect_field(
        "field_data_field_gebruiker_positie", "field_gebruiker_positie_value"
    )
    functie_by_uid = _collect_field(
        "field_data_field_gebruiker_functie", "field_gebruiker_functie_value"
    )
    license_by_uid = _collect_field(
        "field_data_field_gebruiker_licentie", "field_gebruiker_licentie_value"
    )
    joined_by_uid = _collect_field(
        "field_data_field_gebruiker_aansluiting", "field_gebruiker_aansluiting_value"
    )
    birth_by_uid = _collect_field(
        "field_data_field_gebruiker_geboortedatum", "field_gebruiker_geboortedatum_value"
    )

    position_map = {
        "doelman": "goalkeeper",
        "veldspeler": "outfield",
    }
    role_map = {
        "kapitein": "captain",
        "voorzitter": "chairman",
        "secretaris": "secretary",
        "webmaster": "webmaster",
        "speler": "player",
    }

    def _normalize_date(raw: str | None) -> str | None:
        if not raw:
            return None
        candidate = raw.strip()[:10]
        if len(candidate) == 10 and candidate[4] == "-" and candidate[7] == "-":
            return candidate
        return None

    parsed_users: list[tuple[int, list[str | None]]] = []
    seen_uids: set[int] = set()
    for row in rows["users"]:
        uid = _parse_int(row[u_uid_idx], "users.uid")
        if uid in seen_uids:
            raise ValueError("Duplicate user UID in SQL export")
        seen_uids.add(uid)
        parsed_users.append((uid, row))
    parsed_users.sort(key=lambda item: item[0])

    missing_includes = included_set - {uid for uid, _ in parsed_users if uid > 0}
    if missing_includes:
        raise ValueError("Included UID not found in users")

    projection: list[dict[str, object]] = []
    selected_uids: list[int] = []
    excluded_uids: list[int] = []
    needs_review: list[dict[str, object]] = []
    counts_by_status: dict[str, int] = {status: 0 for status in sorted(VALID_STATUSES)}
    field_counts: dict[str, int] = {
        "shirt_number": 0,
        "position": 0,
        "club_role": 0,
        "license_status": 0,
        "joined_at": 0,
        "birth_date": 0,
        "legacy_picture_fid": 0,
    }

    for uid, row in parsed_users:
        if uid <= 0:
            continue
        if uid in speler_uids or uid in included_set:
            player_name = (row[u_name_idx] or "").strip()
            if not player_name:
                raise ValueError(f"Selected player uid={uid} has an empty name")
            if uid in overrides:
                player_status = overrides[uid]
            elif row[u_status_idx] != "1":
                player_status = "historical"
            elif reserve_by_uid.get(uid) == "1":
                player_status = "reserve"
            else:
                player_status = "active"

            entry: dict[str, object] = {
                "uid": uid,
                "player_name": player_name,
                "player_status": player_status,
            }

            raw_shirt = (shirt_by_uid.get(uid) or "").strip()
            if raw_shirt.isdigit():
                entry["shirt_number"] = int(raw_shirt)
                field_counts["shirt_number"] += 1

            raw_pos = (position_by_uid.get(uid) or "").strip().lower()
            if raw_pos in position_map:
                entry["position"] = position_map[raw_pos]
                field_counts["position"] += 1

            raw_role = (functie_by_uid.get(uid) or "").strip().lower()
            if raw_role in role_map:
                entry["club_role"] = role_map[raw_role]
                field_counts["club_role"] += 1

            raw_license = (license_by_uid.get(uid) or "").strip().lower()
            if raw_license == "speler":
                entry["license_status"] = "player"
                field_counts["license_status"] += 1
            elif license_by_uid:
                entry["license_status"] = "none"

            joined_at = _normalize_date(joined_by_uid.get(uid))
            if joined_at is not None:
                entry["joined_at"] = joined_at
                field_counts["joined_at"] += 1

            birth_date = _normalize_date(birth_by_uid.get(uid))
            if birth_date is not None:
                entry["birth_date"] = birth_date
                field_counts["birth_date"] += 1

            if u_picture_idx is not None:
                raw_pic = (row[u_picture_idx] or "").strip()
                if raw_pic.isdigit() and int(raw_pic) > 0:
                    entry["legacy_picture_fid"] = int(raw_pic)
                    field_counts["legacy_picture_fid"] += 1

            projection.append(entry)
            selected_uids.append(uid)
            counts_by_status[player_status] += 1
        else:
            excluded_uids.append(uid)
            reasons: list[str] = []
            if uid in reserve_by_uid:
                reasons.append("has_reserve_field")
            if uid in boeking_uids:
                reasons.append("referenced_by_boeking")
            if uid in wres_uids:
                reasons.append("referenced_by_wedstrijd_reserve")
            if reasons:
                needs_review.append({"uid": uid, "reasons": reasons})

    unselected_overrides = set(overrides) - set(selected_uids)
    if unselected_overrides:
        raise ValueError("Status override UID is not a selected player")

    report: dict[str, object] = {
        "schema_version": 1,
        "selected_count": len(selected_uids),
        "selected_uids": selected_uids,
        "excluded_count": len(excluded_uids),
        "excluded_uids": excluded_uids,
        "counts_by_status": counts_by_status,
        "field_counts": field_counts,
        "needs_review": needs_review,
    }
    return projection, report


def _validate_distinct_paths(
    sql_path: Path,
    output_path: Path,
    report_path: Path | None,
    overrides_path: Path | None,
) -> None:
    inputs = {sql_path.resolve()}
    if overrides_path is not None:
        inputs.add(overrides_path.resolve())
    out_resolved = output_path.resolve()
    if out_resolved in inputs:
        raise ValueError("Output path must not overwrite an input file")
    if report_path is not None:
        rep_resolved = report_path.resolve()
        if rep_resolved in inputs or rep_resolved == out_resolved:
            raise ValueError("Report path must be distinct from input and output paths")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, required=True, help="Path to Drupal .sql or .sql.gz export")
    parser.add_argument("--output", type=Path, required=True, help="Path to write reviewed projection JSON")
    parser.add_argument("--report", type=Path, help="Optional path to write non-PII extraction summary JSON")
    parser.add_argument(
        "--include-uids",
        default="",
        help="Comma-separated positive UIDs explicitly approved for inclusion without the speler role",
    )
    parser.add_argument(
        "--status-overrides",
        type=Path,
        help="Optional JSON file mapping string UIDs to active|reserve|inactive|historical",
    )
    args = parser.parse_args()

    try:
        _validate_distinct_paths(args.sql, args.output, args.report, args.status_overrides)
        include_uids = [
            _parse_int(item, "--include-uids")
            for item in args.include_uids.split(",")
            if item.strip()
        ]
        overrides: dict[int, str] = {}
        if args.status_overrides:
            raw_overrides = json.loads(args.status_overrides.read_text(encoding="utf-8", errors="strict"))
            if not isinstance(raw_overrides, dict):
                raise ValueError("Status overrides must be a JSON object")
            overrides = {
                _parse_int(str(key), "--status-overrides key"): str(val)
                for key, val in raw_overrides.items()
            }

        dump = read_sql_dump(args.sql)
        projection, report = extract_projection(
            dump,
            include_uids=include_uids,
            status_overrides=overrides,
        )
        report["source_sha256"] = sha256(args.sql)

        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(projection, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        return 0
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except (OSError, UnicodeDecodeError, gzip.BadGzipFile, json.JSONDecodeError):
        print("Error: invalid or unreadable input file", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
