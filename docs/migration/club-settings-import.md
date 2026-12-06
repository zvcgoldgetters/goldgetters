# Reviewed club settings import

The club settings singleton is populated from a private, explicitly reviewed
projection, not inferred from Drupal. Import the selected teams, seasons,
leagues and venues first and verify their `source-records` mappings. PR #217
provides reference extraction; it is not required once those mappings exist.
Do not put private values, paths or source IDs in the repository or logs.

A projection may include non-empty text fields `clubName`, `contactEmail`,
`contactPhone`, and `timezone` under `data`. Relationships under `references`
are `currentTeam`, `currentSeason`, `currentLeague`, and `defaultVenue`. Each
relationship contains `source_type` and `source_id`. Omitted fields are
preserved; clearing fields is unsupported. This example is synthetic:

```json
{
  "data": { "clubName": "Example club" },
  "references": {
    "currentTeam": { "source_type": "team", "source_id": "42" }
  }
}
```

Create a private manifest containing `schema_version: 1`, the ISO `exported_at`
source timestamp, and an `artifacts` array with the projection file's `path`,
byte `size`, and lowercase `sha256`. The private configuration uses
`schema_version: 1`, `environment`, `manifest_path`, `manifest_id` (the
`sha256:` digest of the exact manifest bytes), `projection_path`,
`target_sha256`. Compute `target_sha256` from the
exact effective database URI selected by `DATABASE_URI` / `DATABASE_URL`,
without printing the URI. Keep all files and the independently reviewed digest
private. Independently provision `CLUB_SETTINGS_AUDIT_DIR` as an absolute path
to an existing, trusted private directory separate from the import input. The
importer exclusively creates a mode-0600 file named `club-settings-<runId>.json`
there before validating input. Retain the report with the reviewed manifest.
A run ID in the sanitized console message identifies a successfully recorded
report; an audit creation or finalization failure is reported separately.

An operator must independently verify the target is non-production and
provision `CLUB_SETTINGS_APPROVED_ENVIRONMENT` and
`CLUB_SETTINGS_APPROVED_TARGET_SHA256` through a trusted environment separate
from the private import configuration. The approved environment, configuration
environment and SHA-256 of the actual effective URI must all match before
Payload opens the database. A URI digest binds an exact URI, not a database's
identity or classification: aliases, symlinks, mislabelled targets, and who is
allowed to set the approved values require operator verification. Do not copy
production target identifiers or credentials into the approval environment.
`NODE_ENV=production`, `environment=production`, and
`PAYLOAD_DROP_DATABASE=true` are refused for both dry runs and applies. Because
production mode is refused, staging configured to require that mode is not
supported until separately assessed. `PAYLOAD_MIGRATING=true` and
`PAYLOAD_IMPORT_TRANSACTIONS=true` are required.

```sh
PAYLOAD_MIGRATING=true PAYLOAD_IMPORT_TRANSACTIONS=true npx payload run scripts/migration/import-club-settings.ts /private/import-config.json
```

The default dry run validates and updates inside a transaction, then rolls it
back. Add `apply` only after reviewing the report and prerequisites. For an
apply, the importer reads settings again after commit and reports failure if the
requested values are absent. An interrupted or failed commit requires inspection
and reconciliation before retry: verification cannot prove exclusivity against
concurrent writes. Unresolved, duplicate, incorrectly typed or dangling mappings
abort the entire transaction. Repeating the same projection is unchanged.

The private audit records run ID, version, timestamps, manifest ID, target
environment, mode, counts and safe failure codes; unresolved references identify
field names only. It contains neither source IDs nor field values. Before
input validation succeeds, manifest ID, source timestamp and target environment
are recorded as null; an invalid command has an unavailable (null) mode. An initial
`running` record is flushed before input validation or database initialization; a missing, malformed,
`running`, or incomplete report means reconcile the target before retrying. Do
not run other club-settings writes, mapping imports, or referenced team, season,
league or venue changes concurrently with this import and post-commit check.
Coordinate and freeze those operations throughout the rehearsal and verify the
reviewed reference mappings again when the freeze starts.
