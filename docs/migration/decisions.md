# Migration decisions

## Content and ownership

- Drupal remains authoritative during the migration period.
- Imports are incremental and upsert existing records using stable Drupal identifiers.
- Do not physically delete Payload records when a Drupal record disappears; report missing records for review.
- Retain Drupal IDs, UUIDs where available, source paths, and source timestamps in the dedicated `source-records` mapping collection rather than duplicating them onto domain collections. `source-records` enforces composite uniqueness on `(sourceType, sourceId)` so distinct Drupal record types (for example `uid`, `fid`, `nid`) keep their natural IDs without colliding across types. Persistent databases upgraded on an earlier revision receive the composite index automatically via `20261128_114500_source_records_composite_unique` (recover any previously dropped preview metadata from a backup or Drupal). Databases upgraded with the legacy `importRun` backfill tag remain rollback-compatible unless `importRun` was subsequently overwritten on colliding rows or new colliding post-upgrade rows were added, in which case rolling back requires restoring a pre-upgrade SQLite backup.
- Preserve old URLs through aliases and redirects where useful.

## Content types

| Drupal type      | Payload direction                                                           |
| ---------------- | --------------------------------------------------------------------------- |
| article          | News/articles                                                               |
| ploeg            | Teams, including historical opponents                                       |
| zaal             | Venues                                                                      |
| wedstrijd        | Own matches                                                                 |
| wedstrijdverslag | Match reports                                                               |
| voorbeschouwing  | Match previews                                                              |
| fotoalbum        | Photo albums                                                                |
| liga             | Leagues                                                                     |
| seizoen          | Seasons                                                                     |
| boeking          | Private finance transactions                                                |
| sponsor          | Sponsors                                                                    |
| blikvanger       | Import referenced images into Media; no separate collection                 |
| page             | Do not migrate as editorial content; rebuild useful custom pages explicitly |
| forum            | Exclude for now                                                             |
| klassement       | Exclude for now                                                             |
| poll             | Exclude unless useful records are found                                     |

## Exclusions

- Drupal forum content
- All 557 Drupal comments from the current export
- Klassement records and prediction/rating/chart features
- `ndmt_wedstrijd` league-wide imported matches
- Drupal revision history; each node has one revision in the dump
- Facebook, Twitter, and OAuth integrations and credentials
- Drupal Metatag tables; generate metadata from Payload fields
- Generated Drupal image styles, caches, and other derived files

## Players and users

- Users and players are separate concepts in Payload.
- Migrate active (`uid > 0`, `status = 1`) `speler` and editorial/board/admin Drupal users as Payload auth users via a reviewed private projection (`drupal-users`), excluding `supporter`-only and role-less accounts; use password resets rather than importing password hashes.
- Map Drupal roles to Payload roles: `penningmeester` → `treasurer`; `verslaggever`, `artikelschrijver`, `fotograaf` → `editor`; `organisator`, `afgevaardigde` → `team-manager` (`director` assigned explicitly); `speler` → `member`; `administrator` requires explicit per-UID allowlisting.
- Key imported accounts by Drupal `uid` (`sourceType: 'drupal-user'`), require an explicit crosswalk for already-bootstrapped Payload emails, and auto-link `Players.user` by matching Drupal `uid` (`drupal-user-player` ↔ `drupal-user`) without overwriting manually set `Players.user` links.
- Preserve inactive players because match events, goals, assists, cards, and RSVP history may reference them.
- Player `reserve` is a current status, not season history.
- The public team page displays separate core and reserve lists and only active players.
- The SQL identifies seven core players: Bjorn, Jeroen, Nick, Ken, Nils, Dieter, and Robin.
- Reserve players can be added to individual RSVP events.

## Teams

- Migrate all teams, including historical opponents.
- Store the current Goldgetters team in a `club-settings` Global rather than an `isGoldgetters` field.
- Store current season, current league, club contact details, and current team relationship in that Global.
- Migrate reviewed club settings with the private, repeatable [club settings import](club-settings-import.md) after the referenced entities have been imported.

## Finance

- Migrate the complete booking history, starting from zero.
- Keep finance data private: full management by `treasurer` and `administrator`, with read-only visibility for active linked players (`Players.user` with `status: 'active'`).
- Current Payload read access is collection-wide for an active linked player; it does not filter bookings to that player's own `player` relationship. This open-payment change leaves authorization unchanged. Do not treat bookings without a player relationship as visible to any particular member; member-specific finance access needs separate security/product scope.
- Preserve fixed categories: Lidgeld, Inschrijving, Licentie, Website, Zaalhuur, Sponsoring, Scheidsrechter, Kledij, Divers, Boete, Cadeau.
- Preserve Inkomst/Uitgave and derive a signed amount for reporting.
- Product decision for the reviewed historical import: Drupal `field_boeking_status = 1` normally maps to Payload `paid`; `0` maps to Payload `confirmed` (“not yet paid”), because Payload has no separate unpaid status. The undated open-payment exception below takes precedence over status `1`. `Inkomst` remains positive and `Uitgave` is negative. Unknown status/type/category values stop extraction for review rather than being guessed.
- Product clarification for undated bookings: a booking without a date represents a future unpaid transaction and must remain visible as an open payment. For this case, missing date takes precedence over Drupal status `1`: import it as Payload `confirmed` with `date: null`, preserve the Drupal booking source identity, and record the status/date mismatch in the private reconciliation report. Do not invent dates. The report may contain source identifiers only in its owner-restricted private review list; shared reporting uses aggregate counts only. This is a deliberate exception to the general `1 → paid` mapping, not evidence that the historical source status was corrected.
- Product clarification for booking relationships: player and match links are optional when no source link exists; leave those Payload relationships empty without a placeholder. If Drupal supplies a player or match link but its target is excluded or has no Payload source mapping, do not clear or rewrite that link to make the booking import. Skip that booking and preserve the original source relationship in the owner-restricted private reconciliation/import-run report. For the reviewed snapshot, keep the seven bookings with excluded targets out of the test import until reconciled; do not change player or forfeited-match inclusion rules by implication.
- A months-old backup was used only to inspect the source shape. Its 584 published bookings all had status `1` (so `0` was not empirically demonstrated); it contained 149 `Inkomst` and 435 `Uitgave` rows, all with positive source amounts. RSVP responses were `yes` 3,652, `no` 8,890, `maybe` 8, and `none` 1,276. The source had no actual-attendance field. These aggregates describe only that old snapshot and do not validate current production data or schema; the mapping of `0` is the user's explicit decision.
- Finance notes/free text are excluded from this first projection. Source identifiers and generated booking projections remain private; the importer preserves Drupal NIDs through `source-records`.
- Calculate balances and reports from transactions; do not migrate static charts.

## Rich text and media

- Convert article, report, and preview HTML to Lexical.
- Keep original Drupal HTML as a hidden migration backup where practical.
- Deduplicate media by Drupal file ID/path/checksum.
- Store all media in a private S3-compatible bucket; do not expose the bucket or direct object URLs publicly.
- An application-controlled delivery path may serve image assets only when a published content record or album references them. Since Media items are not individually published, the path must verify the published parent and its reference before returning bytes; unreferenced media is not public. PDFs, videos, and all other files remain access-controlled unless separately approved.
- Preserve Drupal file IDs, source paths, checksums, and references in the private manifest/reconciliation so repeated planning and import can be verified without losing source identity.
- No image transformation presets (dimensions, crop mode, or output quality) are specified in the reviewed migration documents. Agree those before implementing generated variants; do not infer them from excluded Drupal caches or generated image styles.

## RSVP release scope

- The interactive RSVP workflow is deferred to the existing M8 post-launch milestone. This includes RSVP event/response collections, member and organizer interfaces, secure invitation links and tokens, notification triggers/templates, RSVP-specific security and delivery tests, reminders, cancellation, and rescheduling. Do not treat the workflow design in [rsvp.md](rsvp.md) as launch scope.
- For launch, continue using the manually maintained `Matches.appearances` field. Import only the approved historical `yes`-response projection described below; `yes` is an attendance proxy, not verified attendance. The post-launch RSVP workflow must not block launch frontend or Payload work.

## Historical appearances

- For the agreed historical migration, RSVP response `yes` is imported to `Matches.appearances` as a proxy for attendance. This represents the user's chosen approximation and is not evidence that the player attended. `no`, `maybe`, and `none` do not create an appearance.
- RSVP invite comments, guest names, and other personal fields are excluded. Only positive player UIDs with a mapped Payload player and published `wedstrijd` nodes with an existing match mapping can be linked. Unknown RSVP response values stop extraction for review.
- The older reviewed snapshot had RSVP responses but no actual-attendance field. Its counts and mappings describe only that old snapshot. Validate a current export and reconcile unresolved player/match mappings before cutover.

## Permissions

Preserve the intent of the Drupal roles in an explicit multi-role Payload vocabulary (`administrator`, `director`, `team-manager`, `treasurer`, `editor`, `member`). `treasurer` manages finances while active linked players have read-only access; `director` handles yearly setup (`leagues`, `seasons`, `players`, `Players.user`, `club-settings`) and non-admin user onboarding; `team-manager` handles scheduling (`matches`, `team-events`, `teams`, `venues`); `editor` manages own-attributed content (`news`, `reports`, `previews`, `albums`, `media`); and `administrator` handles technical configuration (`administrator` accounts/roles, `source-records`, and cross-author editorial overrides).
