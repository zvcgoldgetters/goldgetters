# Role grant migration and recovery

The role-grants migration copies each user's existing role array, in order, and checks that every grant matches exactly. After cutover, `role-grants` is the sole authoritative authorization source and `users.roles` is kept in sync for admin display and pre-cutover migration compatibility.

## First administrator

Public first-user registration is disabled. After applying migrations, an authorized operator provisions the initial administrator by setting `PAYLOAD_ADMIN_EMAIL` in the operator environment and running `npm run auth:provision-first-admin`. Provisioning creates the user and administrator grant atomically, and refuses to run if any user already exists. The administrator signs in using an emailed one-time code. Provision before importing other users.

## Backfill

Before running the backfill, pause user creation, deletion and role edits, and take a verified database backup. The migration stops on invalid roles, orphan grants or existing grants that differ from their user. It never overwrites a conflicting grant. Keep current authorization in place if the migration or reconciliation fails; inspect the reported discrepancy in a non-production copy, correct the source data through the approved administrative process, and rerun after confirming the original backup. A partially completed backfill can be rerun when existing grants match the user roles.

The backfill does not support automatic rollback: it refuses rather than delete grants. If recovery is required, restore the verified pre-migration backup and check user roles and staff access before reopening writes.

## Failed grant creation after user creation

The default SQLite adapter used by the tests does not start transactions, so the user insert can persist before the grant insert fails. The first-registration request then fails, leaving the user without a grant (which fails closed with no roles after cutover).

Pre-cutover recovery (only while `users.roles` is authoritative before switching authorization to grants):

1. Pause user, role and deletion writes.
2. Confirm the failure: the expected user exists and the `role-grants` collection has no grant for that user.
3. Run `npm run role-grants:reconcile -- --backfill-from-users`. It creates only missing grants from the current user roles, verifies existing grants, and stops without writing when a grant conflicts with its user.
4. Confirm the reported `createdGrantIds`, then sign in as the recovered account and verify its roles.
5. Rerun `npm run role-grants:reconcile`; it must report no missing grants.
6. Reopen writes.

The default `npm run role-grants:reconcile` command is report-only and never copies `users.roles` into `role-grants`. It also refuses to write when any grant conflicts with its user. After cutover, do not use `--backfill-from-users`; restore a verified grant backup or recreate the user/grant through an approved administrative process.

## Orphaned grant after failed cleanup

User deletion remembers the grant, deletes the user, then deletes the grant. If cleanup fails, the user is already gone and the grant remains with a cleared user link.

An orphaned grant authorizes no one: the supported read path looks up a grant by the exact current user id and fails closed when no linked grant exists. A grant whose user link is `null`, or points at a different user, never matches.

Recovery:

1. Pause writes.
2. Run `npm run role-grants:reconcile`; it reports `orphanGrantIds` without using them.
3. Confirm every reported grant has no existing user.
4. Run `npm run role-grants:reconcile -- --remove-orphans` to delete only those confirmed orphans.
5. Rerun without the flag and confirm no orphans remain.

Never delete an orphan while its user still exists. Use the normal user-deletion flow instead.

## Authorization source and JWT role snapshot

Authorization now resolves roles from the grant collection through the `grant-roles` auth strategy; per-request authorization helpers read the same source. `users.roles` remains a mirrored, validated field for display, onboarding and recovery, but authorization never trusts it directly.

- A request without an authenticated user resolves no roles and is denied.
- A user without a readable, linked grant resolves no roles and is denied. Missing, malformed or duplicated grants fail closed.
- Grants that were orphaned by a failed cleanup never match their user and never authorize.
- JWT and user snapshots carry role values for display only; they are never the authorization source.

JWT policy: the token `roles` claim is a snapshot for client display. On every authenticated request the `grant-roles` strategy re-reads the grant and replaces the resolved roles; when no grant exists the user resolves without roles. No server access check, collection hook or field access reads `users.roles` or the token for authorization.

Revocation policy: revoking a grant must remove or expire the user's sessions. Until that happens the token still resolves to the same (possibly empty) grant roles through the strategy, and denial follows the grant. Tokens should be short-lived and refreshed through the normal session flow; forced immediate invalidation is out of scope until session revocation is implemented.

## Post-cutover recovery

Authorization now reads from `role-grants`, and the temporary `withUsersRoleWriteGuard` adapter wrapper has been removed. `npm run role-grants:reconcile` is report-only by default (and `--remove-orphans` removes only confirmed unlinked orphans). `reconcileRoleGrants` with `createMissingFromUsers` / `--backfill-from-users` must not be used as a post-cutover recovery procedure: if grants are lost or corrupted after cutover, restore from a verified grant backup. Note that `payload.config.ts` and `Users` still keep `users.roles` projected from `role-grants` on read and synced on admin role edits; Turso and persistent-environment migration/recovery rehearsal remain to be verified before release.

Login requests use the Vercel-provided client IP header only on Vercel; without a trusted client IP all requests share a conservative rate-limit bucket. Expired codes and request records are removed opportunistically during later login requests. Sessions have a fixed expiry: token refresh is disabled and users sign in again after expiry. Production startup validates required SMTP configuration; an authorized preview sign-in is still required to prove mail delivery.
