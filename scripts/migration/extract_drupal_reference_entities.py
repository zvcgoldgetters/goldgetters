#!/usr/bin/env python3
"""Extract leagues, venues, seasons, and teams from a private Drupal SQL dump.

Filters SQL statements at the byte level before strict UTF-8 decoding so binary
cache blobs (such as cache_page) are skipped safely while needed tables still
fail closed on encoding or schema errors. Never reads or emits contact emails,
phone numbers, user accounts, or credentials.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

from extract_drupal_user_players import (
    INSERT_WITH_COLS_RE,
    _parse_int,
    _require_col_index,
    _strip_leading_comments,
    parse_value_tuples,
)
from inventory import CREATE_TABLE_RE, parse_columns, sha256

NEEDED_TABLES = {
    "node",
    "field_data_field_liga_type",
    "field_data_field_liga_website",
    "field_data_field_zaal_adres",
    "field_data_field_zaal_id",
    "field_data_field_seizoen_periode",
    "field_data_field_seizoen_reeks",
    "field_data_field_seizoen_ploegen",
    "field_data_field_seizoen_klassement_url",
    "field_data_field_ploeg_website",
    "field_data_field_ploeg_logo",
    "field_data_field_ploeg_image",
    "field_data_field_zaal_image",
}
NEEDED_MARKERS = tuple(f"`{name}`".encode("ascii") for name in NEEDED_TABLES)
TARGET_BUNDLES = {
    "liga": ("leagues", "league"),
    "zaal": ("venues", "venue"),
    "seizoen": ("seasons", "season"),
    "ploeg": ("teams", "team"),
}


def read_sql_bytes(path: Path) -> bytes:
    """Read a plain or gzipped SQL dump as raw bytes."""
    if path.suffix == ".gz":
        with gzip.open(path, "rb") as handle:
            return handle.read()
    return path.read_bytes()


def sql_statements_bytes(dump: bytes) -> Iterable[bytes]:
    """Yield SQL statements at the byte level while preserving quoted semicolons."""
    start = 0
    quoted = False
    escaped = False
    for index, byte in enumerate(dump):
        if quoted:
            if escaped:
                escaped = False
            elif byte == 92:  # '\\'
                escaped = True
            elif byte == 39:  # '\''
                quoted = False
        elif byte == 39:
            quoted = True
        elif byte == 59:  # ';'
            yield dump[start:index].strip()
            start = index + 1
    remainder = dump[start:].strip()
    if remainder:
        yield remainder


def collect_reference_tables(
    dump: bytes,
) -> tuple[dict[str, list[str]], dict[str, list[list[str | None]]]]:
    """Decode and validate only the needed Drupal reference tables."""
    columns: dict[str, list[str]] = {}
    rows: dict[str, list[list[str | None]]] = {name: [] for name in NEEDED_TABLES}
    for raw_statement in sql_statements_bytes(dump):
        head = raw_statement[:300]
        if not any(marker in head for marker in NEEDED_MARKERS):
            continue
        statement = _strip_leading_comments(raw_statement.decode("utf-8", errors="strict"))
        if not statement:
            continue
        create_match = CREATE_TABLE_RE.match(statement)
        if create_match:
            name = create_match.group("name")
            if name in NEEDED_TABLES:
                columns[name] = [
                    col["name"] for col in parse_columns(create_match.group("body")) if col["name"]
                ]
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


def _single_field_map(
    columns: dict[str, list[str]],
    rows: dict[str, list[list[str | None]]],
    table: str,
    value_col: str,
) -> dict[int, str]:
    if table not in columns:
        return {}
    eid_idx = _require_col_index(columns, table, "entity_id")
    del_idx = _require_col_index(columns, table, "deleted")
    val_idx = _require_col_index(columns, table, value_col)
    result: dict[int, str] = {}
    for row in rows[table]:
        if row[del_idx] == "0" and row[eid_idx] is not None and row[val_idx] is not None:
            val = row[val_idx].strip()
            if val:
                result[_parse_int(row[eid_idx], f"{table}.entity_id")] = val
    return result


def _period_map(
    columns: dict[str, list[str]],
    rows: dict[str, list[list[str | None]]],
) -> dict[int, str]:
    table = "field_data_field_seizoen_periode"
    if table not in columns:
        return {}
    eid_idx = _require_col_index(columns, table, "entity_id")
    del_idx = _require_col_index(columns, table, "deleted")
    v1_idx = _require_col_index(columns, table, "field_seizoen_periode_value")
    v2_idx = _require_col_index(columns, table, "field_seizoen_periode_value2")
    result: dict[int, str] = {}
    for row in rows[table]:
        if row[del_idx] == "0" and row[eid_idx] is not None and row[v1_idx]:
            start = row[v1_idx].strip()[:10]
            end = row[v2_idx].strip()[:10] if row[v2_idx] else ""
            result[_parse_int(row[eid_idx], f"{table}.entity_id")] = f"{start} / {end}" if end else start
    return result


def extract_reference_entities(
    dump: bytes,
) -> tuple[dict[str, list[dict[str, object]]], dict[str, object]]:
    """Build Payload-ready reference records and a non-PII summary report."""
    columns, rows = collect_reference_tables(dump)
    if "node" not in columns or not rows["node"]:
        raise ValueError("Drupal export is missing node schema or rows")

    nid_idx = _require_col_index(columns, "node", "nid")
    type_idx = _require_col_index(columns, "node", "type")
    title_idx = _require_col_index(columns, "node", "title")
    status_idx = _require_col_index(columns, "node", "status")
    changed_idx = _require_col_index(columns, "node", "changed")

    liga_type = _single_field_map(columns, rows, "field_data_field_liga_type", "field_liga_type_value")
    liga_url = _single_field_map(columns, rows, "field_data_field_liga_website", "field_liga_website_url")
    zaal_addr = _single_field_map(columns, rows, "field_data_field_zaal_adres", "field_zaal_adres_value")
    zaal_id = _single_field_map(columns, rows, "field_data_field_zaal_id", "field_zaal_id_value")
    seizoen_period = _period_map(columns, rows)
    seizoen_series = _single_field_map(columns, rows, "field_data_field_seizoen_reeks", "field_seizoen_reeks_value")
    seizoen_rank = _single_field_map(
        columns, rows, "field_data_field_seizoen_klassement_url", "field_seizoen_klassement_url_value"
    )
    ploeg_url = _single_field_map(columns, rows, "field_data_field_ploeg_website", "field_ploeg_website_url")
    ploeg_logo = _single_field_map(columns, rows, "field_data_field_ploeg_logo", "field_ploeg_logo_fid")
    ploeg_image = _single_field_map(columns, rows, "field_data_field_ploeg_image", "field_ploeg_image_fid")
    zaal_image = _single_field_map(columns, rows, "field_data_field_zaal_image", "field_zaal_image_fid")

    collections: dict[str, list[dict[str, object]]] = {
        "leagues": [],
        "venues": [],
        "seasons": [],
        "teams": [],
    }
    nids_by_collection: dict[str, list[int]] = {key: [] for key in collections}
    skipped_unpublished = 0
    seen_nids: set[int] = set()

    parsed_nodes: list[tuple[int, list[str | None]]] = []
    for row in rows["node"]:
        nid = _parse_int(row[nid_idx], "node.nid")
        if nid in seen_nids:
            raise ValueError("Duplicate node NID in SQL export")
        seen_nids.add(nid)
        parsed_nodes.append((nid, row))
    parsed_nodes.sort(key=lambda item: item[0])

    # The current Drupal field table contains node references ordered by delta.
    table = "field_data_field_seizoen_ploegen"
    if table not in columns:
        raise ValueError("Missing season team field schema")
    indexes = {key: _require_col_index(columns, table, key) for key in (
        "entity_type", "bundle", "deleted", "entity_id", "revision_id", "language", "delta", "field_seizoen_ploegen_nid"
    )}
    vid_idx = _require_col_index(columns, "node", "vid")
    nodes = {nid: row for nid, row in parsed_nodes}
    season_teams: dict[int, list[tuple[int, int]]] = {}
    for field_row in rows[table]:
        if field_row[indexes["deleted"]] == "1":
            continue
        if (field_row[indexes["deleted"]] != "0" or field_row[indexes["entity_type"]] != "node"
                or field_row[indexes["bundle"]] != "seizoen" or field_row[indexes["language"]] != "und"):
            raise ValueError("Unsupported season team field row")
        season_id = _parse_int(field_row[indexes["entity_id"]], "season team entity_id")
        target_id = _parse_int(field_row[indexes["field_seizoen_ploegen_nid"]], "season team target")
        delta = _parse_int(field_row[indexes["delta"]], "season team delta")
        parent = nodes.get(season_id)
        target = nodes.get(target_id)
        if (season_id <= 0 or target_id <= 0 or delta < 0 or parent is None
                or parent[type_idx] != "seizoen" or parent[vid_idx] != field_row[indexes["revision_id"]]
                or (target is not None and target[type_idx] != "ploeg")):
            raise ValueError("Invalid season team reference")
        values = season_teams.setdefault(season_id, [])
        if any(old_delta == delta or old_id == target_id for old_delta, old_id in values):
            raise ValueError("Duplicate season team reference")
        values.append((delta, target_id))

    for nid, row in parsed_nodes:
        bundle = row[type_idx] or ""
        if bundle not in TARGET_BUNDLES:
            continue
        if row[status_idx] != "1":
            skipped_unpublished += 1
            continue
        if nid <= 0:
            raise ValueError("Node NID must be a positive integer")
        name = (row[title_idx] or "").strip()
        if not name:
            raise ValueError(f"Published node nid={nid} has an empty title")

        collection_name, source_type = TARGET_BUNDLES[bundle]
        data: dict[str, object] = {"name": name}
        if bundle == "liga":
            if nid in liga_type:
                data["type"] = liga_type[nid]
            if nid in liga_url:
                data["website"] = liga_url[nid]
        elif bundle == "zaal":
            if nid in zaal_addr:
                data["address"] = zaal_addr[nid]
            if nid in zaal_id:
                data["legacyVenueId"] = _parse_int(zaal_id[nid], "field_zaal_id_value")
        elif bundle == "seizoen":
            if nid in seizoen_period:
                data["period"] = seizoen_period[nid]
            if nid in seizoen_series:
                data["series"] = seizoen_series[nid]
            if nid in seizoen_rank:
                data["rankingUrl"] = seizoen_rank[nid]
        elif bundle == "ploeg":
            if nid in ploeg_url:
                data["website"] = ploeg_url[nid]

        record: dict[str, object] = {
            "source_type": source_type,
            "source_id": str(nid),
            "data": data,
        }
        media_refs: list[dict[str, str]] = []
        if bundle == "zaal":
            zaal_image_fid = zaal_image.get(nid)
            if zaal_image_fid is not None:
                media_refs.append(
                    {
                        "field": "image",
                        "source_type": "file",
                        "source_id": str(_parse_int(zaal_image_fid, "image field fid")),
                        "target_collection": "media",
                    }
                )
        elif bundle == "ploeg":
            ploeg_logo_fid = ploeg_logo.get(nid)
            if ploeg_logo_fid is not None:
                media_refs.append(
                    {
                        "field": "logo",
                        "source_type": "file",
                        "source_id": str(_parse_int(ploeg_logo_fid, "image field fid")),
                        "target_collection": "media",
                    }
                )
            ploeg_image_fid = ploeg_image.get(nid)
            if ploeg_image_fid is not None:
                media_refs.append(
                    {
                        "field": "image",
                        "source_type": "file",
                        "source_id": str(_parse_int(ploeg_image_fid, "image field fid")),
                        "target_collection": "media",
                    }
                )
        if media_refs:
            record["references"] = media_refs
        if bundle == "seizoen":
            record["reconcile_teams"] = True
            record["references"] = [
                {"field": "teams", "source_type": "team", "source_id": str(team_id), "target_collection": "teams"}
                for _, team_id in sorted(season_teams.get(nid, []))
            ]
        changed_raw = row[changed_idx]
        if changed_raw is not None:
            changed_ts = _parse_int(changed_raw, "node.changed")
            if changed_ts > 0:
                record["updated_at"] = datetime.fromtimestamp(changed_ts, tz=timezone.utc).isoformat()

        collections[collection_name].append(record)
        nids_by_collection[collection_name].append(nid)

    report: dict[str, object] = {
        "schema_version": 1,
        "counts": {key: len(val) for key, val in collections.items()},
        "nids_by_collection": nids_by_collection,
        "skipped_unpublished_count": skipped_unpublished,
        "season_team_references": sum(len(record.get("references", [])) for record in collections["seasons"]),
    }
    return collections, report


def _validate_output_paths(sql_path: Path, outputs: list[Path]) -> None:
    sql_resolved = sql_path.resolve()
    resolved_outputs = [p.resolve() for p in outputs]
    if sql_resolved in resolved_outputs:
        raise ValueError("Output path must not overwrite the SQL input")
    if len(set(resolved_outputs)) != len(resolved_outputs):
        raise ValueError("Output and report paths must be distinct")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, required=True, help="Path to Drupal .sql or .sql.gz export")
    parser.add_argument("--output-dir", type=Path, required=True, help="Directory for leagues/venues/seasons/teams JSON")
    parser.add_argument("--report", type=Path, help="Optional path to write non-PII extraction summary JSON")
    args = parser.parse_args()

    try:
        output_files = {
            name: args.output_dir / f"{name}.json"
            for name in ("leagues", "venues", "seasons", "teams")
        }
        all_targets = list(output_files.values()) + ([args.report] if args.report else [])
        _validate_output_paths(args.sql, all_targets)

        dump = read_sql_bytes(args.sql)
        collections, report = extract_reference_entities(dump)
        report["source_sha256"] = sha256(args.sql)

        args.output_dir.mkdir(parents=True, exist_ok=True)
        for name, target_path in output_files.items():
            target_path.write_text(
                json.dumps(collections[name], indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        return 0
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except (OSError, UnicodeDecodeError, gzip.BadGzipFile, EOFError):
        print("Error: invalid or unreadable input file", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
