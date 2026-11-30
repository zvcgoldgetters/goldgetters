import type { Access, FieldAccess, Where } from 'payload';
import { extractRelationId, hasAnyRole, userRoles } from './roles';

type User = { id?: number | string; roles?: unknown } | null | undefined;
const managers = ['administrator', 'team-manager'] as const;

export function isRsvpEventManager(user: User): boolean {
  return hasAnyRole(user, managers);
}

async function invitedEventIds(
  req: Parameters<Access>[0]['req'],
): Promise<(number | string)[]> {
  const user = req.user;
  if (!user || !hasAnyRole(user, userRoles)) {
    return [];
  }
  const responses = await req.payload.find({
    collection: 'rsvp-responses',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
    where: { user: { equals: user.id } },
  });
  const ids = responses.docs
    .map((response) => extractRelationId(response.rsvpEvent))
    .filter((id): id is number | string => id !== undefined);
  if (!ids.length) {
    return [];
  }
  const events = await req.payload.find({
    collection: 'rsvp-events',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
    where: {
      and: [{ id: { in: ids } }, { invitationSentAt: { exists: true } }],
    },
  });
  return events.docs.map((event) => event.id);
}

export const allowRsvpEventsRead: Access = ({ req }) => {
  if (isRsvpEventManager(req.user)) {
    return true;
  }
  if (!req.user || !hasAnyRole(req.user, userRoles)) {
    return false;
  }
  return invitedEventIds(req).then((ids) => ({
    id: { in: ids.length ? ids : [0] },
  }));
};
export const allowRsvpEventsUpdate: Access = ({ req }) =>
  isRsvpEventManager(req.user);
export const allowRsvpResponsesRead: Access = ({ req }) => {
  if (isRsvpEventManager(req.user)) {
    return true;
  }
  if (!req.user || !hasAnyRole(req.user, userRoles)) {
    return false;
  }
  const userId = req.user.id;
  return invitedEventIds(req).then((ids): Where => ({
    and: [
      { user: { equals: userId } },
      { rsvpEvent: { in: ids.length ? ids : [0] } },
    ],
  }));
};
export const allowRsvpResponsesCreate: Access = ({ req }) =>
  isRsvpEventManager(req.user);
export const allowRsvpResponsesDelete: Access = ({ req }) =>
  isRsvpEventManager(req.user);
export const allowRsvpResponsesUpdate: Access = allowRsvpResponsesRead;
export const isRsvpManagerForResponseField: FieldAccess = ({ req }) =>
  isRsvpEventManager(req.user);
export const isRsvpInviteeOrManagerField: FieldAccess = ({ doc, req }) => {
  if (isRsvpEventManager(req.user)) {
    return true;
  }
  return (
    !!req.user &&
    extractRelationId((doc as { user?: unknown } | undefined)?.user) ===
      req.user.id
  );
};
