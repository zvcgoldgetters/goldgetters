# RSVP migration and replacement

## Legacy findings

The Drupal RSVP module is a complete attendance workflow, not merely a yes/no field. The dump contains approximately 558 RSVP events and 13,826 invitation/response rows.

Supported legacy states and behavior:

- yes, no, maybe, and no response
- comments
- total guests brought by an attendee
- secure email invitation links
- invitation and received flags
- response deadlines
- moderators
- guest-list visibility rules
- invitation, response, moderator, and cancellation emails

Guest counts for additional attendees are out of scope because the club did not use that Drupal feature. Existing source records must still be preserved.

The legacy module did not implement scheduled reminders. Its cron integration mainly associated email invitations with accounts created later.

## Payload model

### Scheduled activities and RSVP events

`matches` is the single scheduled record for friendlies, training, tournaments, cups and Liga Zemst. Its League relationship classifies the activity. Organizers enter the start date and time on the match. An RSVP event links directly to that match; no parallel team event is created.

The migration retains existing team-event rows. It stops before conversion if legacy team events or RSVP records exist and reports the table that requires reconciliation. Reconciliation must account for standalone events, schedule differences and source links without changing RSVP event IDs or response links. Guest counts remain out of scope.

`rsvp-events` stores:

- a unique `match` relationship and read-only virtual `displayTitle` derived from the match
- Management is limited to administrator and team-manager roles. Before removing any legacy organizer or Drupal moderator mapping, reconcile each person to an existing authorized role or halt for an explicit decision; never grant roles automatically. The Drupal importer must report unresolved moderator mappings and halt before applying RSVP changes.
- `allowMaybe`; signed-in users who can access the event can see only display names of yes respondents. Declines, non-responses, comments and token details stay private. The public player roster remains independent.
- System-managed `invitationSentAt` controls invitee access and responses. A manager or administrator uses Open RSVPs to set it; this records access being opened and does not send email. Reconcile status/date disagreements, missing or invalid dates before migration; never infer a sent date. Payload drafts are not enabled.
- legacy Drupal identifiers mapped via `source-records`

The current response deadline follows the match start date and time. Deleting a match removes an empty linked RSVP event; deletion is blocked while responses exist. Configurable deadlines and external invitees remain separate outstanding requirements.

### RSVP responses

One `rsvp-responses` record represents one invited `user` for one `rsvp-events` record (with composite uniqueness per `(rsvpEvent, user)`). Linking directly to `users` provides the invitation email address for secure response links and allows inviting both players (linked via `players.user`) and non-player users (such as coaches or board members). `rsvpEvent` is immutable after creation so responses cannot be moved across events. It stores:

- `rsvpEvent` relationship
- `user` relationship (`users` account of the invitee)
- `response` state (`yes`, `no`, `maybe`, `none`) and private `comment`
- `invitedAt`, `receivedAt`, and `respondedAt` system-managed read-only audit timestamps (auto-stamped by hooks or set server-side via `overrideAccess: true`)
- stable Drupal invitation identifiers mapped via `source-records` rather than stored on `rsvp-responses`
- secure revocable invitation token metadata (`tokenHash` server-only; read-only `tokenExpiresAt`, `tokenRevokedAt`, and `tokenLastUsedAt` managed server-side via `overrideAccess: true`)

## New workflow

- After saving a match, a manager starts invitation setup on the match. Setup creates invitations for active players with linked user accounts; unlinked active players are reported in the server log. Failed setup remains pending and can be retried. RSVPs remain closed until setup completes and a manager opens them. Legacy importers creating matches through the Local API must pass `context: { skipRsvpAutoInvite: true }` and reconcile their own source invitations and event links.
- Organizers can add reserve players and remove unavailable or injured players.
- Organizers review the invite list before sending invitations.
- Players can respond through secure email links without logging in.
- Authenticated users can also see their invitations in the frontend.
- Invitees see names and responses of other invitees.
- Comments are visible only to the author and organizers.
- Organizers can cancel or reschedule events and notify invitees.
- Optional deadline reminders are controlled by the organizer.
- Attendance history feeds appearance statistics.

## Player experience

Players have a member area showing their upcoming and past invitations. For each invitation they can:

- see the event details and response deadline
- see their current response
- change between yes, no, maybe, and no response when allowed
- add or change a private comment
- open the same response screen through a secure email link

## Organizer experience

Organizers and authorized delegates have an RSVP administration view for each event. It shows:

- all invited core and reserve players
- yes, maybe, no, and unanswered groups
- invitation sent/received status
- response timestamps
- remaining capacity
- private response comments
- controls to add or remove invitees
- review, send, resend, cancel, and reschedule actions
- reminder controls (the response deadline is the event start)

The organizer view is private and is not implemented as public content. It can be exposed through the Payload admin for authorized roles and through a focused frontend organizer dashboard where the workflow is easier for team use.

RSVP response means intended attendance. If exact post-game attendance is needed later, add a separate organizer-only attendance or appearance confirmation after the event rather than overwriting the historical RSVP response. Drupal had no such field, so the current model does not store it.

## Security

Invitation tokens must be cryptographically random, revocable, scoped to one response, and never expose sensitive data. All organizer actions must use explicit Payload access checks; frontend response actions must not rely on unrestricted admin access.
