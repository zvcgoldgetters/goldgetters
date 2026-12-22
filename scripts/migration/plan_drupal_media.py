#!/usr/bin/env python3
"""Plan referenced Drupal media from a matching private inventory and archive.

This is a read-only dry run: it never extracts files or writes to Payload/S3.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import os
import sys
import tarfile
from collections import defaultdict
from pathlib import Path, PurePosixPath

from inventory import archive_paths_for_uri
from media_safety import FatalMediaCleanupError, MediaLimits, MediaWorkSlots
from media_worker import CLEANUP_WAIT_SECONDS, MediaWorkerError, inspect_image_bytes

MAX_MEDIA_BYTES = 100 * 1024 * 1024
NATIVE_IMAGE_WIDTHS = (480, 960, 1600)
ALLOWED_TARGET_ENVIRONMENTS = {'synthetic', 'local', 'development', 'staging'}


def include_player_photos(inventory: dict, players: list, *, only_players: bool = False) -> dict:
    """Include selected Drupal player picture references in a private media plan."""
    result = copy.deepcopy(inventory)
    rows = result['files_export']['managed_files']
    if only_players:
        for row in rows:
            row['references'] = []
        result['files_export']['dangling_file_references'] = []
    by_id = {row['fid']: row for row in rows}
    if len(by_id) != len(rows):
        raise ValueError('Duplicate managed file IDs')
    seen = set()
    for player in players:
        if not isinstance(player, dict):
            raise ValueError('Invalid player projection')
        uid, fid = player.get('uid'), player.get('legacy_picture_fid')
        if not isinstance(uid, int) or isinstance(uid, bool) or uid <= 0 or uid in seen:
            raise ValueError('Invalid or duplicate player ID')
        seen.add(uid)
        if player.get('player_status') not in ('active', 'reserve') or fid is None:
            continue
        if not isinstance(fid, int) or isinstance(fid, bool) or fid <= 0:
            raise ValueError('Invalid player picture ID')
        if fid in by_id:
            filemime = by_id[fid].get('filemime')
            if not isinstance(filemime, str) or not filemime.startswith('image/'):
                raise ValueError(f'Player picture {fid} is not an image')
        reference = {'table': 'users', 'column': 'picture', 'entity_id': uid}
        if fid not in by_id:
            missing = {'fid': fid, **reference}
            if missing not in result['files_export']['dangling_file_references']:
                result['files_export']['dangling_file_references'].append(missing)
        elif reference not in by_id[fid]['references']:
            by_id[fid]['references'].append(reference)
    return result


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
        'payload_upload_requirements': {
            'uploads_performed': False,
            'per_source_byte_limit': MAX_MEDIA_BYTES,
            'native_image_sizes_expected': {
                'widths': list(NATIVE_IMAGE_WIDTHS),
                'format': 'webp',
                'quality': 80,
                'crop': False,
                'without_enlargement': True,
                'verified_by_planner': False,
                'small_sources_may_have_same_dimension_derivatives': True,
            },
            'additional_upload_bounds_required': [
                'pixel_count',
                'dimensions',
                'processing_time',
                'concurrent_uploads',
            ],
        },
        'summary': {
            'referenced_files': sum(bool(row['references']) for row in records),
            'planned_sources': sum(len(obj['sources']) for obj in objects),
            'planned_objects': len(objects),
            'issues': len(issues),
            'dangling_references': len(dangling),
        },
    }


def validate_planned_images(plan: dict, archive_path: Path) -> dict:
    """Fully decode each planned synthetic image in a terminable worker."""
    limits = MediaLimits()
    slots = MediaWorkSlots(limits)
    validated = []
    issues = []
    skipped = []
    with tarfile.open(archive_path, 'r:gz') as archive:
        for obj in plan['objects']:
            source_ids = [str(source['fid']) for source in obj['sources']]
            if not obj['mime'].startswith('image/'):
                skipped.append({'source_ids': source_ids, 'reason': 'non_image'})
                continue
            try:
                member = archive.getmember(obj['sources'][0]['archive_path'])
                if not member.isfile() or member.size > limits.max_source_bytes:
                    raise MediaWorkerError('source is not a bounded regular archive file')
                stream = archive.extractfile(member)
                if stream is None:
                    raise MediaWorkerError('source archive file cannot be read')
                with stream:
                    image_bytes = stream.read(limits.max_source_bytes + 1)
                image = inspect_image_bytes(image_bytes, limits, slots)
                validated.append({
                    'source_ids': source_ids,
                    'sha256': obj['sha256'],
                    'width': image['width'],
                    'height': image['height'],
                    'frame_count': image['pages'],
                    'pixels': image['pixels'],
                    'fully_decoded': True,
                })
            except FatalMediaCleanupError:
                raise
            except (MediaWorkerError, OSError, ValueError, TimeoutError, KeyError, tarfile.TarError):
                issues.append({
                    'source_ids': source_ids,
                    'reason': 'image_decode_or_resource_validation_failed',
                })
    return {
        'synthetic_fixture_only': True,
        'decoder': 'Sharp all-frame decode in a bounded subprocess',
        'dry_run_only': True,
        'payload_writes_performed': False,
        'storage_writes_performed': False,
        'deletions_performed': False,
        'temporary_files_created': False,
        'resource_limits': {
            'max_source_bytes': limits.max_source_bytes,
            'max_width_per_frame': limits.max_width,
            'max_height_per_frame': limits.max_height,
            'max_pixels_across_all_frames': limits.max_pixels,
            'worker_deadline_seconds': limits.max_processing_seconds,
            'cleanup_wait_seconds': CLEANUP_WAIT_SECONDS,
            'max_workers_per_slot_set': limits.max_concurrent,
            'admission_control_scope': 'one planner invocation; not shared across processes or invocations',
            'javascript_heap_limit_mb': 256,
            'native_memory_hard_cap': False,
        },
        'worker_deadline_scope': (
            'starts before admission wait and covers child stdin transfer and processing after '
            'launch; archive preparation, operating-system process creation, and report '
            'serialization are outside the interruptible boundary; a failure path may add one '
            'bounded cleanup wait'
        ),
        'validated_objects': validated,
        'issues': issues,
        'skipped_objects': skipped,
        'summary': {
            'validated_objects': len(validated),
            'issues': len(issues),
            'skipped_objects': len(skipped),
        },
    }


def _canonical_source_id(value: object) -> str:
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        raise ValueError('Invalid file source ID in Payload state')
    source_id = str(value)
    if not source_id.isdecimal() or str(int(source_id)) != source_id or int(source_id) <= 0:
        raise ValueError('Invalid file source ID in Payload state')
    return source_id


def _target_id(value: object) -> str:
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        raise ValueError('Invalid Payload media ID in target state')
    target_id = str(value)
    if not target_id or target_id.strip() != target_id:
        raise ValueError('Invalid Payload media ID in target state')
    return target_id


def _validate_payload_state(state: dict) -> tuple[dict, dict]:
    if not isinstance(state, dict) or state.get('schema_version') != 1:
        raise ValueError('Unsupported Payload media target state')
    if state.get('environment') not in ALLOWED_TARGET_ENVIRONMENTS:
        raise ValueError('Payload media target state must be synthetic or non-production')
    media_rows = state.get('media_records')
    source_rows = state.get('source_records')
    if not isinstance(media_rows, list) or not isinstance(source_rows, list):
        raise ValueError('Payload media target state is incomplete')

    media_by_id = {}
    for row in media_rows:
        if not isinstance(row, dict):
            raise ValueError('Invalid Payload media row in target state')
        media_id = _target_id(row.get('id'))
        mime_type = row.get('mime_type')
        original_sha256 = row.get('original_sha256')
        if (
            media_id in media_by_id
            or not isinstance(mime_type, str)
            or not mime_type
            or not isinstance(original_sha256, str)
            or len(original_sha256) != 64
            or any(character not in '0123456789abcdef' for character in original_sha256)
        ):
            raise ValueError('Invalid or duplicate Payload media row in target state')
        media_by_id[media_id] = row

    mappings_by_source = defaultdict(list)
    for row in source_rows:
        if not isinstance(row, dict) or row.get('source_type') != 'file':
            raise ValueError('Payload source state must contain file mappings only')
        source_id = _canonical_source_id(row.get('source_id'))
        target_collection = row.get('target_collection')
        target_id = _target_id(row.get('target_id'))
        if not isinstance(target_collection, str) or not target_collection:
            raise ValueError('Invalid Payload source mapping in target state')
        mappings_by_source[source_id].append({
            'source_type': 'file',
            'source_id': source_id,
            'target_collection': target_collection,
            'target_id': target_id,
        })
    return media_by_id, mappings_by_source


def reconcile_payload_media(plan: dict, state: dict) -> dict:
    """Compare planned files with a private, read-only Payload state snapshot.

    The result contains recommendations only. It never writes to Payload or
    resolves a target by content alone when source provenance is ambiguous.
    """
    media_by_id, mappings_by_source = _validate_payload_state(state)
    groups = []
    issues = []
    planned_source_ids = set()
    target_schemes = defaultdict(set)
    target_source_ids = defaultdict(set)

    for source_id, mappings in mappings_by_source.items():
        for mapping in mappings:
            if mapping['target_collection'] == 'media':
                target_source_ids[mapping['target_id']].add(source_id)

    for index, obj in enumerate(plan['objects'], start=1):
        candidate_id = f'media-plan-{index:04d}'
        source_ids = [_canonical_source_id(source['fid']) for source in obj['sources']]
        planned_source_ids.update(source_ids)
        for source_id in source_ids:
            mappings = mappings_by_source.get(source_id, [])
            if len(mappings) == 1 and mappings[0]['target_collection'] == 'media':
                target_id = mappings[0]['target_id']
                if target_id in media_by_id:
                    target_schemes[target_id].add(obj['source_scheme'])

    cross_scheme_targets = {
        target_id for target_id, schemes in target_schemes.items() if len(schemes) > 1
    }
    for index, obj in enumerate(plan['objects'], start=1):
        candidate_id = f'media-plan-{index:04d}'
        source_ids = [_canonical_source_id(source['fid']) for source in obj['sources']]
        group_issues = []
        mapped_target_ids = set()
        mapped_sources = set()
        for source_id in source_ids:
            mappings = mappings_by_source.get(source_id, [])
            if len(mappings) > 1:
                group_issues.append({
                    'reason': 'duplicate_source_mapping',
                    'source_id': source_id,
                })
                continue
            if not mappings:
                continue
            mapping = mappings[0]
            mapped_sources.add(source_id)
            if mapping['target_collection'] != 'media':
                group_issues.append({
                    'reason': 'mapping_target_is_not_media',
                    'source_id': source_id,
                })
                continue
            media = media_by_id.get(mapping['target_id'])
            if media is None:
                group_issues.append({
                    'reason': 'mapping_target_missing',
                    'source_id': source_id,
                    'target_id': mapping['target_id'],
                })
                continue
            if (
                media['mime_type'] != obj['mime']
                or media['original_sha256'] != obj['sha256']
            ):
                group_issues.append({
                    'reason': 'mapped_media_content_mismatch',
                    'source_id': source_id,
                    'target_id': mapping['target_id'],
                })
                continue
            if mapping['target_id'] in cross_scheme_targets:
                group_issues.append({
                    'reason': 'target_shared_across_source_schemes',
                    'source_id': source_id,
                    'target_id': mapping['target_id'],
                })
                continue
            if target_source_ids[mapping['target_id']] - set(source_ids):
                group_issues.append({
                    'reason': 'target_shared_with_unplanned_source_mapping',
                    'source_id': source_id,
                    'target_id': mapping['target_id'],
                })
                continue
            mapped_target_ids.add(mapping['target_id'])

        if len(mapped_target_ids) > 1:
            group_issues.append({'reason': 'duplicate_existing_media_targets'})

        matching_targets = {
            media_id
            for media_id, media in media_by_id.items()
            if media['mime_type'] == obj['mime']
            and media['original_sha256'] == obj['sha256']
        }
        if not mapped_target_ids and not group_issues and matching_targets:
            group_issues.append({
                'reason': 'matching_media_without_source_mapping',
                'target_ids': sorted(matching_targets),
            })

        if group_issues:
            action = 'manual_review'
            target_id = None
            source_actions = [
                {
                    'source_type': 'file',
                    'source_id': source_id,
                    'action': 'manual_review',
                }
                for source_id in source_ids
            ]
            issues.extend({**issue, 'candidate_id': candidate_id} for issue in group_issues)
        elif mapped_target_ids:
            action = 'reuse_existing'
            target_id = next(iter(mapped_target_ids))
            source_actions = [
                {
                    'source_type': 'file',
                    'source_id': source_id,
                    'action': 'keep_existing_mapping'
                    if source_id in mapped_sources
                    else 'create_mapping_to_existing',
                    'target_collection': 'media',
                    'target_id': target_id,
                }
                for source_id in source_ids
            ]
        else:
            action = 'upload_candidate'
            target_id = None
            source_actions = [
                {
                    'source_type': 'file',
                    'source_id': source_id,
                    'action': 'create_mapping_after_upload',
                    'target_collection': 'media',
                    'candidate_id': candidate_id,
                }
                for source_id in source_ids
            ]

        groups.append({
            'candidate_id': candidate_id,
            'source_scheme': obj['source_scheme'],
            'mime_type': obj['mime'],
            'original_sha256': obj['sha256'],
            'source_ids': source_ids,
            'action': action,
            'target_id': target_id,
            'source_mapping_actions': source_actions,
            'issues': group_issues,
        })

    retained_mappings = sorted(
        source_id
        for source_id in mappings_by_source
        if source_id not in planned_source_ids
    )
    return {
        'schema_version': 1,
        'target_environment': state['environment'],
        'dry_run_only': True,
        'writes_performed': False,
        'deletions_performed': False,
        'groups': groups,
        'issues': issues,
        'retained_existing_source_mappings': retained_mappings,
        'summary': {
            'upload_candidates': sum(group['action'] == 'upload_candidate' for group in groups),
            'existing_reuses': sum(group['action'] == 'reuse_existing' for group in groups),
            'manual_review': sum(group['action'] == 'manual_review' for group in groups),
            'source_mappings_to_create': sum(
                action['action'] in ('create_mapping_to_existing', 'create_mapping_after_upload')
                for group in groups
                for action in group['source_mapping_actions']
            ),
            'source_mappings_unchanged': sum(
                action['action'] == 'keep_existing_mapping'
                for group in groups
                for action in group['source_mapping_actions']
            ),
            'retained_existing_source_mappings': len(retained_mappings),
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', required=True, type=Path)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--player-projection', type=Path, help='private reviewed Drupal player projection')
    parser.add_argument('--player-photos-only', action='store_true', help='plan only selected player photos')
    parser.add_argument(
        '--payload-state',
        type=Path,
        help='private non-production snapshot of Payload media and file source mappings',
    )
    parser.add_argument(
        '--validate-synthetic-images',
        action='store_true',
        help='fully decode synthetic images in a worker; use only with synthetic fixtures',
    )
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    try:
        inventory = json.loads(args.inventory.read_text())
        if args.player_photos_only and not args.player_projection:
            raise ValueError('Player projection required for player-only planning')
        if args.player_projection:
            inventory = include_player_photos(inventory, json.loads(args.player_projection.read_text()), only_players=args.player_photos_only)
        report = plan_media(inventory, args.archive)
        if args.validate_synthetic_images:
            report['image_validation'] = validate_planned_images(report, args.archive)
        if args.payload_state:
            payload_state = json.loads(args.payload_state.read_text())
            report['payload_reconciliation'] = reconcile_payload_media(
                report,
                payload_state,
            )
        # Never overwrite existing migration artifacts, even on a repeated run.
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as output:
            json.dump(report, output, indent=2, sort_keys=True)
            output.write('\n')
    except FatalMediaCleanupError as error:
        print(f'{error}; stopping media planning because worker exit is unconfirmed.', file=sys.stderr)
        return 2
    except (OSError, ValueError, KeyError, TypeError, tarfile.TarError):
        print('Media planning failed; check the private inputs and output location.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
