#!/usr/bin/env python3
"""Extract published Drupal matches (wedstrijd) from a private SQL dump.

Filters needed tables at the byte level before strict UTF-8 decoding so binary
cache blobs do not crash extraction. Emits Payload-ready matches JSON and a
non-PII report.
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from extract_drupal_reference_entities import (
    _parse_int,
    _require_col_index,
    _strip_leading_comments,
    read_sql_bytes,
    sql_statements_bytes,
)
from extract_drupal_user_players import INSERT_WITH_COLS_RE, parse_value_tuples
from inventory import CREATE_TABLE_RE, parse_columns, sha256

REFERENCE_SPECS = (
    ("season", "field_data_field_wedstrijd_seizoen", "field_wedstrijd_seizoen_nid", "season", "seasons", "seizoen"),
    ("league", "field_data_field_wedstrijd_liga", "field_wedstrijd_liga_nid", "league", "leagues", "liga"),
    ("homeTeam", "field_data_field_wedstrijd_thuisploeg", "field_wedstrijd_thuisploeg_nid", "team", "teams", "ploeg"),
    ("awayTeam", "field_data_field_wedstrijd_bezoekers", "field_wedstrijd_bezoekers_nid", "team", "teams", "ploeg"),
    ("venue", "field_data_field_wedstrijd_zaal", "field_wedstrijd_zaal_nid", "venue", "venues", "zaal"),
)

NEEDED_TABLES = {
    "node",
    "field_data_field_wedstrijd_datum",
    "field_data_field_wedstrijd_doelpunten_thuis",
    "field_data_field_wedstrijd_doelpunten_bezoe",
    "field_data_field_wedstrijd_uitgesteld",
    "field_data_field_wedstrijd_forfait",
    *(spec[1] for spec in REFERENCE_SPECS),
}
NEEDED_MARKERS = tuple(f"`{table}`".encode("ascii") for table in NEEDED_TABLES)


def _collect_match_tables(
    dump: bytes,
) -> tuple[dict[str, list[str]], dict[str, list[list[str | None]]]]:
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


def _single_field_map(
    columns: dict[str, list[str]],
    rows: dict[str, list[list[str | None]]],
    table: str,
    value_col: str,
    reject_blank: bool = False,
) -> dict[int, str]:
    eid_idx = _require_col_index(columns, table, "entity_id")
    del_idx = _require_col_index(columns, table, "deleted")
    val_idx = _require_col_index(columns, table, value_col)
    result: dict[int, str] = {}
    for row in rows[table]:
        if row[del_idx] != "0" or row[eid_idx] is None or row[val_idx] is None:
            continue
        value = row[val_idx].strip()
        if not value:
            if reject_blank:
                raise ValueError(f"Invalid flag value in {table}")
            continue
        nid = _parse_int(row[eid_idx], f"{table}.entity_id")
        if nid in result and result[nid] != value:
            raise ValueError(f"Conflicting values in {table} for entity {nid}")
        result[nid] = value
    return result


def _flag(raw: str | None, field: str) -> bool:
    if raw is None:
        return False
    if raw not in ("0", "1"):
        raise ValueError(f"Invalid flag value for {field}")
    return raw == "1"


def _parse_match_date(raw: str) -> str:
    value = raw.strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}", value):
        raise ValueError("Invalid Drupal match date")
    parsed = datetime.fromisoformat(value.replace(" ", "T"))
    return parsed.replace(tzinfo=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def extract_matches(
    dump: bytes | str,
    *,
    today: date | None = None,
) -> tuple[list[dict[str, object]], dict[str, object]]:
    reference_date = today if today is not None else datetime.now(timezone.utc).date()
    dump_bytes = dump.encode("utf-8") if isinstance(dump, str) else dump
    columns, rows = _collect_match_tables(dump_bytes)
    for table in NEEDED_TABLES:
        if table not in columns:
            raise ValueError(f"Missing required table {table}")

    nid_idx = _require_col_index(columns, "node", "nid")
    type_idx = _require_col_index(columns, "node", "type")
    title_idx = _require_col_index(columns, "node", "title")
    status_idx = _require_col_index(columns, "node", "status")
    changed_idx = _require_col_index(columns, "node", "changed")

    nodes: dict[int, list[str | None]] = {}
    for row in rows["node"]:
        nid = _parse_int(row[nid_idx], "node.nid")
        if nid <= 0:
            raise ValueError("node.nid must be positive")
        if nid in nodes:
            raise ValueError("Duplicate node.nid")
        nodes[nid] = row

    date_map = _single_field_map(
        columns, rows, "field_data_field_wedstrijd_datum", "field_wedstrijd_datum_value"
    )
    home_score_map = _single_field_map(
        columns,
        rows,
        "field_data_field_wedstrijd_doelpunten_thuis",
        "field_wedstrijd_doelpunten_thuis_value",
    )
    away_score_map = _single_field_map(
        columns,
        rows,
        "field_data_field_wedstrijd_doelpunten_bezoe",
        "field_wedstrijd_doelpunten_bezoe_value",
    )
    postponed_map = _single_field_map(
        columns,
        rows,
        "field_data_field_wedstrijd_uitgesteld",
        "field_wedstrijd_uitgesteld_value",
        reject_blank=True,
    )
    forfeit_map = _single_field_map(
        columns,
        rows,
        "field_data_field_wedstrijd_forfait",
        "field_wedstrijd_forfait_value",
        reject_blank=True,
    )
    ref_maps = {
        field: _single_field_map(columns, rows, table, value_col)
        for field, table, value_col, *_ in REFERENCE_SPECS
    }

    records: list[dict[str, object]] = []
    skipped_unpublished = 0
    skipped_for_review: list[dict[str, object]] = []
    status_counts: dict[str, int] = {}
    reference_counts: dict[str, int] = {spec[0]: 0 for spec in REFERENCE_SPECS}

    for nid in sorted(nodes):
        row = nodes[nid]
        if (row[type_idx] or "") != "wedstrijd":
            continue
        if (row[status_idx] or "") != "1":
            skipped_unpublished += 1
            continue

        title = (row[title_idx] or "").strip()
        if not title:
            raise ValueError("Published match has empty title")

        raw_date = date_map.get(nid)
        if not raw_date:
            raise ValueError("Published match is missing date")
        date_iso = _parse_match_date(raw_date)

        home_score_raw = home_score_map.get(nid)
        away_score_raw = away_score_map.get(nid)
        home_score = (
            _parse_int(home_score_raw, "homeScore")
            if home_score_raw is not None and home_score_raw.strip() != ""
            else None
        )
        away_score = (
            _parse_int(away_score_raw, "awayScore")
            if away_score_raw is not None and away_score_raw.strip() != ""
            else None
        )
        if (home_score is not None and home_score < 0) or (
            away_score is not None and away_score < 0
        ):
            raise ValueError("Match score cannot be negative")

        is_postponed = _flag(postponed_map.get(nid), "postponed")
        is_forfait = _flag(forfeit_map.get(nid), "forfeit")
        if is_forfait:
            skipped_for_review.append({
                "nid": nid,
                "reason": "postponed_and_forfeit" if is_postponed else "forfeit",
            })
            continue
        home_team_raw = (ref_maps["homeTeam"].get(nid) or "").strip()
        away_team_raw = (ref_maps["awayTeam"].get(nid) or "").strip()
        is_same_team_training = bool(home_team_raw and away_team_raw and home_team_raw == away_team_raw)
        if is_postponed:
            status = "postponed"
        elif home_score is not None and away_score is not None:
            status = "played"
        elif (
            home_score is None
            and away_score is None
            and not is_same_team_training
            and not any(word in title.lower() for word in ("training", "tornooi", "tournament"))
            and datetime.fromisoformat(date_iso.replace("Z", "+00:00")).date() < reference_date
        ):
            status = "cancelled"
        else:
            status = "scheduled"
        status_counts[status] = status_counts.get(status, 0) + 1

        data: dict[str, object] = {
            "title": title,
            "date": date_iso,
            "status": status,
        }
        if home_score is not None:
            data["homeScore"] = home_score
        if away_score is not None:
            data["awayScore"] = away_score

        references: list[dict[str, str]] = []
        for field, _, _, source_type, target_collection, expected_bundle in REFERENCE_SPECS:
            raw_target = ref_maps[field].get(nid)
            if raw_target is None or raw_target.strip() == "":
                continue
            target_nid = _parse_int(raw_target, f"match.{field}")
            if target_nid <= 0:
                raise ValueError(f"Invalid target ID for match.{field}")
            target_node = nodes.get(target_nid)
            if target_node is not None and (target_node[type_idx] or "") != expected_bundle:
                raise ValueError(f"Wrong target bundle for match.{field}")
            references.append(
                {
                    "field": field,
                    "source_type": source_type,
                    "source_id": str(target_nid),
                    "target_collection": target_collection,
                }
            )
            reference_counts[field] += 1

        record: dict[str, object] = {
            "source_type": "match",
            "source_id": str(nid),
            "data": data,
            "references": references,
        }
        changed_raw = row[changed_idx]
        if changed_raw is not None:
            changed_ts = _parse_int(changed_raw, "node.changed")
            record["updated_at"] = (
                datetime.fromtimestamp(changed_ts, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z")
            )
        records.append(record)

    report: dict[str, object] = {
        "match_count": len(records),
        "nids": [int(str(r["source_id"])) for r in records],
        "skipped_unpublished_count": skipped_unpublished,
        "skipped_for_review": skipped_for_review,
        "status_counts": status_counts,
        "reference_counts": reference_counts,
    }
    return records, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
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
    records, report = extract_matches(dump)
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
