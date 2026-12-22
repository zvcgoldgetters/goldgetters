# Repeatable import runbook

## Principles

- Drupal is authoritative until cutover.
- Every import is safe to rerun.
- Use stable source IDs and source timestamps.
- Upsert creates and updates; it does not silently delete.
- Produce an audit report for every run.
- Keep source and target databases private.
- Require a validated export manifest before reading any source artifact.

## Preflight contract

1. Select the target environment (`local`, `development`, `staging`, or
   `production`) and load the private importer configuration.
2. Verify that every source artifact named by the configuration exists in the
   private migration workspace.
3. Recompute each artifact's byte count and SHA-256 checksum and compare it to
   the immutable export manifest. Abort on mismatch.
4. Confirm that credentials are available through the runtime environment or
   secret manager, not through the config file or source export.
5. For production, obtain a reviewed dry-run report and confirm the backup and
   rollback owner before enabling writes.

## Import phases

1. Validate source dump/archive against the export manifest and record the
   export timestamp.
2. Import reference data: users, players, teams, venues, leagues, and seasons.
3. Extract reference entities, including team-logo and venue-image `fid`s,
   from the validated private SQL export with
   `scripts/migration/extract_drupal_reference_entities.py --sql <private-sql> --output-dir <private-output>`.
   Import media first, then pass the extracted `teams.json` and `venues.json`
   to `scripts/migration/import-drupal-media.ts` with `--teams` and `--venues`.
   Review unresolved references and counts in the dry-run report before any
   approved apply. Existing editor-selected images are preserved.
4. Import matches and generic team events.
5. Import news, reports, previews, photos, sponsors, and finance.
6. Import RSVP events and responses after match/event mappings exist.
7. Resolve redirects and URL aliases.
8. Generate a reconciliation report.

## Required behavior

- `--dry-run` reports creates, updates, unchanged records, skipped records, and unresolved references.
- Incremental mode selects changed Drupal records after a stored watermark.
- Stable mappings are retained for Drupal nid, uid, fid, rid, and invitation identifiers.
- Media is deduplicated by source path and checksum.
- News and album images use Payload's native `Media.upload.imageSizes` at 480, 960, and 1600 pixels wide, with automatic height, `withoutEnlargement: true`, and WebP quality 80. Cropping and focal-point edits are disabled. Payload's native `withoutEnlargement` behavior may write a same-dimension WebP file for each configured size larger than a source; this can duplicate the same pixels and use extra storage, but it does not enlarge them. Keep the original upload and stable Drupal file ID. A Media upload hook fully decodes image bytes before Payload processes sizes, including small images for which every configured size is larger. Bound file bytes, pixel count, dimensions, and processing time when wiring importer inputs.
- The image-size schema migration runs atomically whether Payload-managed SQLite transactions are enabled or disabled. Its rollback refuses to remove derivative columns while any derivative metadata is populated, preserving both database references and stored files; resolve the derivative references before retrying rollback.
- Derivative generation does not make an object public. Keep S3 private and serve generated image variants referenced by published news/albums or by teams/venues used by public matches through the application. Original files, PDFs, videos, and other files remain access-controlled unless separately approved.
- Unresolved references are reported and retained for later repair.
- Each run records source timestamp, target environment, counts, warnings, and errors.
- Each run references the immutable manifest ID and records the importer version,
  run ID, start/finish timestamps, and dry-run status.
- A final import can optionally mark records missing from Drupal as archived after review.

## Cutover

1. Continue importing while Drupal remains active.
2. Announce a short content freeze.
3. Take a final SQL/files export.
4. Run the final delta import.
5. Run relationship, URL, permission, media, and frontend checks.
6. Switch traffic and retain Drupal read-only for rollback.

For ownership, backup evidence, the Drupal read-only procedure, rollback
triggers, and recovery checks, follow [Backup, rollback, and recovery
plan](backup-and-rollback.md).
