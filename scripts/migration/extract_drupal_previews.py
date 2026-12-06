#!/usr/bin/env python3
"""Extract supported published Drupal match previews into private JSON."""
from __future__ import annotations

import argparse
import gzip
import json
import os
import stat
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

from extract_drupal_reference_entities import (
    _parse_int, _require_col_index, _strip_leading_comments, read_sql_bytes,
    sql_statements_bytes,
)
from extract_drupal_user_players import INSERT_WITH_COLS_RE, parse_value_tuples
from inventory import CREATE_TABLE_RE, parse_columns, sha256

TABLES = {'node', 'field_data_body', 'field_data_field_voorbeschouwing_wedstrijd'}
MARKERS = tuple(f'`{name}`'.encode() for name in TABLES)


def collect_tables(dump: bytes, tables: set[str] = TABLES, label: str = 'preview'):
    markers = tuple(f'`{name}`'.encode() for name in tables)
    columns = {}
    rows = {name: [] for name in tables}
    for raw in sql_statements_bytes(dump):
        if not any(marker in raw[:300] for marker in markers):
            continue
        statement = _strip_leading_comments(raw.decode('utf-8', errors='strict'))
        create = CREATE_TABLE_RE.match(statement)
        insert = INSERT_WITH_COLS_RE.match(statement)
        if create and create.group('name') in tables:
            columns[create.group('name')] = [c['name'] for c in parse_columns(create.group('body')) if c['name']]
        elif insert and insert.group('name') in tables:
            table = insert.group('name')
            if table not in columns:
                raise ValueError(f'Missing schema for {table}')
            order = ([c.strip().strip('`') for c in insert.group('cols').split(',')]
                     if insert.group('cols') else columns[table])
            if len(set(order)) != len(order) or any(c not in columns[table] for c in order):
                raise ValueError(f'Invalid columns for {table}')
            for row in parse_value_tuples(insert.group('values')):
                if len(row) != len(order):
                    raise ValueError(f'Invalid row in {table}')
                values = dict(zip(order, row))
                rows[table].append([values.get(c) for c in columns[table]])
    if set(columns) != tables:
        raise ValueError(f'Missing {label} source tables')
    return columns, rows


class SimpleHTML(HTMLParser):
    """Accept only unstyled paragraphs, line breaks and plain text."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.paragraphs = []
        self.current = []
        self.in_paragraph = False
        self.saw_paragraph = False

    def handle_starttag(self, tag, attrs):
        if attrs:
            raise ValueError('Unsupported markup')
        if tag == 'p' and not self.in_paragraph:
            if any(x is None or x.strip() for x in self.current):
                raise ValueError('Unsupported mixed markup')
            self.current = []
            self.in_paragraph = True
            self.saw_paragraph = True
        elif tag == 'br' and (self.in_paragraph or not self.saw_paragraph):
            self.current.append(None)
        else:
            raise ValueError('Unsupported markup')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag != 'p' or not self.in_paragraph:
            raise ValueError('Unsupported markup')
        self.paragraphs.append(self.current)
        self.current = []
        self.in_paragraph = False

    def handle_data(self, data):
        if not self.in_paragraph and self.saw_paragraph and data.strip():
            raise ValueError('Unsupported mixed markup')
        self.current.append(data)

    def handle_comment(self, data):
        raise ValueError('Unsupported markup')

    def unknown_decl(self, data):
        raise ValueError('Unsupported markup')

    def handle_decl(self, decl):
        raise ValueError('Unsupported markup')

    def handle_pi(self, data):
        raise ValueError('Unsupported markup')

    def finish(self):
        if self.in_paragraph:
            raise ValueError('Unclosed paragraph')
        if not self.saw_paragraph:
            self.paragraphs.append(self.current)
        elif any(x.strip() for x in self.current if isinstance(x, str)):
            raise ValueError('Unsupported mixed markup')
        children = []
        for paragraph in self.paragraphs:
            nodes = []
            for item in paragraph:
                if item is None:
                    nodes.append({'type': 'linebreak', 'version': 1})
                elif item:
                    nodes.append({'type': 'text', 'version': 1, 'text': item, 'detail': 0, 'format': 0, 'mode': 'normal', 'style': ''})
            children.append({'type': 'paragraph', 'version': 1, 'children': nodes, 'direction': None, 'format': '', 'indent': 0, 'textFormat': 0, 'textStyle': ''})
        return {'root': {'type': 'root', 'version': 1, 'children': children, 'direction': None, 'format': '', 'indent': 0}}


def extract_match_narratives(
    dump: bytes,
    *,
    bundle: str,
    match_table: str,
    match_column: str,
    source_type: str,
    count_key: str,
    label: str,
    blikvanger_table: str | None = None,
):
    tables = {'node', 'field_data_body', match_table}
    if blikvanger_table is not None:
        tables.add(blikvanger_table)
    columns, rows = collect_tables(dump, tables=tables, label=label)
    ix = {key: _require_col_index(columns, 'node', key) for key in ('nid', 'type', 'title', 'uid', 'status', 'changed')}
    nodes = {}
    for row in rows['node']:
        nid = _parse_int(row[ix['nid']], 'node.nid')
        if nid <= 0 or nid in nodes:
            raise ValueError('Invalid or duplicate node ID')
        nodes[nid] = row

    def field_rows(table, names):
        indices = {name: _require_col_index(columns, table, name) for name in ('entity_id', 'entity_type', 'bundle', 'deleted', 'delta', *names)}
        result = {}
        for row in rows[table]:
            if row[indices['entity_type']] != 'node' or row[indices['bundle']] != bundle or row[indices['deleted']] != '0':
                continue
            nid = _parse_int(row[indices['entity_id']], 'entity_id')
            if row[indices['delta']] != '0':
                raise ValueError(f'Unexpected field delta in {table}')
            value = tuple(row[indices[name]] for name in names)
            if nid in result and result[nid] != value:
                raise ValueError(f'Conflicting values in {table} for entity {nid}')
            result[nid] = value
        return result

    body = field_rows('field_data_body', ('body_value', 'body_format'))
    matches = field_rows(match_table, (match_column,))
    blikvangers = field_rows(blikvanger_table, ('field_blikvanger_nid',)) if blikvanger_table else {}
    records, skipped, deferred = [], [], []
    for nid, row in sorted(nodes.items()):
        if row[ix['type']] != bundle or row[ix['status']] != '1':
            continue
        title = (row[ix['title']] or '').strip()
        author = _parse_int(row[ix['uid']], 'node.uid')
        match = matches.get(nid, (None,))[0]
        if not title or author <= 0 or match is None:
            skipped.append({'nid': nid, 'reason': 'missing_required_source_data'})
            continue
        match_id = _parse_int(match, 'match.nid')
        target = nodes.get(match_id)
        if match_id <= 0 or (target is not None and target[ix['type']] != 'wedstrijd'):
            raise ValueError(f'Invalid {label} match reference')
        blikvanger = blikvangers.get(nid, (None,))[0]
        blikvanger_id = None
        if blikvanger is not None:
            blikvanger_id = _parse_int(blikvanger, 'blikvanger.nid')
            blikvanger_target = nodes.get(blikvanger_id)
            if blikvanger_id <= 0 or (blikvanger_target is not None and blikvanger_target[ix['type']] != 'blikvanger'):
                raise ValueError(f'Invalid {label} blikvanger reference')
        text, fmt = body.get(nid, (None, None))
        if text is None or fmt not in ('filtered_html', 'full_html', 'plain_text'):
            skipped.append({'nid': nid, 'reason': 'unsupported_or_missing_body'})
            continue
        parser = SimpleHTML()
        try:
            if fmt == 'plain_text':
                parser.handle_data(text)
            else:
                parser.feed(text)
                parser.close()
            lexical = parser.finish()
        except (ValueError, AssertionError):
            skipped.append({'nid': nid, 'reason': 'unsupported_markup'})
            continue
        updated = datetime.fromtimestamp(_parse_int(row[ix['changed']], 'node.changed'), timezone.utc).isoformat().replace('+00:00', 'Z')
        records.append({'source_type': source_type, 'source_id': str(nid), 'updated_at': updated,
                        'data': {'title': title, 'body': lexical}, 'references': [
                            {'field': 'match', 'source_type': 'match', 'source_id': str(match_id), 'target_collection': 'matches'},
                            {'field': 'author', 'source_type': 'drupal-user', 'source_id': str(author), 'target_collection': 'users'},
                            {'field': 'owner', 'source_type': 'drupal-user', 'source_id': str(author), 'target_collection': 'users'},
                        ]})
        if blikvanger_id is not None:
            deferred.append({
                'nid': nid,
                'field': 'field_blikvanger',
                'target_nid': blikvanger_id,
                'reason': 'deferred_until_m4_media',
            })
    summary = {count_key: len(records), 'skipped_for_review': skipped}
    if blikvanger_table is not None:
        summary['deferred_for_review'] = deferred
    return records, summary


def extract_previews(dump: bytes):
    return extract_match_narratives(
        dump,
        bundle='voorbeschouwing',
        match_table='field_data_field_voorbeschouwing_wedstrijd',
        match_column='field_voorbeschouwing_wedstrijd_nid',
        source_type='preview',
        count_key='preview_count',
        label='preview',
    )


def open_private_directory(path: Path) -> int:
    """Open every component without following symlinks, creating only the leaf."""
    path = Path(os.path.abspath(path))
    components = path.parts[1:]
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for index, name in enumerate(components):
            if index == len(components) - 1:
                try:
                    os.mkdir(name, 0o700, dir_fd=fd)
                except FileExistsError:
                    pass
            next_fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = next_fd
        info = os.fstat(fd)
        if info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) != 0o700:
            raise ValueError('Output directory must be owned by this user and mode 0700')
        return fd
    except BaseException:
        os.close(fd)
        raise


def write_private_artifacts(directory: Path, files: dict[str, str]) -> None:
    dir_fd = open_private_directory(directory)
    created = []
    handles = []
    try:
        for name in files:
            fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=dir_fd)
            created.append(name)
            handles.append(os.fdopen(fd, 'w', encoding='utf-8'))
        for handle, content in zip(handles, files.values()):
            handle.write(content)
            handle.close()
    except BaseException:
        for handle in handles:
            handle.close()
        for name in created:
            os.unlink(name, dir_fd=dir_fd)
        raise
    finally:
        os.close(dir_fd)


def run_cli(extractor, description: str) -> None:
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument('--sql', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    args = parser.parse_args()
    sql = args.sql.resolve()
    output = Path(os.path.abspath(args.output))
    report = Path(os.path.abspath(args.report))
    if output.parent != report.parent or output == report or output == sql or report == sql:
        raise ValueError('Outputs must be distinct files in one private directory')
    records, summary = extractor(read_sql_bytes(sql))
    summary['source_sha256'] = sha256(sql)
    write_private_artifacts(output.parent, {
        output.name: json.dumps(records, indent=2) + '\n',
        report.name: json.dumps(summary, indent=2) + '\n',
    })


def main():
    run_cli(extract_previews, __doc__)


if __name__ == '__main__':
    try:
        main()
    except (OSError, gzip.BadGzipFile, UnicodeDecodeError, json.JSONDecodeError):
        print('Error: Failed to read or decode SQL input', file=sys.stderr)
        raise SystemExit(1)
    except ValueError as exc:
        print(f'Error: {exc}', file=sys.stderr)
        raise SystemExit(1)
    except Exception:
        print('Error: Unexpected extraction failure', file=sys.stderr)
        raise SystemExit(1)
