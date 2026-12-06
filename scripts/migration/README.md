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

To extract published `leagues`, `venues`, `seasons`, and `teams` (without contact
PII) from the private SQL export:

```bash
python3 scripts/migration/extract_drupal_reference_entities.py \
  --sql /path/to/mysql.sql.gz \
  --output-dir /private/migration/reference-entities \
  --report /private/migration/reference-entities-report.json
```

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
