#!/usr/bin/env python3
"""Extract published Drupal fotoalbum nodes into private JSON."""
from __future__ import annotations

import argparse
import gzip
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from extract_drupal_previews import collect_tables, write_private_artifacts
from extract_drupal_reference_entities import _parse_int, _require_col_index

TABLES = {
    'node',
    'field_data_field_fotoalbum_fotos',
    'field_data_field_datum_van_evenement',
    'field_data_field_fotoalbum_fotograaf',
    'field_data_field_fotoalbum_wedstrijd',
}


def _parse_event_date(raw: str | None) -> str | None:
    if raw is None or not raw.strip():
        return None
    dt = datetime.strptime(raw.strip(), '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc)
    return dt.isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def extract_albums(dump: bytes, *, skip_user_refs: bool = False):
    """Extract published fotoalbum nodes with ordered photo and match references."""
    columns, rows = collect_tables(dump, tables=TABLES, label='albums')
    ix = {
        key: _require_col_index(columns, 'node', key)
        for key in ('nid', 'type', 'title', 'uid', 'status', 'changed')
    }

    nodes = {}
    for row in rows['node']:
        nid = _parse_int(row[ix['nid']], 'node.nid')
        if nid <= 0 or nid in nodes:
            raise ValueError('Invalid or duplicate node ID')
        nodes[nid] = row

    def single_field(table: str, col_name: str) -> dict[int, str | None]:
        idx = {
            name: _require_col_index(columns, table, name)
            for name in ('entity_id', 'entity_type', 'bundle', 'deleted', 'delta', col_name)
        }
        result: dict[int, str | None] = {}
        for row in rows[table]:
            if row[idx['entity_type']] != 'node' or row[idx['bundle']] != 'fotoalbum' or row[idx['deleted']] != '0':
                continue
            nid = _parse_int(row[idx['entity_id']], 'entity_id')
            if row[idx['delta']] != '0':
                raise ValueError(f'Unexpected field delta in {table}')
            val = row[idx[col_name]]
            if nid in result and result[nid] != val:
                raise ValueError(f'Conflicting values in {table} for entity {nid}')
            result[nid] = val
        return result

    event_dates = single_field('field_data_field_datum_van_evenement', 'field_datum_van_evenement_value')
    photographers = single_field('field_data_field_fotoalbum_fotograaf', 'field_fotoalbum_fotograaf_uid')
    matches = single_field('field_data_field_fotoalbum_wedstrijd', 'field_fotoalbum_wedstrijd_nid')

    photo_idx = {
        name: _require_col_index(columns, 'field_data_field_fotoalbum_fotos', name)
        for name in ('entity_id', 'entity_type', 'bundle', 'deleted', 'delta', 'field_fotoalbum_fotos_fid')
    }
    photos_by_nid: dict[int, list[tuple[int, int]]] = defaultdict(list)
    for row in rows['field_data_field_fotoalbum_fotos']:
        if row[photo_idx['entity_type']] != 'node' or row[photo_idx['bundle']] != 'fotoalbum' or row[photo_idx['deleted']] != '0':
            continue
        nid = _parse_int(row[photo_idx['entity_id']], 'entity_id')
        delta = _parse_int(row[photo_idx['delta']], 'delta')
        fid = _parse_int(row[photo_idx['field_fotoalbum_fotos_fid']], 'field_fotoalbum_fotos_fid')
        if fid <= 0:
            raise ValueError('Invalid fotoalbum photo fid')
        photos_by_nid[nid].append((delta, fid))

    records, skipped = [], []
    for nid, row in sorted(nodes.items()):
        if row[ix['type']] != 'fotoalbum' or row[ix['status']] != '1':
            continue
        title = (row[ix['title']] or '').strip()
        if not title:
            skipped.append({'nid': nid, 'reason': 'missing_title'})
            continue

        updated_at = (
            datetime.fromtimestamp(_parse_int(row[ix['changed']], 'node.changed'), timezone.utc)
            .isoformat()
            .replace('+00:00', 'Z')
        )
        data: dict[str, object] = {
            'title': title,
            '_status': 'published',
        }
        event_date = _parse_event_date(event_dates.get(nid))
        if event_date is not None:
            data['eventDate'] = event_date

        references: list[dict[str, str]] = []
        match_raw = matches.get(nid)
        if match_raw is not None:
            match_nid = _parse_int(match_raw, 'field_fotoalbum_wedstrijd_nid')
            if match_nid <= 0:
                raise ValueError('Invalid fotoalbum match reference')
            references.append({
                'field': 'match',
                'source_type': 'match',
                'source_id': str(match_nid),
                'target_collection': 'matches',
            })

        if not skip_user_refs:
            author_uid = _parse_int(row[ix['uid']], 'node.uid')
            if author_uid > 0:
                references.append({
                    'field': 'owner',
                    'source_type': 'drupal-user',
                    'source_id': str(author_uid),
                    'target_collection': 'users',
                })
            photographer_raw = photographers.get(nid)
            if photographer_raw is not None:
                photographer_uid = _parse_int(photographer_raw, 'field_fotoalbum_fotograaf_uid')
                if photographer_uid <= 0:
                    raise ValueError('Invalid fotoalbum photographer reference')
                references.append({
                    'field': 'photographer',
                    'source_type': 'drupal-user',
                    'source_id': str(photographer_uid),
                    'target_collection': 'users',
                })

        for _delta, fid in sorted(photos_by_nid.get(nid, [])):
            references.append({
                'field': 'photos',
                'source_type': 'file',
                'source_id': str(fid),
                'target_collection': 'media',
            })

        records.append({
            'source_type': 'album',
            'source_id': str(nid),
            'updated_at': updated_at,
            'data': data,
            'references': references,
        })

    return records, {
        'album_count': len(records),
        'photo_reference_count': sum(
            1 for r in records for ref in r['references'] if ref['field'] == 'photos'
        ),
        'skipped_for_review': skipped,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sql', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--skip-user-refs', action='store_true')
    args = parser.parse_args()
    raw = args.sql.read_bytes()
    dump = gzip.decompress(raw) if args.sql.suffix == '.gz' else raw
    records, report = extract_albums(dump, skip_user_refs=args.skip_user_refs)
    if args.output.parent != args.report.parent:
        raise ValueError('Output and report must share a directory')
    write_private_artifacts(
        args.output.parent,
        {
            args.output.name: json.dumps(records, indent=2, sort_keys=True) + '\n',
            args.report.name: json.dumps(report, indent=2, sort_keys=True) + '\n',
        },
    )


if __name__ == '__main__':
    try:
        main()
    except (OSError, gzip.BadGzipFile, UnicodeDecodeError, json.JSONDecodeError, ValueError):
        print('Error: Failed to extract Drupal albums', file=sys.stderr)
        raise SystemExit(1)
