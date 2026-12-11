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
not yet upload media, import albums or reconcile with existing Payload objects.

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
