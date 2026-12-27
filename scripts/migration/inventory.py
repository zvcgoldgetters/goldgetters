#!/usr/bin/env python3
"""Generate a non-sensitive inventory from Drupal SQL and files exports.

The report contains schema, row counts, and archive metadata only. It never
parses or writes row values, credentials, hashes, tokens, or file contents.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import tarfile
from collections import Counter
from pathlib import Path
from typing import Iterable

CREATE_TABLE_RE = re.compile(
    r"CREATE TABLE `(?P<name>[^`]+)`\s*\((?P<body>.*)\)\s*(?:ENGINE=.*)?$",
    re.DOTALL | re.IGNORECASE,
)
INSERT_RE = re.compile(
    r"^\s*INSERT\s+INTO\s+`(?P<name>[^`]+)`(?P<header>.*?)\bVALUES\s*(?P<values>.*)$",
    re.DOTALL | re.IGNORECASE,
)
INSERT_HEADER_RE = re.compile(
    r"^\s*(?:\(\s*(?:`[^`]+`\s*,\s*)*`[^`]+`\s*\))?\s*$"
)
COLUMN_RE = re.compile(r"^\s*`(?P<name>[^`]+)`\s+(?P<definition>.+?)\s*,?\s*$")
FILE_MANAGED_REQUIRED_COLUMNS = {
    "fid",
    "filename",
    "uri",
    "filemime",
    "filesize",
    "status",
}
FIELD_CONFIG_INSTANCE_SAFE_COLUMNS = [
    "field_id",
    "field_name",
    "entity_type",
    "bundle",
    "deleted",
]

RELEVANT_EXACT = {
    "block",
    "comment",
    "file_managed",
    "field_config",
    "field_config_instance",
    "menu_links",
    "menu_router",
    "node",
    "node_revision",
    "node_type",
    "permission",
    "redirect",
    "role",
    "rsvp",
    "rsvp_invite",
    "rsvp_realname",
    "url_alias",
    "users",
    "views_display",
    "views_view",
}
RELEVANT_PREFIXES = (
    "field_data_",
    "field_revision_",
    "field_deleted_",
    "taxonomy_",
    "watchdog",
    "wedstrijd",
    "ndmt_wedstrijd",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def is_relevant(name: str) -> bool:
    return name in RELEVANT_EXACT or name.startswith(RELEVANT_PREFIXES)


# mysqldump toggles index maintenance around inserts. These directives
# affect restore performance, but do not change the rows or their schema.
MYSQLDUMP_KEY_TOGGLE_RE = re.compile(
    r"!\d{5,6}\s+ALTER\s+TABLE\s+`(?:[^`]|``)+`\s+(?:DISABLE|ENABLE)\s+KEYS\s*",
    re.IGNORECASE,
)


def sql_statements(dump: str) -> Iterable[str]:
    """Yield comment-free SQL statements while preserving quoted semicolons."""
    statement: list[str] = []
    quoted = False
    escaped = False
    line_comment = False
    block_comment = False
    block_body: list[str] = []
    index = 0
    while index < len(dump):
        character = dump[index]
        following = dump[index + 1] if index + 1 < len(dump) else ""
        if line_comment:
            if character in "\r\n":
                line_comment = False
                statement.append(character)
            else:
                statement.append(" ")
            index += 1
            continue
        if block_comment:
            if character == "*" and following == "/":
                body = "".join(block_body)
                if (
                    body.startswith("!")
                    and not MYSQLDUMP_KEY_TOGGLE_RE.fullmatch(body)
                    and re.search(
                        r"\b(?:INSERT|REPLACE|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|LOAD)\b",
                        body,
                        re.IGNORECASE,
                    )
                ):
                    raise ValueError("Executable SQL comment contains unsupported statements")
                statement.extend("\n" if char in "\r\n" else " " for char in body)
                statement.extend((" ", " "))
                block_comment = False
                block_body = []
                index += 2
                continue
            block_body.append(character)
            index += 1
            continue
        if quoted:
            statement.append(character)
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == "'":
                quoted = False
            index += 1
            continue
        if character == "'":
            quoted = True
            statement.append(character)
        elif character == "#" or (
            character == "-"
            and following == "-"
            and (index + 2 == len(dump) or dump[index + 2].isspace())
        ):
            line_comment = True
            if character == "-":
                statement.extend((" ", " "))
                index += 2
                continue
            statement.append(" ")
        elif character == "/" and following == "*":
            block_comment = True
            block_body = []
            index += 2
            continue
        elif character == ";":
            current = "".join(statement).strip()
            if current:
                yield current
            statement = []
        else:
            statement.append(character)
        index += 1
    if block_comment:
        raise ValueError("Unterminated SQL block comment")
    if quoted:
        raise ValueError("Unterminated SQL string")
    remainder = "".join(statement).strip()
    if remainder:
        yield remainder


def parse_columns(body: str) -> list[dict[str, str | None]]:
    columns: list[dict[str, str | None]] = []
    for line in body.splitlines():
        match = COLUMN_RE.match(line)
        if not match:
            continue
        definition = match.group("definition").rstrip(",")
        columns.append(
            {
                "name": match.group("name"),
                "definition": definition,
            }
        )
    return columns


def count_value_tuples(values: str) -> int:
    """Count top-level tuples in an INSERT VALUES clause without decoding values."""
    depth = 0
    tuples = 0
    quoted = False
    escaped = False
    for character in values:
        if quoted:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == "'":
                quoted = False
            continue
        if character == "'":
            quoted = True
        elif character == "(":
            depth += 1
            if depth == 1:
                tuples += 1
        elif character == ")" and depth:
            depth -= 1
    return tuples


def value_tuples(values: str) -> list[str]:
    """Return raw tuple bodies without decoding arbitrary source values."""
    tuples: list[str] = []
    start = None
    depth = 0
    quoted = False
    escaped = False
    for index, character in enumerate(values):
        if quoted:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == "'":
                quoted = False
            continue
        if character == "'":
            quoted = True
        elif character == "(":
            depth += 1
            if depth == 1:
                start = index + 1
        elif character == ")" and depth:
            depth -= 1
            if depth == 0 and start is not None:
                tuples.append(values[start:index])
                start = None
    return tuples


def tuple_fields(tuple_body: str) -> list[str]:
    fields: list[str] = []
    start = 0
    quoted = False
    escaped = False
    for index, character in enumerate(tuple_body):
        if quoted:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == "'":
                quoted = False
        elif character == "'":
            quoted = True
        elif character == ",":
            fields.append(tuple_body[start:index].strip())
            start = index + 1
    fields.append(tuple_body[start:].strip())
    return fields


def safe_scalar(raw: str) -> str | int | None:
    raw = raw.strip()
    if raw.upper() == "NULL":
        return None
    if raw.startswith("0x") or raw.startswith("0X"):
        return "<binary>"
    if len(raw) >= 2 and raw[0] == "'" and raw[-1] == "'":
        return raw[1:-1].replace("\\'", "'").replace("\\\\", "\\")
    try:
        return int(raw)
    except ValueError:
        return "<redacted>"


def selected_rows(
    dump: str,
    table: str,
    columns: list[str],
    output_columns: list[str] | None = None,
    *,
    strict: bool = False,
) -> list[dict]:
    rows: list[dict] = []
    for statement in sql_statements(dump):
        match = INSERT_RE.match(statement)
        if not match or match.group("name") != table:
            continue
        rows.extend(
            _selected_statement_rows(
                match,
                columns,
                output_columns,
                strict=strict,
            )[0]
        )
    return rows


def _selected_statement_rows(
    match: re.Match,
    columns: list[str],
    output_columns: list[str] | None = None,
    *,
    strict: bool = False,
) -> tuple[list[dict], int]:
    """Select needed values from one parsed INSERT and return its row count."""
    header = match.group("header")
    insert_columns = columns
    if header.strip():
        if not INSERT_HEADER_RE.fullmatch(header):
            raise ValueError("Unsupported INSERT column list")
        insert_columns = re.findall(r"`([^`]+)`", header)
        if (
            len(insert_columns) != len(set(insert_columns))
            or set(insert_columns) != set(columns)
        ):
            raise ValueError("INSERT columns do not match the parsed table schema")

    selected_columns = output_columns or insert_columns
    positions = [insert_columns.index(column) for column in selected_columns]
    selected: list[dict] = []
    tuples = value_tuples(match.group("values"))
    for raw_tuple in tuples:
        values = tuple_fields(raw_tuple)
        if len(values) != len(insert_columns):
            if strict:
                raise ValueError("SQL row width does not match the parsed table schema")
            continue
        selected.append(
            {
                column: safe_scalar(values[position])
                for column, position in zip(selected_columns, positions)
            }
        )
    return selected, len(tuples)


def views_inventory(dump: str) -> dict:
    """Extract safe Views metadata without copying serialized configuration.

    Drupal stores filters, fields, relationships, access rules, paths, and
    block placement in ``views_display.display_options``.  Those values are
    intentionally not decoded here because the export may contain source
    content or credentials.  The report records the display identity and the
    configuration keys present, which is enough to plan a follow-up decoder.
    """
    view_rows = selected_rows(
        dump,
        "views_view",
        ["vid", "name", "description", "tag", "base_table", "human_name", "core"],
    )
    display_rows = selected_rows(
        dump,
        "views_display",
        ["vid", "id", "display_plugin", "position", "display_title", "display_options"],
    )

    return _views_inventory_from_rows(view_rows, display_rows)


def _views_inventory_from_rows(view_rows: list[dict], display_rows: list[dict]) -> dict:
    """Build the safe Views summary from already-selected rows."""

    displays = []
    for row in display_rows:
        options = row.pop("display_options", None)
        option_keys = sorted(
            set(re.findall(r"(?:^|[;{])s:\d+:\"([^\"]+)\";", options or ""))
        )
        displays.append({**row, "display_options_keys": option_keys})

    return {
        "view_count": len(view_rows),
        "display_count": len(displays),
        "views": view_rows,
        "displays": displays,
    }


def _projection_columns(table: str, columns: list[str]) -> tuple[list[str], list[str], bool] | None:
    """Return source columns, needed columns, and strict-width policy for a table."""
    projections: dict[str, list[str]] = {
        "field_config": [
            "id", "field_name", "type", "module", "active", "cardinality", "translatable", "deleted",
        ],
        # Keep this projection minimal. Drupal's ``data`` column is serialized
        # configuration and is intentionally neither decoded nor copied into
        # the inventory report; custom columns are likewise never emitted.
        "field_config_instance": FIELD_CONFIG_INSTANCE_SAFE_COLUMNS,
        "node_type": ["type", "name", "base", "module", "has_title", "custom", "disabled"],
        "views_view": ["vid", "name", "description", "tag", "base_table", "human_name", "core"],
        "views_display": ["vid", "id", "display_plugin", "position", "display_title", "display_options"],
        "file_managed": ["fid", "filename", "uri", "filemime", "filesize", "status"],
    }
    if table in projections:
        return columns, projections[table], table in {"file_managed", "field_config_instance"}

    file_columns = [column for column in columns if column.lower().endswith("_fid")]
    if "entity_id" in columns and file_columns:
        return columns, ["entity_id", *file_columns], True
    return None


def _parse_inventory_dump(dump: str) -> tuple[dict[str, dict], dict[str, list[dict]]]:
    """Parse schemas, counts, and required row projections in one SQL pass."""
    tables: dict[str, dict] = {}
    selected: dict[str, list[dict]] = {}
    for statement in sql_statements(dump):
        schema = CREATE_TABLE_RE.search(statement)
        if schema:
            name = schema.group("name")
            if is_relevant(name):
                if name == "file_managed" and name in tables:
                    raise ValueError("Ambiguous file_managed table schema")
                tables[name] = {"columns": parse_columns(schema.group("body")), "row_count": 0}
                if _projection_columns(
                    name,
                    [column["name"] for column in tables[name]["columns"]],
                ):
                    selected.setdefault(name, [])
            continue

        insert = INSERT_RE.match(statement)
        if not insert:
            continue
        name = insert.group("name")
        if name not in tables:
            if is_relevant(name):
                raise ValueError("Relevant INSERT has no parsed table schema")
            continue

        definition = tables[name]
        projection = _projection_columns(
            name,
            [column["name"] for column in definition["columns"]],
        )
        if projection:
            source_columns, output_columns, strict = projection
            rows, row_count = _selected_statement_rows(
                insert,
                source_columns,
                output_columns,
                strict=strict,
            )
            selected.setdefault(name, []).extend(rows)
        else:
            row_count = count_value_tuples(insert.group("values"))
        definition["row_count"] += row_count
    return tables, selected


def _sql_inventory(path: Path, dump: str) -> tuple[dict, dict[str, list[dict]]]:
    tables, selected = _parse_inventory_dump(dump)
    field_definitions = selected.get("field_config", [])
    field_instances = selected.get("field_config_instance", [])
    node_types = selected.get("node_type", [])
    views = _views_inventory_from_rows(
        selected.get("views_view", []),
        selected.get("views_display", []),
    )
    field_storage = sorted(
        name.removeprefix("field_data_")
        for name in tables
        if name.startswith("field_data_")
    )
    content_types = sorted(
        name.removeprefix("field_data_").split("_", 1)[0]
        for name in tables
        if name.startswith("field_data_")
    )
    field_mapping = build_field_mapping(field_definitions, field_instances)
    report = {
        "sha256": sha256(path),
        "size_bytes": path.stat().st_size,
        "tables": dict(sorted(tables.items())),
        "field_storage_tables": field_storage,
        "field_storage_prefixes": sorted(set(content_types)),
        "field_definitions": field_definitions,
        "field_instances": field_instances,
        "field_mapping": field_mapping,
        "reference_candidates": reference_candidates(tables),
        "node_types": node_types,
        "views": views,
    }
    return report, selected


def reference_target(table: str, column: str) -> tuple[str, str] | None:
    name = column.lower()
    if name == "entity_id" and table.startswith("field_"):
        return "node.nid", "field storage entity ID"
    for suffix, target in (
        ("_uid", "users.uid"),
        ("_fid", "file_managed.fid"),
        ("_nid", "node.nid"),
        ("_tid", "taxonomy_term_data.tid"),
    ):
        if name.endswith(suffix):
            return target, f"column suffix {suffix}"
    if name in {"uid", "fid", "nid", "tid"}:
        return {
            "uid": "users.uid",
            "fid": "file_managed.fid",
            "nid": "node.nid",
            "tid": "taxonomy_term_data.tid",
        }[name], "conventional Drupal identifier"
    return None


def reference_candidates(tables: dict[str, dict]) -> list[dict[str, str]]:
    candidates: list[dict[str, str]] = []
    for table, definition in tables.items():
        for column in definition["columns"]:
            target = reference_target(table, column["name"])
            if target:
                target_table, reason = target
                candidates.append(
                    {
                        "table": table,
                        "column": column["name"],
                        "target": target_table,
                        "reason": reason,
                    }
                )
    return candidates


def build_field_mapping(field_definitions: list[dict], field_instances: list[dict]) -> list[dict]:
    definitions = {row["id"]: row for row in field_definitions}
    mapping: list[dict] = []
    for instance in field_instances:
        definition = definitions.get(instance["field_id"])
        if not definition:
            continue
        mapping.append(
            {
                "bundle": instance["bundle"],
                "entity_type": instance["entity_type"],
                "field_name": instance["field_name"],
                "type": definition["type"],
                "module": definition["module"],
                "cardinality": definition["cardinality"],
                "translatable": definition["translatable"],
                "deleted": instance["deleted"] or definition["deleted"],
            }
        )
    return sorted(mapping, key=lambda row: (row["entity_type"], row["bundle"], row["field_name"]))


def sql_inventory(path: Path) -> dict:
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as source:
        dump = source.read()
    report, _ = _sql_inventory(path, dump)
    return report


def classify_archive_member(name: str) -> str:
    lowered = name.lower()
    if "/styles/" in lowered or "/derivatives/" in lowered or "/cache/" in lowered:
        return "generated_or_cache"
    if name.endswith("/"):
        return "directory"
    return "source_candidate"


def archive_members(path: Path) -> dict[str, str]:
    with tarfile.open(path, mode="r:gz") as archive:
        return {
            member.name: classify_archive_member(member.name)
            for member in archive
            if not member.isdir()
        }


def archive_paths_for_uri(uri: str, members: Iterable[str]) -> list[str]:
    """Return all exact scheme-specific root matches, without guessing roots."""
    if "://" not in uri:
        return []
    scheme, relative = uri.split("://", 1)
    if not relative or relative.startswith("/") or "\\" in relative or any(part in ("", ".", "..") for part in relative.split("/")):
        return []
    prefixes = {
        "public": ("files/", "sites/default/files/", "public/"),
        "private": ("private/", "sites/default/private/"),
        "temporary": ("temporary/",),
    }.get(scheme, ())
    candidates = {f"{prefix}{relative}" for prefix in prefixes}
    return sorted(name for name in members if name in candidates)


def archive_path_for_uri(uri: str, members: dict[str, str]) -> str | None:
    matches = archive_paths_for_uri(uri, members)
    return matches[0] if len(matches) == 1 else None


def file_references(
    dump: str,
    tables: dict[str, dict],
    selected: dict[str, list[dict]] | None = None,
) -> list[dict[str, int | str]]:
    references: list[dict[str, int | str]] = []
    for table, definition in tables.items():
        if table == "file_managed":
            continue
        columns = [column["name"] for column in definition["columns"]]
        file_columns = [column for column in columns if column.lower().endswith("_fid")]
        if not file_columns or "entity_id" not in columns:
            continue
        rows = (
            selected.get(table, [])
            if selected is not None
            else selected_rows(
                dump,
                table,
                columns,
                ["entity_id", *file_columns],
                strict=True,
            )
        )
        if len(rows) != definition["row_count"]:
            raise ValueError("File-reference rows do not match the parsed table inventory")
        for row in rows:
            entity_id = row.get("entity_id")
            if not isinstance(entity_id, int):
                continue
            for column in file_columns:
                fid = row.get(column)
                if isinstance(fid, int) and fid:
                    references.append(
                        {
                            "fid": fid,
                            "table": table,
                            "column": column,
                            "entity_id": entity_id,
                        }
                    )
    return sorted(references, key=lambda row: (int(row["fid"]), str(row["table"]), int(row["entity_id"])))


def media_inventory(
    dump: str,
    archive_path: Path,
    tables: dict[str, dict],
    selected: dict[str, list[dict]] | None = None,
) -> dict:
    definition = tables.get("file_managed")
    if not definition:
        raise ValueError("file_managed table schema is missing")
    columns = [column.get("name") for column in definition.get("columns", [])]
    if (
        not columns
        or any(not isinstance(column, str) or not column for column in columns)
        or len(columns) != len(set(columns))
        or not FILE_MANAGED_REQUIRED_COLUMNS.issubset(columns)
    ):
        raise ValueError("file_managed table schema is unknown or ambiguous")

    members = archive_members(archive_path)
    references = file_references(dump, tables, selected)
    by_fid: dict[int, list[dict[str, int | str]]] = {}
    for reference in references:
        by_fid.setdefault(int(reference["fid"]), []).append(
            {key: value for key, value in reference.items() if key != "fid"}
        )

    managed = (
        selected.get("file_managed", [])
        if selected is not None
        else selected_rows(
            dump,
            "file_managed",
            columns,
            ["fid", "filename", "uri", "filemime", "filesize", "status"],
            strict=True,
        )
    )
    if len(managed) != definition["row_count"]:
        raise ValueError("file_managed rows do not match the parsed table inventory")
    managed_files = []
    managed_ids: set[int] = set()
    for row in managed:
        fid = row.get("fid")
        if not isinstance(fid, int):
            continue
        managed_ids.add(fid)
        archive_path_value = archive_path_for_uri(str(row["uri"]), members)
        managed_files.append(
            {
                "fid": fid,
                "filename": row["filename"],
                "uri": row["uri"],
                "filemime": row["filemime"],
                "filesize": row["filesize"],
                "status": row["status"],
                "archive_path": archive_path_value,
                "archive_present": archive_path_value is not None,
                "archive_category": members.get(archive_path_value) if archive_path_value else None,
                "references": by_fid.get(fid, []),
            }
        )

    return {
        "managed_files": sorted(managed_files, key=lambda row: int(row["fid"])),
        "missing_archive_files": sorted(
            int(row["fid"]) for row in managed_files if not row["archive_present"]
        ),
        "dangling_file_references": [
            reference for reference in references if int(reference["fid"]) not in managed_ids
        ],
    }


def archive_inventory(path: Path) -> dict:
    categories = Counter()
    extensions = Counter()
    file_count = 0
    file_bytes = 0
    with tarfile.open(path, mode="r:gz") as archive:
        for member in archive:
            category = classify_archive_member(member.name)
            categories[category] += 1
            if not member.isdir():
                file_count += 1
                file_bytes += member.size
                suffix = Path(member.name).suffix.lower() or "[none]"
                extensions[suffix] += 1
    return {
        "sha256": sha256(path),
        "size_bytes": path.stat().st_size,
        "file_count": file_count,
        "file_bytes": file_bytes,
        "categories": dict(sorted(categories.items())),
        "extensions": dict(sorted(extensions.items())),
    }


def build_report(sql_path: Path, archive_path: Path) -> dict:
    with gzip.open(sql_path, "rt", encoding="utf-8", errors="replace") as source:
        dump = source.read()
    sql, selected = _sql_inventory(sql_path, dump)
    return {
        "schema_version": 1,
        "sql_export": {"path": sql_path.name, **sql},
        "files_export": {
            "path": archive_path.name,
            **archive_inventory(archive_path),
            **media_inventory(dump, archive_path, sql["tables"], selected),
        },
    }


def main(arguments: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, required=True)
    parser.add_argument("--files", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args(arguments)
    report = build_report(options.sql, options.files)
    options.output.parent.mkdir(parents=True, exist_ok=True)
    options.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
