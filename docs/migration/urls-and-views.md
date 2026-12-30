# Legacy URLs and Drupal Views

## URL sources in the SQL dump

There is no single exhaustive URL table. The dump contains:

- `url_alias`: 10 explicit aliases in this export
- `node`: canonical `node/{nid}` URLs
- `menu_links`: 617 navigation links
- `menu_router`: 702 registered Drupal routes, including admin/system routes
- `redirect`: 9 configured redirects
- `views_display`: View page paths, block displays, feeds, and calendar displays

Dynamic routes from custom PHP, RSVP, Views contextual arguments, query strings, and module callbacks must be recovered from code and a live-site crawl.

## Views inventory

The dump contains 83 Views and 181 displays. Important examples include news, teams, players, matches, photo albums, statistics, RSVP invitations, venues, seasons, and administration pages.

Views configurations are serialized in `views_display.display_options`. They contain useful functional specifications:

- filters and exposed filters
- fields and field formatting
- relationships
- sorting and pagination
- access rules
- page paths and menu entries
- block descriptions and display placement
- custom PHP filters or output

The migration inventory script records every View and display identity plus
the serialized option keys present, without copying option values into the
report. This gives the migration team a complete classification index while
keeping source content, paths, and other export values out of generated
artifacts. A follow-up decoder can use the private export to classify each
display into page, block, feed, calendar, member, or administration scope.

We will not recreate a generic Views engine. Each useful public View becomes a purpose-built Payload query and frontend component. Obsolete, admin-only, or redundant Views are excluded.

## URL manifest

The repeatable generator in `scripts/migration/url_manifest.py` combines the
private SQL export with an optional sanitized live-crawl JSON. It writes a
deterministic manifest and never writes SQL row values, credentials, tokens, or
crawl response bodies. Keep the generated file outside Git with the private
exports.

For crawl records, the generator stores only the URL path and query parameter
names. It drops the host, fragment, and query values so invitation tokens or
other private values cannot enter the manifest. Crawl status values must be
integer HTTP status codes from 100 through 599; status `0` is an invalid crawl
result and stops generation instead of being recorded as a route response.
Explicit crawl query-parameter entries are reduced to safe parameter names;
empty names and values are discarded. Path-matrix parameters (for example,
session identifiers after `;`) are removed as well.

SQL route sources must be local paths. Absolute external URLs and non-HTTP
schemes such as `mailto:` are skipped, so they cannot become fake local routes
or collide with local paths. Redirect destinations retain only a local Drupal
route path; query values, fragments, and path-matrix parameters are omitted,
and external destinations do not produce a target ID. Drupal Redirect
`status_code = 0` means its default status and is recorded as `301`. Other SQL
redirect statuses must be integer HTTP status codes from 100 through 599;
malformed or out-of-range values stop generation.

Create a generated `legacy-url-manifest.json` containing, for every discovered URL:

- legacy path and query parameters
- source: node, alias, View, menu, redirect, module, or crawl
- target Drupal ID where applicable
- expected status and access level
- replacement Payload route
- redirect requirement
- migration status

Build the manifest from SQL, Drupal source code, the live-site crawl, and web-server logs if available. Use it for redirect generation and route coverage tests.

## Approved launch route dispositions

- `/ploeg` and its Drupal-mounted `/drupal/ploeg` alias permanently redirect to
  `/team`; `/drupal/rss.xml` permanently
  redirects to the public `/rss.xml` feed. The E2E route checks assert a 308
  response and the final destination for both paths.
- `/nieuwsarchief` permanently redirects to `/nieuws`; the current news listing
  is the replacement for the legacy archive.
- Drupal's `/drupal?q=nieuwsarchief` alias permanently redirects to the same
  `/nieuws` listing.
- Drupal-mounted `/drupal/nieuwsarchief` permanently redirects to `/nieuws`.
- Legacy calendar feed paths `/ical/wedstrijden.ics` and
  `/calendar/ical/calendar.ics`, plus `/r/ical/calendar.ics` and its Drupal
  mounted variants `/drupal/r/ical/calendar.ics` and
  `/drupal/ical/wedstrijden.ics`, permanently redirect to
  `/wedstrijden/kalender.ics`.
- Legacy HTML calendar displays `/calendar/month`, `/calendar/week`,
  `/calendar/day`, and `/calendar/year` permanently redirect to
  `/wedstrijden`. Their Drupal-mounted variants under `/drupal/calendar/`
  follow the same disposition. The recovered `kalender_wedstrijden` View
  defines these as month, week, day, and year match calendar displays; the
  selected replacement is the current public matches listing, so old links
  remain useful without claiming to preserve the selected calendar period.
- Opponent summary statistics are shown directly on `/statistieken` when all
  seasons are selected (`#tegenstanders`), derived only from played matches with
  published team names and scores. `/statistieken/tegenstanders` and
  `/drupal/statistieken/tegenstanders` both permanently redirect (HTTP 308 via
  `next.config.ts`) to `/statistieken/all#tegenstanders`.
- Legacy Drupal player profiles at `/drupal/user/[uid]` resolve via the
  `source-records` mapping (`sourceType: 'drupal-user-player'`,
  `targetCollection: 'players'`). Public `active`, `reserve`, `historical`, and
  `inactive`
  players permanently redirect (HTTP 308) to `/team/[id]` with zero private
  fields exposed (per product decision `2026-12-30`). Unknown or invalid UIDs
  safely fall back (HTTP 307) to `/team`.
- Each adversary team has a public detail page at
  `/statistieken/tegenstanders/[slug]` (falling back to team ID when no slug is
  set), showing team name, photo, logo, website (when present), head-to-head
  statistics, and played matches against ZVC Goldgetters. No contact emails or
  phone numbers are exposed.
- Finance and member workflows use Payload Admin at launch. Additional custom
  workflows are deferred; this does not authorize public access to private
  records.

The legacy private-module source is not present in the repository, so this
disposition covers the confirmed aliases and approved launch behavior, not an
exhaustive inventory of custom PHP callbacks.
