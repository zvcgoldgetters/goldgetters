# Migration inventory tool

`inventory.py` reads the private Drupal SQL and files exports and writes a
non-sensitive JSON report containing:

- SHA-256 and byte size for each export;
- relevant Drupal table schemas and row counts;
- field definitions, bundle instances, and a joined content-type/field mapping;
- foreign-key-like reference candidates grouped by target;
- archive file counts, byte totals, categories, and extensions.

It does not write SQL values, credentials, password hashes, invitation tokens,
file paths, or archive contents to the report.

Generate the legacy URL manifest from the private SQL export and an optional
sanitized live crawl. The manifest is deterministic and contains paths,
provenance, expected status/access metadata, redirect flags, and migration
status; keep it outside Git with the source exports:

```bash
python3 scripts/migration/url_manifest.py \\
  --sql /path/to/mysql.sql.gz \\
  --crawl /path/to/crawl.json \\
  --output /private/path/legacy-url-manifest.json
```

The crawl JSON may be a list of objects or `{\"urls\": [...]}`. Each object
uses `path` (or `url`), optional `status`, `access_level`, and
`query_parameters` fields.

Run it from the repository root:

```bash
python3 scripts/migration/inventory.py \
  --sql /path/to/mysql.sql.gz \
  --files /path/to/goldgetters-files.tar.gz \
  --output /private/path/goldgetters-source-inventory.json
```

Keep the generated report and source exports outside Git. The inventory
parser is intentionally limited to metadata; it is not a Drupal importer.
To extract a reviewed `drupal-user-players` projection and non-PII review
report from the private SQL export:

```bash
python3 scripts/migration/extract_drupal_user_players.py \
  --sql /path/to/mysql.sql.gz \
  --output /private/migration/drupal-user-players.json \
  --report /private/migration/drupal-user-players-report.json
```

To prepare private booking and historical appearance inputs, run
`extract_drupal_finance_attendance.py`. It emits no finance notes or RSVP
personal fields, applies the reviewed paid/unpaid and RSVP-yes proxy decisions,
and fails closed on unknown values or ambiguous source schema:

```bash
python3 scripts/migration/extract_drupal_finance_attendance.py \
  --sql /path/to/mysql.sql.gz \
  --booking-output /private/migration/bookings.json \
  --appearance-output /private/migration/match-appearances.json \
  --report /private/migration/finance-attendance-report.json
```

Use a private `0700` output directory. New projection/report files are `0600`
and existing files are not overwritten. Import reference entities, players,
and matches before the finance and appearance inputs; see the
[Payload configuration contract](../../docs/migration/configuration.md).

To extract published `leagues`, `venues`, `seasons`, and `teams` (without contact
PII) from the private SQL export:

```bash
python3 scripts/migration/extract_drupal_reference_entities.py \
  --sql /path/to/mysql.sql.gz \
  --output-dir /private/migration/reference-entities \
  --report /private/migration/reference-entities-report.json
```

Plan referenced managed files from the private inventory and matching archive:

```bash
python3 scripts/migration/plan_drupal_media.py \
  --inventory /private/migration/inventory.json \
  --archive /private/migration/files.tar.gz \
  --output /private/migration/media-plan.json
```

This is a read-only dry run. It verifies the archive hash, hashes referenced
regular files and groups identical content only when source scheme and MIME type
also match. Each group retains every Drupal file ID and reference. The private
report identifies missing, ambiguous, generated, oversized or inconsistent
files and dangling references for reconciliation. It never extracts files,
modifies Payload or S3, or overwrites an existing output. Public/private source
schemes are not a decision to publish a target file. Keep the report outside
Git; it contains private archive paths and source references. This plan does
not upload media, import albums or change existing Payload objects. It keeps
each Drupal file ID (`sourceType: "file"`, `sourceId: fid`) separate from the
content group, so duplicate bytes can be planned once without dropping source
provenance.

To include the reviewed player projection, pass `--player-projection` with its
private JSON path to the planner. Pass that same projection as `--players` to
`import-drupal-media.ts`. Only active and reserve players are considered. The
import resolves both player and media by Drupal source ID, fills only empty photo
fields, and reports unresolved player and picture source IDs plus preserved
manual selections. Run a dry run first and review missing references before any
separately approved apply.
Players with photo import suppression enabled remain empty on repeat imports.
Existing empty photos predate this setting and cannot be classified automatically;
review and mark intentional clears before an authorized import. Directors can
disable suppression to permit a later import to fill the photo again.
For local file-backed SQLite only, the adapter waits up to five seconds for
writer contention. Remote libSQL/Turso endpoints reject the adapter's
`PRAGMA busy_timeout`, so this setting is disabled for remote database URIs.
The file-backed regression holds an import transaction for longer than that
wait, verifies the competing editor request reports failure, then retries the
same clear after the import finishes and checks the suppression hook prevents a
later import from restoring the photo. In a separate local Payload admin check,
the failed save showed a generic error, left the photo field visibly empty, and
disabled Save. To retry, select the same photo again, clear it again, and save;
the successful retry persisted an empty photo and enabled suppression. This is
local SQLite evidence only. Hosted Turso contention and timeout behavior have
not been verified, and the admin UI may require that manual re-selection and
clear after a failed save.
Imported player-picture media are created with an empty alt so the team page
uses the player-name fallback. Repeat imports preserve existing shared media
descriptions, including both empty and editorially supplied alt text. The team
page supplies the player's name as contextual image text without rewriting the
shared media description.
The public image delivery rules from the team page must be deployed before
expecting the linked player variants to render.
Add `--player-photos-only` to the planner to exclude unrelated media from this
follow-up; the projection remains required. Missing player references are still
reported, while unrelated dangling references are outside that scoped plan.

```bash
PAYLOAD_MIGRATING=true PAYLOAD_IMPORT_TRANSACTIONS=true node --import tsx \
  scripts/migration/import-drupal-media.ts --env local \
  --plan /private/migration/media-plan.json \
  --archive /private/migration/files.tar.gz \
  --players /private/migration/drupal-user-players.json
```

This command is a dry run. Apply is a separate operation and must follow the
approved target-specific import procedure.

For a synthetic or other non-production reconciliation, an administrator may
provide a private Payload snapshot alongside the same plan:

```bash
python3 scripts/migration/plan_drupal_media.py \
  --inventory /private/migration/inventory.json \
  --archive /private/migration/files.tar.gz \
  --payload-state /private/migration/payload-media-state.json \
  --output /private/migration/media-reconciliation.json
```

The optional JSON snapshot uses `schema_version: 1`, an `environment` of
`synthetic`, `local`, `development`, or `staging`, `media_records` containing
`id`, `mime_type`, and SHA-256 `original_sha256`, and `source_records` containing
`source_type: "file"`, `source_id`, `target_collection`, and `target_id`. The
reconciliation suggests reusing a target only when a planned Drupal file ID
already maps to a Payload media row whose original MIME type and hash match.
It proposes source-mapping additions for the other file IDs in that same
privacy-separated content group. Content matches without source provenance,
cross-scheme target sharing, unplanned source mappings on a candidate target,
duplicate or dangling mappings, and changed content go to manual review. Source
mappings absent from the current inventory are reported as retained; nothing
is deleted. The report says explicitly that it performed no writes or deletes
and continues to be created with mode `0600` without replacing an existing
file. Production snapshots are rejected.

This is a planning contract, not an actual Payload importer or upload test. On
current `main`, Payload-native responsive upload sizing is not yet verified by
this planner. The approved target configuration is widths 480/960/1600, WebP
quality 80, no crop, and no enlargement; Payload can emit same-dimension
derivatives for a small original, duplicating storage. Before any real import,
the native configuration must be reviewed/merged and the importer must enforce
source-byte, decoded-pixel/dimension, processing-time, and concurrency bounds.
The planner's 100 MiB per-source cap only limits input bytes. The unit-tested
`media_safety.py` helpers define technical defaults for source bytes, per-frame
dimensions, aggregate decoded pixels, processing time, and admission slots.
The optional synthetic planner path uses these helpers with a terminable Sharp
worker. They are not integrated into a Payload importer or upload flow. The
worker deadline starts before slot admission and bounds queue wait, stdin
transfer, and child processing after launch. Admission wait uses the smaller
of its configured queue timeout and the remaining worker deadline. Failure
cleanup gets at most one additional second to confirm the child has exited. If
the kill or wait operation fails and exit remains unconfirmed, a fatal cleanup
error stops the planner and permanently disables that slot set; the child may
still be running and operator cleanup may be required. The report never claims
that an unconfirmed worker was terminated. Archive reading/decompression,
operating-system process creation, and report writing remain outside the
interruptible boundary. A future importer must put its full preparation and
decode pipeline behind an interruptible boundary before integration is
approved.

For **synthetic fixtures only**, `plan_drupal_media.py --validate-synthetic-images`
now connects the plan to Sharp's all-frame metadata and decode path in a
separate Node process. Aggregate pixel limits apply across every frame, and the
planner rejects a file if any frame is corrupt. Image bytes travel through a
private process pipe; the worker creates no temporary files. The only persisted
artifact is the requested report, created with mode `0600` and never replaced.
Results retain every Drupal file ID in a deduplicated plan group and explicitly
report that no Payload or storage writes occurred. The worker's 256 MiB
JavaScript heap setting is not a native-memory cap; pixel and byte limits do not
prove a total process memory ceiling. Its semaphore is local to one planner
invocation and does not coordinate concurrent processes. These defaults are
unverified capacity safeguards, not an environment-tested memory or global
concurrency guarantee. If cleanup cannot confirm worker exit, no further
planner image work proceeds. Importer integration remains gated on a complete
terminable preparation/decode boundary, shared admission control, and approved
non-production capacity validation. This offline dry run does not import
Payload records, upload files, or verify a provider, privacy, or delivery.
The synthetic-fixture label records the operator's selected mode; it is not
independent proof of input provenance.

Validate the structure of a **synthetic-only** paired database/media checkpoint
manifest without contacting a provider or inspecting backup contents:

```bash
python3 scripts/migration/recovery_manifest.py /private/path/synthetic-pair.json
```

The version 1 contract requires one shared recovery-point identifier, distinct
database and media checkpoint identifiers, UTC capture times, SHA-256 fields,
application revision, schema fingerprint, migration identifiers, and a private
access policy. Its backup, pairing, provider and restore evidence must remain
`unverified`; a selected decision value is stored separately from its unverified
provider state. Unresolved decisions must be explicit. The validator rejects
unknown fields, duplicate identifiers and malformed metadata, bounds input to
5 MiB and 25,000 media entries, and prints only structural status and fixed
validation errors. It never writes the input or echoes manifest values. A
`structure_valid_only` result does not establish that either backup exists, that
the pair is consistent, that provider settings are correct, or that a restore
works. Keep real manifests and reports outside Git; the fixtures in
`test_recovery_manifest.py` contain synthetic values only.

The Python checkpoint validates private artifacts and produces a preparation
report:

```bash
python3 scripts/migration/importer.py \
  --config /private/migration/import-config.json \
  --dry-run
```

See [Migration configuration and security contract](../../docs/migration/configuration.md)
for the Payload importer, private configuration schema and apply procedure. Run its standard-library
tests with:

```bash
python3 -m unittest discover -s scripts/migration -p "test_*.py" -v
```

The planner accepts only an exact, unique match under a known root for the URI
scheme. Competing roots and unrecognized layouts are reported for manual
investigation; no archive ordering or public/private mapping is guessed.
