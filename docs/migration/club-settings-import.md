# Reviewed club settings import

The club settings singleton is populated from a private, explicitly reviewed
projection, not inferred from Drupal. Import the selected teams, seasons,
leagues and venues first and verify their `source-records` mappings. PR #217
provides reference extraction; it is not required once those mappings exist.
Do not put private values, paths or source IDs in the repository or logs.

## Fill in the example

Copy the fictional [example file](../../scripts/migration/examples/club-settings.example.json)
to a private directory **outside the repository**, then edit the copy. For
example, after setting `PRIVATE_DIR` to an existing private directory:

```sh
umask 077
cp -n scripts/migration/examples/club-settings.example.json "$PRIVATE_DIR/club-settings.json"
```

All names, contact details and IDs in the example are fictional. Replace them
with reviewed values, or remove any field you do not want to change. Omitted
fields are preserved; null, empty strings and clearing fields are unsupported.
At least one field or relationship must remain. `clubName`, `contactEmail`,
`contactPhone` and `timezone` are optional non-empty strings under `data`.
Under `references`, each optional relationship needs both `source_type` and
`source_id` as strings. Remove a whole relationship to leave it untouched.

Use the reviewed private extraction output for the selected records: find each
record's `source_type` and `source_id` in `teams.json`, `seasons.json`,
`leagues.json` or `venues.json`. For #217's extractor these source types are
respectively `team`, `season`, `league` and `venue`; use the values actually
imported. Confirm an administrator has verified the corresponding entries in
Payload's `source-records` point to the intended existing records. These are
Drupal source IDs, not Payload record IDs. Import those reference records and
mappings first. Never commit or share the filled file, source IDs, private
paths, manifest, config or audit reports in the repository or public logs.

## Prepare a manifest and config

Set `EXPORTED_AT` to the reviewed export timestamp in ISO UTC format, for
example `2026-01-01T00:00:00Z` (fictional). The command below creates a new
private manifest from the exact bytes of the filled copy and prints its digest.
It refuses to overwrite an existing manifest. Recreate and re-review the
manifest if the filled file changes.

```sh
python3 - "$PRIVATE_DIR/club-settings.json" "$PRIVATE_DIR/manifest.json" "$EXPORTED_AT" <<'PYCODE'
import hashlib, json, os, sys
from pathlib import Path
projection = Path(sys.argv[1]).resolve(strict=True)
content = projection.read_bytes()
manifest = {"schema_version": 1, "exported_at": sys.argv[3], "artifacts": [
    {"path": str(projection), "size": len(content), "sha256": hashlib.sha256(content).hexdigest()}
]}
raw = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
fd = os.open(sys.argv[2], os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "wb") as output:
    output.write(raw)
print("sha256:" + hashlib.sha256(raw).hexdigest())
PYCODE
```

Independently review the projection, timestamp, manifest path, size, checksum
and printed manifest digest. Retain the reviewed digest privately. Compute the
SHA-256 of the **exact effective non-production database URI**, without printing
its value; for an explicitly set `DATABASE_URI` with no surrounding whitespace:

```sh
printf '%s' "$DATABASE_URI" | sha256sum
```

Create `import-config.json` in the same private directory, replacing every
placeholder below. `manifest_id` includes the `sha256:` prefix; `target_sha256`
is only the 64-character digest. Use absolute paths and the independently
verified target environment (`local`, `development`, or `staging`). This is a
format example, not a ready-to-run config:

```json
{
  "schema_version": 1,
  "environment": "local",
  "manifest_path": "/private/replace/manifest.json",
  "manifest_id": "sha256:<reviewed-manifest-digest>",
  "projection_path": "/private/replace/club-settings.json",
  "target_sha256": "<verified-target-uri-digest>"
}
```

Independently provision `CLUB_SETTINGS_AUDIT_DIR` as an absolute path to an
existing, trusted private directory separate from the import input. The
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
`PAYLOAD_IMPORT_TRANSACTIONS=true` are required. For example, an operator
who has independently verified the local target can provision these in a
trusted shell or secret manager (replace the digest and use the separately
provisioned private audit directory):

```sh
export CLUB_SETTINGS_AUDIT_DIR="$PRIVATE_AUDIT_DIR"
export CLUB_SETTINGS_APPROVED_ENVIRONMENT=local
export CLUB_SETTINGS_APPROVED_TARGET_SHA256='<independently-reviewed-uri-digest>'
```

With those approvals and the non-production `DATABASE_URI` and
`PAYLOAD_SECRET` already set, run the dry run from the repository root:

```sh
PAYLOAD_MIGRATING=true PAYLOAD_IMPORT_TRANSACTIONS=true npx payload run scripts/migration/import-club-settings.ts "$PRIVATE_DIR/import-config.json"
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
