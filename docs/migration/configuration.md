# Migration configuration and security contract

## Payload foundation (local, development, and staging)

The Payload importer accepts a private manifest and configuration. It
currently supports `teams`, `venues`, `leagues`, `seasons`, `players`, `users`, `matches`, and `bookings`. A separate `match-appearances` input adds reviewed appearance references to existing mapped matches without re-importing or overwriting their other fields. Supported
source relationships are `teams.league` to `leagues`, `seasons.teams` to `teams`, `players.team` to
`teams`, and `matches.{season,league,homeTeam,awayTeam,venue}` to their respective reference collections. Player data accepts `name`, `status`, and `shirtNumber` (a
non-negative integer or null). Set `data.team` to null to clear a player team;
omit both `data.team` and the team reference to preserve it. A team reference
assigns the team and must not be combined with `data.team: null`. User accounts and `Players.user` links use the reviewed `drupal-users` projection documented below. Other entities and
relationships require their own importer work. Each ordinary record must include
`source_type`, `source_id`, and `data` with a `name` (except matches, bookings, and the relationship-only appearance input). Optional `references`
entries use `field`, `source_type`, `source_id`, and `target_collection`.
Paths must match checksum-verified artifacts; duplicate source identities are
rejected. Except for the explicit player team clear, relationship values cannot
be supplied directly in `data`; use supported source references. Process dependencies before their dependants.

## Historical finance and appearance projection

Run `scripts/migration/extract_drupal_finance_attendance.py` against a private
SQL dump to create booking and RSVP appearance JSON artifacts plus a non-PII
aggregate report. The output directories must be private (permissions `0700`
or stricter); each newly created file uses `0600` and existing outputs are
never overwritten. The extractor reads only required node, finance field, RSVP
event, and invite columns. It excludes booking notes, RSVP comments, guest
names, emails, tokens, and other free text.

```bash
python3 scripts/migration/extract_drupal_finance_attendance.py \
  --sql /private/source/mysql.sql.gz \
  --booking-output /private/migration/bookings.json \
  --appearance-output /private/migration/match-appearances.json \
  --report /private/migration/finance-attendance-report.json
```

The reviewed mapping is `field_boeking_status=1` to `paid` and `0` to
`confirmed` (not yet paid). Payload has no separate unpaid state. The product
clarification is that a booking with no source date is an open future payment:
it imports with `date: null` and `status: confirmed`, even when the source
status is `1`. This mismatch is included in the private reconciliation output;
shared reports contain aggregate counts only. No date is inferred. `Inkomst`
amounts stay positive; `Uitgave` amounts become negative. Only known categories
and payment values are accepted; unknown or ambiguous schemas stop before
projection output. Booking source NIDs are preserved, with season, player, and
match references resolved through existing source mappings. Player and match
references are optional when the source has no such link. A supplied source
reference is retained through validation; if its target mapping cannot resolve,
the booking is skipped and its source/target identifiers remain in the private
`import-runs` reconciliation summary. Do not erase a supplied link to force an
import. The current product decision keeps the seven reviewed bookings with
excluded player or forfeited-match targets out of the test import until manual
reconciliation; their links remain private. Aggregate reporting only should be
shared.

`rsvp_invite.response=yes` is included as the user-approved historical
appearance proxy, not verified attendance. The extractor ignores other known
responses, rejects unknown values, and deduplicates each player's yes
responses per match. A resolved RSVP event linked to a non-match node is
classified as an intentional exclusion. Missing event, missing/unpublished
match, and missing/invalid user references are reported separately with
category counts, eligible/excluded row totals, and private source identifiers
in the mode-0600 reconciliation report. Keep that
report and generated artifacts in the private migration workspace; do not
commit or share them. Only existing Payload match mappings are updated. The
importer adds mapped players to current `appearances` without removing manually
maintained links; unresolved player links stay in reconciliation and are
retried when resuming an interrupted run. Import reference entities, player
mappings, and matches first, then the finance and `match-appearances` inputs.
Use the standard checksum manifest and dry-run-first Payload procedure above.

The source review used a months-old snapshot. Its observed booking statuses did
not include `0`; the meaning of `0` is therefore a product decision, not an
inference from that snapshot. RSVP `yes` indicates intention only. Revalidate
current mappings and reconcile the complete current export before cutover.
Generated artifacts and import-run reports contain source IDs and must remain
private; never commit them.

To extract published `leagues` (`liga`), `venues` (`zaal`), `seasons` (`seizoen`),
and `teams` (`ploeg`) from a private Drupal SQL dump into Payload-ready JSON
artifacts, run `scripts/migration/extract_drupal_reference_entities.py`. It skips
binary cache tables, decodes needed tables as strict UTF-8, excludes unpublished
nodes, and omits team contact PII (`contactEmail`, `contactPhone`) and
`seasons.teams` relationships (which require separate many-to-many reference
support).

## Reviewed Drupal user-to-player projection

The importer also accepts `drupal-user-players` as an input collection. Each
record is a **reviewed projection** of a Drupal user selected as a player,
for example `{"uid": 901, "player_name": "Example", "player_status": "reserve"}`
(the example is synthetic). Allowed properties are `uid`, `player_name`,
`player_status`, and the optional `legacy_picture_fid` (a positive safe integer
file source ID). `uid` must be a positive safe integer. The reviewed name must
be non-empty and status must be one of `active`, `reserve`, `inactive`,
or `historical`. Never include email, passwords, hashes or other user data.
`legacy_picture_fid` is only linked for active/reserve players, only into an
empty `Players.photo`, and is reported in dry runs and apply counts. The
importer maps each UID to a Payload player with source type
`drupal-user-player`, so a repeat import updates the same player. Use a
distinct source type for any future Payload account mapping.

This is not a raw Drupal SQL exporter and does not determine who is a player,
choose display names, translate source reserve/active values, infer team links,
or create accounts. To prepare the projection from a private Drupal SQL dump,
run `scripts/migration/extract_drupal_user_players.py`:

- Selects users with the Drupal `speler` role (excluding `uid <= 0`), plus any
  explicitly reviewed `--include-uids`.
- Maps `player_name` from `users.name` (failing closed if empty) and
  `player_status` from `users.status` and `field_data_field_gebruiker_reserve`:
  blocked accounts (`status != 1`) map to `historical`, active accounts with
  `reserve == 1` map to `reserve`, and other active accounts map to `active`
  (overridable via `--status-overrides`).
- Emits a non-PII `--report` listing selected/excluded UIDs, status counts, and
  `needs_review` UIDs for non-`speler` users referenced by `boeking`,
  `wedstrijd_reserve`, or `field_gebruiker_reserve`.
- Never reads or writes emails, password hashes, or session data; `Players.user`
  account linking remains deferred to auth user migration under a separate
  source namespace.

## Reviewed Drupal users and role-grants projection

The importer also accepts `drupal-users` as an input collection for active (`uid > 0`, `status = 1`) `speler` and editorial/board/admin Drupal users (excluding `supporter`-only and role-less accounts). Each record is a **reviewed projection** with `uid` (positive integer), `email`, `display_name`, `roles` (non-empty unique Payload roles), and optional `existing_user_id` (an explicit crosswalk ID for an already-bootstrapped Payload user matching that email). Never include password hashes or session data.

To prepare the projection from a private Drupal SQL dump, run `scripts/migration/extract_drupal_users.py`:

- Maps `penningmeester` → `treasurer`; `verslaggever`, `artikelschrijver`, `fotograaf` → `editor`; `organisator`, `afgevaardigde` → `team-manager` (`director` assigned via `--role-overrides`); and `speler` → `member`.
- Requires `--allow-admin-uids` for any user holding the Drupal `administrator` role (fails closed otherwise).
- Emits a private projection JSON and a non-PII `--report` (no emails, names, or hashes).

The Payload importer maps each `uid` with `sourceType: 'drupal-user'`, creates new auth users with `skipFirstUserBootstrap: true` and an unshared ephemeral random password (so users sign in via password reset), syncs `role-grants` via Payload's `Users` hooks, refuses unmapped existing emails unless `existing_user_id` is explicitly provided, and non-destructively links `Players.user` by matching `uid` (`drupal-user-player` ↔ `drupal-user`) when `Players.user` is unset—preserving any manually set `Players.user` link and reporting `linkedPlayers` and `preservedPlayerLinks`.

For both dry run and apply, the importer refuses a projection if any existing
player lacks exactly one `drupal-user-player` mapping, if any player mapping uses
another namespace, or if a player mapping points to a missing target. Start with
an empty player target or reconcile existing data separately with a verified
crosswalk; this importer does not provide a crosswalk tool. A target consisting
only of correctly mapped prior projection imports can be rerun and extended.
Generic player imports are also blocked when any `drupal-user-player` mapping
exists. The `drupal-user-player` source type is reserved for the reviewed
projection input; generic collection inputs may not use it. The importer
validates canonical positive UIDs and the player target even for internal
callers that bypass input parsing.
Do not run other player writes or other import jobs concurrently: the check is
repeated inside each record transaction, but the complete applied run is not one
transaction. A failure may leave earlier records committed and requires report
review. Never delete existing data merely to bypass this guard. Apply the same
private manifest, checksums, dry-run, audit and production-write restrictions
below.

For the Payload importer, store a private manifest JSON containing
`schema_version: 1`, `exported_at` (an ISO timestamp), and an `artifacts` array
of objects with `path`, byte `size`, and `sha256`. Calculate the SHA-256 of
the exact manifest bytes and use `sha256:<digest>` as `manifest_id` in a
separate private configuration:

```json
{
  "schema_version": 1,
  "environment": "staging",
  "manifest_path": "/private/migration/manifest.json",
  "manifest_id": "sha256:<manifest-byte-digest>",
  "collections": [{ "name": "teams", "path": "/private/migration/teams.json" }]
}
```

Retain the reviewed manifest digest independently; changing the manifest or
an artifact without updating the reviewed digest causes validation to fail.

After migrating a disposable or approved target database and setting
`DATABASE_URI` and `PAYLOAD_SECRET` through the environment, run:

```bash
PAYLOAD_MIGRATING=true PAYLOAD_IMPORT_TRANSACTIONS=true npx payload run scripts/migration/payload-import.ts /private/migration/import-config.json
```

The default is a dry run: it validates the supported records using Payload in
a transaction and rolls that transaction back. Add the positional argument
`apply` after the path to commit records. The command refuses production apply. It persists an
administrator-only `import-runs` record even for a dry run; that report can
contain source identifiers and must be treated as private. It records counts
per collection and unresolved references. A run left in `running` was interrupted and
requires reconciliation before retry. Domain writes, mappings, and per-record
progress are committed together; no missing source records are deleted.
Manifest or configuration failures happen before the database opens and are
reported by the command; they do not create an `import-runs` record.

The Python checkpoint described below is a separate preparation tool and does
not write Payload records. It uses its own configuration format below.

The importer accepts a private JSON configuration file. Keep it outside the
repository because it contains local source paths and may identify private
migration workspaces. It must not contain credentials, password hashes,
invitation tokens, or source record values.

```json
{
  "schema_version": 1,
  "environment": "staging",
  "manifest_id": "sha256:reviewed-export-manifest-id",
  "artifacts": [
    {
      "name": "normalized-users",
      "path": "/private/migration/users.json",
      "size": 1234,
      "sha256": "<64 hexadecimal characters>"
    }
  ],
  "collections": [{ "name": "users", "path": "/private/migration/users.json" }],
  "state_path": "/private/migration/state.json",
  "report_path": "/private/migration/reports/latest.json"
}
```

`environment` is one of `local`, `development`, `staging`, or `production`.
Every artifact is checked for existence, byte size, and SHA-256 before records
are read. A record must have a stable `source_id`, an optional
`updated_at`, and a `data` object. Input may be a JSON array or newline-
delimited JSON objects.

Each collection path must match an artifact in the manifest; parsing uses the
verified bytes. State and report paths must be distinct from source artifacts
and each other. An optional `references` array may contain objects with
`collection` and `source_id`. The checkpoint reports and skips records whose
references are absent from the previously saved state. This is a preliminary
check: it does not resolve or persist Payload relationships or mappings, and
referenced records must already be in the checkpoint from an earlier run.

## Running an import

From the repository root:

```bash
python3 scripts/migration/importer.py \
  --config /private/migration/import-config.json \
  --dry-run
```

A dry run never writes the state store. It reports creates, updates, unchanged
and skipped records, unresolved references, warnings, a run ID, and the
manifest ID. To apply the normalized records to the local reconciliation state
store, omit `--dry-run` after reviewing the report:

```bash
python3 scripts/migration/importer.py \
  --config /private/migration/import-config.json
```

The state store is an implementation-neutral checkpoint for the future Payload
adapter. Imports are upserts and never delete records that are absent from the
source. Production writes require a reviewed dry run and the backup/rollback
approval described in `import-runbook.md`.

### Drupal match extraction safeguards

The inspected historical Drupal export configures `field_wedstrijd_datum` with
`tz_handling=site` and UTC database storage. The extractor interprets its
naive database timestamps as UTC and emits canonical UTC timestamps; match
input requires an explicit timezone. Before staging, recheck this field's
configuration in the export being imported. Do not assume a different source
configuration also stores UTC.

The extractor rejects conflicting nonempty translated values and invalid
boolean flags. Postponed matches are marked postponed when not forfeited.
Forfeits, including matches also marked postponed, are excluded from the input
and listed by source ID and reason in `skipped_for_review` in the extraction
report. Review and reconcile these omissions before an apply; a mapping decision
is required before they can be imported. Missing boolean rows are treated as
false, consistent with the inspected legacy Views.

### Match previews

`extract_drupal_previews.py` converts published Drupal match-preview bodies with
plain text or unstyled paragraph and line-break markup into Lexical. It emits
source node IDs and references to the match and Drupal author UID. Unsupported
markup and missing source data appear in the private extraction report and are
not imported. Conflicting translations abort extraction. The Payload importer
requires both the match and the author/owner mappings; missing mappings are
reported before any preview write. Previews are created as drafts. Repeat runs
leave identical previews unchanged; a changed imported source or a manually
edited target is reported for review instead of overwriting an editor's work.
Review omissions, source configuration, and mappings using the actual staging
export before any apply. Preview source content and reports remain private.

### Match reports

`extract_drupal_reports.py` converts published Drupal match-report
(`wedstrijdverslag`) bodies with the same supported markup rules into Lexical,
emitting source node IDs and references to the match and Drupal author UID.
`wedstrijdverslag.field_blikvanger` image references are deferred until M4
media (#94) and listed in `deferred_for_review` in the private extraction
report. The Payload importer creates reports as drafts, preserves source IDs,
rolls back dry runs, and reports changed, edited, or deleted mapped targets for
review instead of overwriting or recreating them. Match-report source content
and extraction reports remain private (`0700` directory, `0600` files).

### News articles

`extract_drupal_news.py` converts published Drupal `article` nodes into
Lexical drafts for `news`, deriving unique URL-safe `slug` values from
`node.title` (disambiguated with the node ID on collision) and `publishedAt`
from `node.created`, with references to the Drupal author/owner UID.
`field_artikel_image` and `field_blikvanger` media references are deferred
until M4 media (#94) and listed in `deferred_for_review` in the private
extraction report. The Payload importer validates `slug` uniqueness within the
batch, creates articles as drafts, preserves source IDs, rolls back dry runs,
and reports changed, edited, or deleted mapped targets (`news_changed` /
`news_missing`) for review without blocking subsequent records. News source
content and extraction reports remain private (`0700` directory, `0600` files).

### Incremental, resumable, and missing-record controls

`payload-import.ts` and `runPayloadRecords` support incremental and recovery
flags after the config path (without changing the default full-run dry-run
behavior):

- `--detect-missing`: For full exports (cannot be combined with `--since` or
  `--auto-watermark`), compares existing `source-records` for the imported
  `sourceType`s against the manifest and reports disappeared Drupal records in
  `missingFromSource` and `reviews` (`missing_from_source`) without deleting
  any Payload target or mapping.
- `--since=<iso>` or `--auto-watermark`: Skips records whose `sourceUpdatedAt`
  is at or before the explicit timestamp or the latest completed non-dry-run
  `sourceTimestamp` for the same environment; records without `sourceUpdatedAt`
  are still processed.
- `--continue-on-error`, `--retries=<n>`, and `--resume=<runId>`: Isolates
  per-record failures on apply runs, retries failed record transactions up to
  `n` times, persists `processedKeys` in `import-runs.summary`, and resumes a
  failed or interrupted run for the same manifest and environment without
  re-running already-processed records.

### Private S3 media storage

S3 storage is disabled by default. To enable it in an approved environment, set
`S3_ENABLED=true`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and
`S3_SECRET_ACCESS_KEY`. `S3_ENDPOINT` is an optional HTTPS URL for an S3-compatible service;
when set, path-style requests are used. Partial or invalid configuration stops
startup. Keep the bucket private and prevent public bucket policies and direct
public object access. The approved delivery policy is application-controlled:
the application may return generated image variants only when published news
or albums reference them, or when a team logo/venue image is referenced by a
public match. Media items are not individually published, so unreferenced
media is not public. Original files remain private in all cases.
PDFs, videos, and other files continue to require access-controlled requests
unless separately approved. Do not expose a public bucket URL or make the
Payload Media collection read access public to implement this path.

Enabling the adapter switches media reads and writes to the bucket; it does not
copy existing local uploads. Inventory and copy existing uploads and verify the
files and permissions in a non-production environment before enabling it. The
migration importer handles Drupal file mapping and deduplicated media; it does
not copy existing local uploads automatically. The isolated integration test verifies application-controlled access for
referenced generated variants and denial for unreferenced media. Original files
and non-image uploads remain access-controlled. Image dimensions, crop behavior,
and output quality follow the approved image-variant policy in this guide. Never put
credentials or private export paths in the repository.
