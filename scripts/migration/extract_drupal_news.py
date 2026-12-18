#!/usr/bin/env python3
"""Extract supported published Drupal news articles into private JSON."""
from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

from extract_drupal_previews import SimpleHTML, collect_tables, write_private_artifacts
from extract_drupal_reference_entities import _parse_int, _require_col_index

TABLES = {
    'node',
    'field_data_body',
    'field_data_field_artikel_image',
    'field_data_field_blikvanger',
}


def slugify_title(title: str, nid: int, used_slugs: set[str]) -> str:
    """Derive a unique URL-safe slug from an article title and node ID."""
    ascii_title = unicodedata.normalize('NFKD', title).encode('ascii', 'ignore').decode('ascii')
    base = re.sub(r'[^a-z0-9]+', '-', ascii_title.lower()).strip('-') or f'news-{nid}'
    candidate = base if base not in used_slugs else f'{base}-{nid}'
    suffix = 2
    while candidate in used_slugs:
        candidate = f'{base}-{nid}-{suffix}'
        suffix += 1
    used_slugs.add(candidate)
    return candidate


def extract_news(dump: bytes, *, include_media: bool = False, skip_user_refs: bool = False):
    """Extract published article nodes and optionally resolve image/blikvanger media."""
    tables = TABLES | {'field_data_field_blikvanger_afbeelding'} if include_media else TABLES
    columns, rows = collect_tables(dump, tables=tables, label='news')
    ix = {
        key: _require_col_index(columns, 'node', key)
        for key in ('nid', 'type', 'title', 'uid', 'status', 'created', 'changed')
    }
    nodes = {}
    for row in rows['node']:
        nid = _parse_int(row[ix['nid']], 'node.nid')
        if nid <= 0 or nid in nodes:
            raise ValueError('Invalid or duplicate node ID')
        nodes[nid] = row

    def field_rows(table: str, names: tuple[str, ...], bundle: str = 'article'):
        indices = {
            name: _require_col_index(columns, table, name)
            for name in ('entity_id', 'entity_type', 'bundle', 'deleted', 'delta', *names)
        }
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
    images = field_rows('field_data_field_artikel_image', ('field_artikel_image_fid',))
    blikvangers = field_rows('field_data_field_blikvanger', ('field_blikvanger_nid',))
    blikvanger_images = (
        field_rows('field_data_field_blikvanger_afbeelding', ('field_blikvanger_afbeelding_fid',), bundle='blikvanger')
        if include_media
        else {}
    )
    records, skipped, deferred, used_slugs = [], [], [], set()

    for nid, row in sorted(nodes.items()):
        if row[ix['type']] != 'article' or row[ix['status']] != '1':
            continue
        title = (row[ix['title']] or '').strip()
        author = _parse_int(row[ix['uid']], 'node.uid')
        if not title or author <= 0:
            skipped.append({'nid': nid, 'reason': 'missing_required_source_data'})
            continue

        image = images.get(nid, (None,))[0]
        image_fid = None
        if image is not None:
            image_fid = _parse_int(image, 'field_artikel_image_fid')
            if image_fid <= 0:
                raise ValueError('Invalid news image reference')

        blikvanger = blikvangers.get(nid, (None,))[0]
        blikvanger_id = None
        if blikvanger is not None:
            blikvanger_id = _parse_int(blikvanger, 'blikvanger.nid')
            blikvanger_target = nodes.get(blikvanger_id)
            if blikvanger_id <= 0 or (blikvanger_target is not None and blikvanger_target[ix['type']] != 'blikvanger'):
                raise ValueError('Invalid news blikvanger reference')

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

        published_at = (
            datetime.fromtimestamp(_parse_int(row[ix['created']], 'node.created'), timezone.utc)
            .isoformat(timespec='milliseconds')
            .replace('+00:00', 'Z')
        )
        updated_at = (
            datetime.fromtimestamp(_parse_int(row[ix['changed']], 'node.changed'), timezone.utc)
            .isoformat()
            .replace('+00:00', 'Z')
        )
        data = {
            'title': title,
            'slug': slugify_title(title, nid, used_slugs),
            'body': lexical,
            'publishedAt': published_at,
        }
        references = []
        if not skip_user_refs:
            references.extend([
                {'field': 'author', 'source_type': 'drupal-user', 'source_id': str(author), 'target_collection': 'users'},
                {'field': 'owner', 'source_type': 'drupal-user', 'source_id': str(author), 'target_collection': 'users'},
            ])
        if include_media:
            data['_status'] = 'published'
            resolved_fid = image_fid
            if resolved_fid is None and blikvanger_id is not None:
                bv_raw = blikvanger_images.get(blikvanger_id, (None,))[0]
                if bv_raw is not None:
                    resolved_fid = _parse_int(bv_raw, 'field_blikvanger_afbeelding_fid')
                    if resolved_fid <= 0:
                        raise ValueError('Invalid blikvanger image reference')
            if resolved_fid is not None:
                references.append({
                    'field': 'image',
                    'source_type': 'file',
                    'source_id': str(resolved_fid),
                    'target_collection': 'media',
                })
        else:
            if image_fid is not None:
                deferred.append({
                    'nid': nid,
                    'field': 'field_artikel_image',
                    'target_fid': image_fid,
                    'reason': 'deferred_until_m4_media',
                })
            if blikvanger_id is not None:
                deferred.append({
                    'nid': nid,
                    'field': 'field_blikvanger',
                    'target_nid': blikvanger_id,
                    'reason': 'deferred_until_m4_media',
                })

        records.append({
            'source_type': 'news',
            'source_id': str(nid),
            'updated_at': updated_at,
            'data': data,
            'references': references,
        })

    return records, {
        'news_count': len(records),
        'skipped_for_review': skipped,
        'deferred_for_review': deferred,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__ or 'Extract Drupal news articles.')
    parser.add_argument('--sql', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--include-media', action='store_true')
    parser.add_argument('--skip-user-refs', action='store_true')
    args = parser.parse_args()
    raw = args.sql.read_bytes()
    dump = gzip.decompress(raw) if args.sql.suffix == '.gz' else raw
    records, report = extract_news(
        dump,
        include_media=args.include_media,
        skip_user_refs=args.skip_user_refs,
    )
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
        print('Error: Failed to extract Drupal news', file=sys.stderr)
        raise SystemExit(1)
