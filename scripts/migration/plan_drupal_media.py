#!/usr/bin/env python3
"""Plan referenced Drupal media from a matching private inventory and archive.

This is a read-only dry run: it never extracts files or writes to Payload/S3.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tarfile
from collections import defaultdict
from pathlib import Path, PurePosixPath

from inventory import archive_paths_for_uri

MAX_MEDIA_BYTES = 100 * 1024 * 1024


def digest_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def plan_media(inventory: dict, archive_path: Path) -> dict:
    files = inventory['files_export']
    if files['sha256'] != digest_file(archive_path):
        raise ValueError('Inventory and archive do not match')
    records = files['managed_files']
    ids = [row['fid'] for row in records]
    if any(not isinstance(fid, int) or isinstance(fid, bool) or fid <= 0 for fid in ids) or len(set(ids)) != len(ids):
        raise ValueError('Invalid or duplicate managed file IDs')

    groups = defaultdict(list)
    issues = []
    with tarfile.open(archive_path, 'r:gz') as archive:
        members = defaultdict(list)
        for member in archive:
            members[member.name].append(member)
        for row in sorted(records, key=lambda item: item['fid']):
            if not row['references']:
                continue
            fid, path, uri = row['fid'], row['archive_path'], row['uri']
            scheme = uri.split('://', 1)[0] if isinstance(uri, str) and '://' in uri else ''
            if scheme not in ('public', 'private'):
                issues.append({'fid': fid, 'reason': 'unsupported_uri_scheme'})
                continue
            if path and (PurePosixPath(path).is_absolute() or '..' in PurePosixPath(path).parts or '\\' in path):
                issues.append({'fid': fid, 'reason': 'unsafe_archive_path'})
                continue
            candidates = archive_paths_for_uri(uri, members.keys())
            if len(candidates) > 1:
                issues.append({'fid': fid, 'reason': 'ambiguous_archive_mapping'})
                continue
            if not candidates:
                issues.append({'fid': fid, 'reason': 'unverified_archive_mapping'})
                continue
            if path != candidates[0]:
                issues.append({'fid': fid, 'reason': 'inventory_archive_mapping_mismatch'})
                continue
            path_parts = PurePosixPath(path)
            if path_parts.is_absolute() or '..' in path_parts.parts or '\\' in path:
                issues.append({'fid': fid, 'reason': 'unsafe_archive_path'})
                continue
            matches = members.get(path, [])
            if len(matches) != 1 or not matches[0].isfile():
                issues.append({'fid': fid, 'reason': 'ambiguous_or_nonregular_archive_file'})
                continue
            member = matches[0]
            if row['archive_category'] != 'source_candidate' or member.size > MAX_MEDIA_BYTES:
                issues.append({'fid': fid, 'reason': 'generated_or_oversized_file'})
                continue
            if not isinstance(row['filesize'], int) or member.size != row['filesize']:
                issues.append({'fid': fid, 'reason': 'size_mismatch'})
                continue
            stream = archive.extractfile(member)
            if stream is None:
                issues.append({'fid': fid, 'reason': 'unreadable_file'})
                continue
            digest = hashlib.sha256()
            with stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                    digest.update(chunk)
            key = (scheme, row['filemime'], digest.hexdigest())
            groups[key].append({'fid': fid, 'archive_path': path, 'references': row['references']})

    objects = [
        {'source_scheme': scheme, 'mime': mime, 'sha256': digest, 'sources': sources}
        for (scheme, mime, digest), sources in sorted(groups.items())
    ]
    dangling = files['dangling_file_references']
    return {
        'schema_version': 1,
        'archive_sha256': files['sha256'],
        'objects': objects,
        'issues': issues,
        'dangling_file_references': dangling,
        'summary': {
            'referenced_files': sum(bool(row['references']) for row in records),
            'planned_sources': sum(len(obj['sources']) for obj in objects),
            'planned_objects': len(objects),
            'issues': len(issues),
            'dangling_references': len(dangling),
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', required=True, type=Path)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    try:
        report = plan_media(json.loads(args.inventory.read_text()), args.archive)
        # Never overwrite existing migration artifacts, even on a repeated run.
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as output:
            json.dump(report, output, indent=2, sort_keys=True)
            output.write('\n')
    except (OSError, ValueError, KeyError, TypeError, tarfile.TarError):
        print('Media planning failed; check the private inputs and output location.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
