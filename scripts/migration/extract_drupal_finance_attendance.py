#!/usr/bin/env python3
"""Project private Drupal booking and RSVP history into Payload import JSON.

Only reviewed fields are emitted. Booking notes and all RSVP comments, guest
names, invitation tokens, emails, and other personal fields are ignored.
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import os
import re
import stat
import sys
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

from extract_drupal_match_events import extract_match_events
from extract_drupal_user_players import (
    INSERT_WITH_COLS_RE,
    _parse_int,
    _strip_leading_comments,
    parse_value_tuples,
)
from inventory import CREATE_TABLE_RE, parse_columns, sha256
from extract_drupal_reference_entities import sql_statements_bytes

BOOKING_TABLES = {
    "node",
    "field_data_field_boeking_status",
    "field_data_field_boeking_type",
    "field_data_field_boeking_bedrag",
    "field_data_field_boeking_datum",
    "field_data_field_boeking_categorie",
    "field_data_field_boeking_seizoen",
    "field_data_field_boeking_speler",
    "field_data_field_boeking_wedstrijd",
}
RSVP_TABLES = {"node", "rsvp", "rsvp_invite"}
CATEGORIES = {
    "Lidgeld", "Inschrijving", "Licentie", "Website", "Zaalhuur",
    "Sponsoring", "Scheidsrechter", "Kledij", "Divers", "Boete", "Cadeau",
}


def _read_dump(path: Path) -> bytes:
    if path.suffix == ".gz":
        with gzip.open(path, "rb") as handle:
            return handle.read()
    return path.read_bytes()


def _collect(dump: bytes, needed: set[str]):
    columns: dict[str, list[str]] = {}
    rows: dict[str, list[list[str | None]]] = {name: [] for name in needed}
    markers = tuple(f"`{table}`".encode("ascii") for table in needed)
    for raw in sql_statements_bytes(dump):
        if not any(marker in raw[:300] for marker in markers):
            continue
        statement = _strip_leading_comments(raw.decode("utf-8", errors="strict"))
        create = CREATE_TABLE_RE.match(statement)
        if create:
            table = create.group("name")
            if table in needed:
                columns[table] = [c["name"] for c in parse_columns(create.group("body")) if c["name"]]
            continue
        insert = INSERT_WITH_COLS_RE.match(statement)
        if not insert or insert.group("name") not in needed:
            continue
        table = insert.group("name")
        if table not in columns:
            raise ValueError(f"Missing schema before data for {table}")
        table_columns = columns[table]
        explicit = insert.group("cols")
        source_columns = ([c.strip().strip("`") for c in explicit.split(",")] if explicit else table_columns)
        if not source_columns or any(c not in table_columns for c in source_columns):
            raise ValueError(f"Invalid columns in {table}")
        positions = [table_columns.index(column) for column in source_columns]
        for parsed in parse_value_tuples(insert.group("values")):
            if len(parsed) != len(source_columns):
                raise ValueError(f"Invalid row shape in {table}")
            normalized: list[str | None] = [None] * len(table_columns)
            for source, target in enumerate(positions):
                normalized[target] = parsed[source]
            rows[table].append(normalized)
    return columns, rows


def _idx(columns: dict[str, list[str]], table: str, column: str) -> int:
    try:
        return columns[table].index(column)
    except (KeyError, ValueError) as error:
        raise ValueError(f"Missing expected source column {table}.{column}") from error


def _unique_candidate(columns: list[str], choices: tuple[str, ...], table: str) -> str:
    matches = [choice for choice in choices if choice in columns]
    if len(matches) != 1:
        raise ValueError(f"Unsupported or ambiguous source columns in {table}")
    return matches[0]


def _field_map(columns, rows, table, column, *, allow_blank: bool = False) -> dict[int, str]:
    entity = _idx(columns, table, "entity_id")
    deleted = _idx(columns, table, "deleted")
    value = _idx(columns, table, column)
    result: dict[int, str] = {}
    for row in rows[table]:
        if row[deleted] != "0" or row[entity] is None or row[value] is None:
            continue
        nid = _parse_int(row[entity], f"{table}.entity_id")
        current = row[value].strip()
        if not current and allow_blank:
            continue
        if not current:
            raise ValueError(f"Blank value in {table}")
        if nid in result and result[nid] != current:
            raise ValueError(f"Conflicting values in {table}")
        result[nid] = current
    return result


def _reference_map(columns, rows, table, column) -> dict[int, str]:
    return _field_map(columns, rows, table, column)


def _required_map(maps: dict[str, dict[int, str]], name: str, nid: int) -> str:
    if nid not in maps[name]:
        raise ValueError(f"Missing required booking field {name}")
    return maps[name][nid]


def _utc_date(value: str) -> str:
    raw = value.strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            parsed = datetime.fromisoformat(raw).replace(tzinfo=timezone.utc)
        else:
            parsed = datetime.fromisoformat(raw.replace(" ", "T"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            else:
                parsed = parsed.astimezone(timezone.utc)
    except ValueError as error:
        raise ValueError("Invalid booking date") from error
    return parsed.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _bookings(dump: bytes):
    columns, rows = _collect(dump, BOOKING_TABLES)
    for table in BOOKING_TABLES:
        if table not in columns:
            raise ValueError(f"Missing required table {table}")
    node = rows["node"]
    nid_i, type_i, status_i, changed_i = (
        _idx(columns, "node", key) for key in ("nid", "type", "status", "changed")
    )
    maps = {
        "status": _field_map(columns, rows, "field_data_field_boeking_status", "field_boeking_status_value"),
        "type": _field_map(columns, rows, "field_data_field_boeking_type", "field_boeking_type_value"),
        "amount": _field_map(columns, rows, "field_data_field_boeking_bedrag", "field_boeking_bedrag_value"),
        "date": _field_map(
            columns,
            rows,
            "field_data_field_boeking_datum",
            "field_boeking_datum_value",
            allow_blank=True,
        ),
        "category": _field_map(columns, rows, "field_data_field_boeking_categorie", "field_boeking_categorie_value"),
        "season": _reference_map(columns, rows, "field_data_field_boeking_seizoen", "field_boeking_seizoen_nid"),
        "player": _reference_map(columns, rows, "field_data_field_boeking_speler", "field_boeking_speler_uid"),
        "match": _reference_map(columns, rows, "field_data_field_boeking_wedstrijd", "field_boeking_wedstrijd_nid"),
    }
    output = []
    date_status_mismatches = []
    for row in node:
        if row[type_i] != "boeking" or row[status_i] != "1":
            continue
        nid = _parse_int(row[nid_i], "node.nid")
        if nid <= 0:
            raise ValueError("Invalid booking node ID")
        status_value = _required_map(maps, "status", nid)
        if status_value not in {"0", "1"}:
            raise ValueError("Unknown booking payment status")
        kind = _required_map(maps, "type", nid)
        if kind not in {"Inkomst", "Uitgave"}:
            raise ValueError("Unknown booking type")
        category = _required_map(maps, "category", nid)
        if category not in CATEGORIES:
            raise ValueError("Unknown booking category")
        try:
            amount = Decimal(_required_map(maps, "amount", nid))
        except InvalidOperation as error:
            raise ValueError("Invalid booking amount") from error
        if not amount.is_finite() or amount < 0:
            raise ValueError("Invalid booking amount")
        signed = amount if kind == "Inkomst" else -amount
        signed_number = float(signed)
        if not math.isfinite(signed_number):
            raise ValueError("Invalid booking amount")
        source_date = maps["date"].get(nid)
        undated_paid_mismatch = source_date is None and status_value == "1"
        if undated_paid_mismatch:
            date_status_mismatches.append({
                "source_id": str(nid),
                "source_status": "1",
                "target_status": "confirmed",
                "reason": "missing_date_means_unpaid",
            })
        data: dict[str, object] = {
            "date": _utc_date(source_date) if source_date is not None else None,
            "category": category,
            "amount": signed_number,
            "status": "paid" if status_value == "1" and source_date is not None else "confirmed",
        }
        refs = []
        for field in ("season", "player", "match"):
            source_id = maps[field].get(nid)
            if source_id is not None:
                parsed = _parse_int(source_id, f"booking.{field}")
                if parsed <= 0:
                    raise ValueError(f"Invalid booking {field} reference")
                refs.append({"field": field, "source_type": {"season": "season", "player": "drupal-user-player", "match": "match"}[field], "source_id": str(parsed), "target_collection": {"season": "seasons", "player": "players", "match": "matches"}[field]})
        changed = _parse_int(row[changed_i], "node.changed")
        output.append({"source_type": "booking", "source_id": str(nid), "updated_at": datetime.fromtimestamp(changed, tz=timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"), "data": data, "references": refs})
    return output, date_status_mismatches


def _appearances(dump: bytes):
    columns, rows = _collect(dump, RSVP_TABLES)
    if any(table not in columns for table in RSVP_TABLES):
        raise ValueError("Missing RSVP event or invite table")
    event_cols = columns["rsvp"]
    event_key = _unique_candidate(event_cols, ("rid", "rsvp_id", "id"), "rsvp")
    match_key = _unique_candidate(event_cols, ("nid", "entity_id", "event_id"), "rsvp")
    event_key_i = _idx(columns, "rsvp", event_key)
    match_i = _idx(columns, "rsvp", match_key)
    event_matches: dict[str, str | None] = {}
    for event in rows["rsvp"]:
        key, match = event[event_key_i], event[match_i]
        if key is None:
            continue
        event_id = str(_parse_int(key, "rsvp.event_id"))
        match_id = str(_parse_int(match, "rsvp.match_id")) if match is not None else None
        if int(event_id) <= 0 or (match_id is not None and int(match_id) <= 0):
            raise ValueError("Invalid RSVP event or match ID")
        if event_id in event_matches and event_matches[event_id] != match_id:
            raise ValueError("Conflicting RSVP match mapping")
        event_matches[event_id] = match_id
    node_nid = _idx(columns, "node", "nid")
    node_type = _idx(columns, "node", "type")
    node_status = _idx(columns, "node", "status")
    nodes = {
        str(_parse_int(row[node_nid], "node.nid")): (row[node_type], row[node_status])
        for row in rows["node"]
    }
    invite_cols = columns["rsvp_invite"]
    invite_event = _unique_candidate(invite_cols, ("rid", "rsvp_id", "event_id"), "rsvp_invite")
    invite_uid = _unique_candidate(invite_cols, ("uid", "user_id"), "rsvp_invite")
    response_col = _unique_candidate(invite_cols, ("response", "response_value"), "rsvp_invite")
    indices = [_idx(columns, "rsvp_invite", field) for field in (invite_event, invite_uid, response_col)]
    yes: dict[str, set[str]] = {}
    response_counts: dict[str, int] = {}
    appearance_review_items: list[dict[str, str | None]] = []
    appearance_exclusion_counts = {
        "intentional_non_match_event": 0,
        "unresolved_event_reference": 0,
        "unresolved_match_reference": 0,
        "unresolved_user_reference": 0,
    }
    eligible_yes_response_count = 0
    excluded_yes_invite_count = 0

    def review(reason: str, event_id: str | None, user_id: str | None, match_id: str | None) -> None:
        appearance_exclusion_counts[reason] += 1
        appearance_review_items.append({
            "reason": reason,
            "rsvp_event_id": event_id,
            "rsvp_user_id": user_id,
            "match_source_id": match_id,
        })

    for invite in rows["rsvp_invite"]:
        event, uid, response = (invite[index] for index in indices)
        normalized = (response or "").strip().lower()
        if normalized not in {"yes", "no", "maybe", "none"}:
            raise ValueError("Unknown RSVP response")
        response_counts[normalized] = response_counts.get(normalized, 0) + 1
        if normalized != "yes":
            continue
        event_id = str(_parse_int(event, "rsvp_invite.event_id")) if event is not None else None
        user_id = str(_parse_int(uid, "rsvp_invite.uid")) if uid is not None else None
        if event_id is not None and int(event_id) <= 0:
            raise ValueError("Invalid RSVP event reference")
        if user_id is not None and int(user_id) <= 0:
            user_id = None
        match_id = event_matches.get(event_id) if event_id is not None else None
        event_reason = None
        if event_id is None or event_id not in event_matches:
            event_reason = "unresolved_event_reference"
        elif match_id is None:
            event_reason = "unresolved_match_reference"
        else:
            node = nodes.get(match_id)
            if node is None or node[0] == "wedstrijd" and node[1] != "1":
                event_reason = "unresolved_match_reference"
            elif node[0] != "wedstrijd":
                event_reason = "intentional_non_match_event"
        if event_reason:
            review(event_reason, event_id, user_id, match_id)
        if user_id is None:
            review("unresolved_user_reference", event_id, None, match_id)
        if event_reason or user_id is None:
            excluded_yes_invite_count += 1
            continue
        eligible_yes_response_count += 1
        yes.setdefault(match_id, set()).add(user_id)

    try:
        event_records, _ = extract_match_events(dump)
    except ValueError as error:
        if str(error) != "Missing required table wedstrijdverloop":
            raise
        event_records = []

    event_inferred_appearance_count = 0
    for match_record in event_records:
        match_id = str(match_record["source_id"])
        node = nodes.get(match_id)
        if node is None or node[0] != "wedstrijd" or node[1] != "1":
            continue
        for event in match_record["data"]["events"]:
            for key in ("player_source_id", "assist_player_source_id"):
                player_id = event.get(key)
                if player_id is not None:
                    match_players = yes.setdefault(match_id, set())
                    if player_id not in match_players:
                        match_players.add(player_id)
                        event_inferred_appearance_count += 1

    records = []
    for match_id, player_ids in sorted(yes.items(), key=lambda item: int(item[0])):
        refs = [{"field": "appearances", "source_type": "drupal-user-player", "source_id": uid, "target_collection": "players"} for uid in sorted(player_ids, key=int)]
        records.append({"source_type": "match", "source_id": match_id, "data": {}, "references": refs})
    reconciliation = {
        "yes_response_count": response_counts.get("yes", 0),
        "eligible_yes_response_count": eligible_yes_response_count,
        "excluded_yes_invite_count": excluded_yes_invite_count,
        "event_inferred_appearance_count": event_inferred_appearance_count,
        "distinct_match_player_links": sum(len(player_ids) for player_ids in yes.values()),
        "linked_match_count": len(records),
        "excluded_yes_counts": appearance_exclusion_counts,
        # These source identifiers are for private reconciliation only.
        "private_review_items": appearance_review_items,
    }
    return records, response_counts, reconciliation


def extract(dump: bytes):
    bookings, booking_date_status_mismatches = _bookings(dump)
    appearances, responses, appearance_reconciliation = _appearances(dump)
    report = {
        "booking_count": len(bookings),
        "booking_status_map": {
            "1": "paid unless the date is missing; undated bookings are confirmed unpaid per the product rule",
            "0": "confirmed unpaid",
        },
        "booking_reconciliation": {
            "missing_date_count": sum(1 for row in bookings if row["data"]["date"] is None),
            "undated_source_paid_status_mismatch_count": len(booking_date_status_mismatches),
            # Source IDs are retained only in this private report for reconciliation.
            "private_review_items": booking_date_status_mismatches,
        },
        "expense_count": sum(1 for row in bookings if row["data"]["amount"] < 0),
        "income_count": sum(1 for row in bookings if row["data"]["amount"] > 0),
        "rsvp_response_counts": dict(sorted(responses.items())),
        "appearance_match_count": len(appearances),
        "appearance_proxy": "RSVP yes plus players with match events (goals, assists, cards)",
        "appearance_reconciliation": appearance_reconciliation,
    }
    return bookings, appearances, report


def _write_private(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if stat.S_IMODE(path.parent.stat().st_mode) & 0o077:
        raise PermissionError("Output directory must not be accessible to group or other users")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(content)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", required=True, type=Path)
    parser.add_argument("--booking-output", required=True, type=Path)
    parser.add_argument("--appearance-output", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()
    paths = (args.booking_output, args.appearance_output, args.report)
    if len({path.resolve() for path in paths}) != len(paths):
        raise ValueError("Output paths must be distinct")
    dump = _read_dump(args.sql)
    bookings, appearances, report = extract(dump)
    outputs = ((args.booking_output, bookings), (args.appearance_output, appearances))
    for path, value in outputs:
        _write_private(path, json.dumps(value, ensure_ascii=False, indent=2) + "\n")
    report["source_sha256"] = sha256(args.sql)
    report["source_bytes"] = args.sql.stat().st_size
    _write_private(args.report, json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    try:
        main()
    except (OSError, EOFError, gzip.BadGzipFile, UnicodeDecodeError, json.JSONDecodeError, ValueError) as error:
        message = str(error)
        print(f"Error: {message if message.startswith(('Missing ', 'Unknown ', 'Unsupported ', 'Conflicting ', 'Invalid ', 'Blank ', 'Refusing ')) else 'Failed to extract private Drupal data'}", file=sys.stderr)
        raise SystemExit(1)
