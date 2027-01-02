# Goldgetters Drupal to Payload migration

This directory is the durable record of the Drupal 7 to Payload migration. GitHub issues track execution; these documents capture the decisions, mappings, exclusions, and operating procedures.

## Current scope

- Drupal 7 remains the source of truth until launch.
- Payload imports must be repeatable because the Drupal site is still active.
- Payload is the eventual source of truth after cutover.
- The new public frontend uses the current Goldgetters design, not the Drupal theme.
- Media will be stored in private S3-compatible storage. The application may deliver generated image variants referenced by published news/albums or by teams and venues used by public matches; original files and other file types remain access-controlled unless separately approved.
- The full RSVP workflow for matches, training sessions, and tournaments is post-launch (M8). During launch, use the manual `Matches.appearances` field and import only the approved historical `yes`-response projection into appearances; see [historical appearances](decisions.md#historical-appearances).
- Klassement, forum, comments, league-wide imported matches, and advanced prediction features are deferred.

## Source material

- Drupal SQL export: private migration input, filename `mysql.sql.gz`
- Drupal files archive: private migration input, filename `goldgetters-files.tar.gz`
- Drupal function library: private source repository `goldgetters-drupal-function-library`
- Drupal RSVP module: private source repository `goldgetters-drupal-rsvp`
- Legacy website: https://goldgetters.be/

Local paths and credentials are intentionally excluded from this documentation.

## Milestones

1. Source inventory
2. Payload domain model
3. Repeatable importer
4. Infrastructure and media
5. Public frontend
6. URLs and SEO
7. Validation and cutover

See the linked documents in this directory for the detailed backlog and decisions.

- [Source inventory snapshot](source-inventory.md)
- [Generated content and field mapping](content-field-mapping.md)
- [Migration configuration and security contract](configuration.md)
- [Export manifest template](export-manifest.example.json)
- [Migration decisions](decisions.md)
- [Roles and access policy](roles-and-access.md)
- [RSVP design](rsvp.md)
- [RSVP, custom PHP, and dynamic route inventory](rsvp-custom-php-inventory.md)
- [URLs and Views](urls-and-views.md)
- [Repeatable import runbook](import-runbook.md)
- [Backup, rollback, and recovery plan](backup-and-rollback.md)
- [Selectable Cloudflare Workers deployment](cloudflare-workers-deployment.md)
- [Roadmap and task backlog](roadmap.md)
