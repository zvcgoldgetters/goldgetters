#!/usr/bin/env python3
"""Extract Drupal match events (wedstrijdverloop) from a private SQL dump.

Filters the `wedstrijdverloop` table at the byte level before UTF-8 decoding
and emits Payload-ready `match-events` JSON plus a non-PII summary report.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

from extract_drupal_reference_entities import (
    _parse_int,
    _require_col_index,
    _strip_leading_comments,
    read_sql_bytes,
    sql_statements_bytes,
)
from extract_drupal_user_players import INSERT_WITH_COLS_RE, parse_value_tuples
from inventory import CREATE_TABLE_RE, parse_columns

MAX_MATCH_MINUTE = 120
EVENT_TYPE_MAP = {
    "doelpunt": "goal",
    "": "goal",
    "geel": "yellow-card",
    "rood": "red-card",
}


def _collect_wedstrijdverloop_rows(
    dump: bytes,
) -> tuple[list[str], list[list[str | None]]]:
    columns: list[str] | None = None
    rows: list[list[str | None]] = []
    marker = b"`wedstrijdverloop`"

    for raw_stmt in sql_statements_bytes(dump):
        if marker not in raw_stmt[:300]:
            continue
        statement = _strip_leading_comments(
            raw_stmt.decode("utf-8", errors="replace")
        )
        create_match = CREATE_TABLE_RE.match(statement)
        if create_match and create_match.group("name") == "wedstrijdverloop":
            columns = [
                col["name"]
                for col in parse_columns(create_match.group("body"))
                if col["name"]
            ]
            continue

        insert_match = INSERT_WITH_COLS_RE.match(statement)
        if not insert_match or insert_match.group("name") != "wedstrijdverloop":
            continue

        if columns is None:
            raise ValueError("Missing schema for wedstrijdverloop")

        explicit_cols = insert_match.group("cols")
        col_order = (
            [col.strip().strip("`") for col in explicit_cols.split(",")]
            if explicit_cols
            else columns
        )
        col_index = {col: idx for idx, col in enumerate(col_order)}
        for tuple_row in parse_value_tuples(insert_match.group("values")):
            if len(tuple_row) != len(col_order):
                raise ValueError("Column arity mismatch in wedstrijdverloop")
            rows.append([tuple_row[col_index[col]] for col in columns])

    if columns is None:
        raise ValueError("Missing required table wedstrijdverloop")

    return columns, rows


def extract_match_events(
    dump: bytes,
) -> tuple[list[dict[str, object]], dict[str, object]]:
    columns, rows = _collect_wedstrijdverloop_rows(dump)
    columns_by_table = {"wedstrijdverloop": columns}
    match_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "wedstrijd")
    id_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "id")
    minute_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "minuut")
    speler1_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "speler1")
    speler2_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "speler2")
    type_idx = _require_col_index(columns_by_table, "wedstrijdverloop", "type")

    grouped: dict[int, list[tuple[int, int, int, int, str]]] = defaultdict(list)
    for row in rows:
        match_id = _parse_int(row[match_idx], "wedstrijdverloop.wedstrijd")
        event_id = _parse_int(row[id_idx], "wedstrijdverloop.id")
        minute = _parse_int(row[minute_idx], "wedstrijdverloop.minuut")
        speler1 = _parse_int(row[speler1_idx], "wedstrijdverloop.speler1")
        speler2 = _parse_int(row[speler2_idx], "wedstrijdverloop.speler2")
        raw_type = (row[type_idx] or "").strip().lower()
        grouped[match_id].append(
            (event_id, minute, speler1, speler2, raw_type)
        )

    counts = {
        "matches": 0,
        "events": 0,
        "goals": 0,
        "yellow_cards": 0,
        "red_cards": 0,
        "unknown_minutes": 0,
        "unknown_players": 0,
        "goldgetters_own_goals": 0,
        "opponent_own_goals": 0,
        "dropped_goldgetters_own_goal_assists": 0,
    }

    records: list[dict[str, object]] = []
    for match_id in sorted(grouped):
        events: list[dict[str, object]] = []
        for event_id, raw_minute, speler1, speler2, raw_type in sorted(
            grouped[match_id], key=lambda item: item[0]
        ):
            event_type = EVENT_TYPE_MAP.get(raw_type)
            if event_type is None:
                raise ValueError(
                    f"Unsupported wedstrijdverloop.type {raw_type!r} for match {match_id} event {event_id}"
                )

            if raw_minute == -1:
                minute: int | None = None
                counts["unknown_minutes"] += 1
            elif 0 <= raw_minute <= MAX_MATCH_MINUTE:
                minute = raw_minute
            else:
                raise ValueError(
                    f"Out-of-range minuut {raw_minute} for match {match_id} event {event_id}"
                )

            if event_type == "goal" and speler1 == -2:
                own_goal = "goldgetters"
                counts["goldgetters_own_goals"] += 1
            elif event_type == "goal" and speler1 == -3:
                own_goal = "opponent"
                counts["opponent_own_goals"] += 1
            else:
                own_goal = "none"

            if speler1 > 0:
                player_source_id: str | None = str(speler1)
            else:
                player_source_id = None
                if speler1 == -1:
                    counts["unknown_players"] += 1

            assist_player_source_id: str | None = None
            if event_type == "goal" and speler2 > 0:
                if own_goal == "goldgetters":
                    counts["dropped_goldgetters_own_goal_assists"] += 1
                elif speler2 != speler1:
                    assist_player_source_id = str(speler2)

            event: dict[str, object] = {
                "eventType": event_type,
                "ownGoal": own_goal,
            }
            if minute is not None:
                event["minute"] = minute
            if player_source_id is not None:
                event["player_source_id"] = player_source_id
            if assist_player_source_id is not None:
                event["assist_player_source_id"] = assist_player_source_id

            events.append(event)
            counts["events"] += 1
            if event_type == "goal":
                counts["goals"] += 1
            elif event_type == "yellow-card":
                counts["yellow_cards"] += 1
            else:
                counts["red_cards"] += 1

        counts["matches"] += 1
        records.append(
            {
                "source_type": "match",
                "source_id": str(match_id),
                "data": {"events": events},
            }
        )

    report: dict[str, object] = {
        "schema_version": 1,
        "source_sha256": hashlib.sha256(dump).hexdigest(),
        "counts": counts,
    }
    return records, report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Extract Drupal match events (wedstrijdverloop) to JSON."
    )
    parser.add_argument("--sql", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args(argv)

    dump = read_sql_bytes(args.sql)
    records, report = extract_match_events(dump)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")

    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
