# Migration roadmap and task backlog

## M0 - Project setup and migration contract

- Create GitHub milestones, labels, and issues from this backlog.
- Keep migration decisions and generated inventories in `docs/migration/`.
- Define the source export format, export timestamp, target environment, and importer configuration format.
- Define the policy for sensitive data, local files, secrets, and generated artifacts.
- Define rollback, backup, and recovery ownership before production work begins. See [Backup, rollback, and recovery plan](backup-and-rollback.md).

## M1 - Source inventory

- Validate the SQL/files exports and record checksums and export timestamps.
- Extract relevant Drupal tables and field definitions.
- Create content-type and field mapping.
- Decode Views and classify page, block, feed, calendar, member, and admin displays.
- Inventory block placement, menus, permissions, custom PHP, and module callbacks.
- Build URL and redirect manifest.
- Inventory media and referenced files.
- Inventory RSVP, custom PHP, and dynamic routes.
- Identify all foreign-key-like references and expected orphan records.
- Document exclusions, assumptions, and unresolved references.

## M2 - Payload domain model

- Create collections for users, players, teams, venues, leagues, seasons, matches, reports, previews, news, albums, media, and bookings. RSVP events and responses are deferred to M8.
- Create `club-settings` Global.
- Add source ID fields and import metadata.
- Model match event records for goals, assists, yellow cards, and red cards.
- Model current player roster status and player/user separation.
- Add roles, access control, drafts, relationships, validation, and migrations.
- Model legacy aliases and redirects where they belong in Payload.
- Generate and verify Payload types.

## M3 - Repeatable importer

- Add importer command and configuration.
- Add dry-run and reconciliation reports.
- Add source-to-target mapping tables and import run records.
- Import reference entities.
- Import content entities.
- Import match events and verify goal, assist, card, appearance, and statistics relationships.
- Import finance.
- Import the approved historical RSVP `yes`-response projection into `Matches.appearances`; do not import the deferred interactive RSVP workflow.
- Add incremental watermark handling.
- Add retry, resumability, rate limiting, and failure isolation.
- Add importer unit/integration tests using a sanitized fixture export.

## M4 - Infrastructure and media

- Configure S3 through environment variables.
- Upload and deduplicate referenced media.
- Configure image sizes and public/private access.
- Configure SMTP through environment variables for the launch contact form and Payload password-reset email to imported accounts.
- Add environment validation and backups.
- Verify launch contact-form and password-reset delivery, transport security, privacy-safe failure handling, and monitoring; repository adapter wiring is not evidence that runtime SMTP is configured or verified.
- Configure deployment, database migrations, scheduled jobs, and monitoring.

## M5 - Public frontend

- Connect news route.
- Build team page with core/reserve player lists.
- Build matches and match detail pages.
- Build photo albums.
- Build statistics from Payload data.
- Build private finance/admin workflows where required.
- Rebuild only selected useful custom pages.

## M6 - URLs and SEO

- Generate legacy URL manifest.
- Implement canonical slugs and aliases.
- Add redirects from important Drupal paths.
- Add dynamic metadata.
- Add route coverage and broken-link checks.
- Validate query-string routes, contextual View routes, feeds, and pagination URLs.
- Generate sitemap and robots configuration for the new site.

## M7 - Validation and cutover

- Compare record counts and relationships.
- Validate media and URLs.
- Test roles and private data.
- Validate the historical `Matches.appearances` projection and its reconciliation under #234; RSVP tokens and workflow behavior remain M8.
- Test importer reruns, incremental imports, retries, and failure recovery.
- Run focused and full automated tests, including route and accessibility checks.
- Perform delta and final imports.
- Reconcile post-freeze changes and manually review unresolved records.
- Switch traffic and keep Drupal read-only for rollback.
- Monitor errors, email delivery, redirects, and data integrity after launch.

## M8 - Post-launch

- Implement RSVP and team-event collections (#85).
- Build the player RSVP experience and secure invitation-link response flow (#98).
- Build the organizer RSVP dashboard and invite, reminder, cancellation, and rescheduling workflows (#99).
- Decide whether opening RSVPs sends email and how public confirmed attendance is displayed (#204).
- Add RSVP invitation, response, cancellation, rescheduling, and reminder templates, approved recipient rules, trusted response URLs, scoped/expiring tokens, safe delivery logging, and retry/monitoring behavior (#204; PR #262 is preparatory only and sends no email).
- Add RSVP route, token, notification, privacy, and authorization tests. Keep responses and private comments restricted.
