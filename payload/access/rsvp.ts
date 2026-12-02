import type { Access, FieldAccess, PayloadRequest, Where } from 'payload';
import { resolveRequestRoles } from './requestRoles';
import { extractRelationId, hasAnyRole, userRoles } from './roles';
import { isValidCompleteTimestamp } from '../rsvp/timestamps';

type User = { id?: number | string; roles?: unknown } | null | undefined;
const managers = ['administrator', 'team-manager'] as const;

export function isRsvpEventManager(user: User): boolean {
  return hasAnyRole(user, managers);
}

export async function isRsvpEventManagerRequest(
  req: PayloadRequest | undefined,
): Promise<boolean> {
  const roles = (await resolveRequestRoles(req)) ?? [];
  return roles.some((role) =>
    managers.includes(role as (typeof managers)[number]),
  );
}

async function hasAnyAssignedGrantRole(
  req: PayloadRequest | undefined,
): Promise<boolean> {
  const roles = (await resolveRequestRoles(req)) ?? [];
  return roles.some((role) => userRoles.includes(role));
}

async function invitedEventIds(
  req: Parameters<Access>[0]['req'],
): Promise<(number | string)[]> {
  const user = req.user;
  if (!user || !(await hasAnyAssignedGrantRole(req))) {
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
  // A legacy time-only value such as '12:34' passes SQLite's datetime() but is
  // not a usable sent date. Treat it exactly as reply validation does: not
  // opened, so invitees cannot reply to an event they cannot answer.
  return events.docs
    .filter((event) => isValidCompleteTimestamp(event.invitationSentAt))
    .map((event) => event.id);
}

export const allowRsvpEventsRead: Access = async ({ req }) => {
  if (await isRsvpEventManagerRequest(req)) {
    return true;
  }
  if (!req.user || !(await hasAnyAssignedGrantRole(req))) {
    return false;
  }
  const ids = await invitedEventIds(req);
  return {
    id: { in: ids.length ? ids : [0] },
  };
};
export const allowRsvpEventsUpdate: Access = ({ req }) =>
  isRsvpEventManagerRequest(req);
export const allowRsvpResponsesRead: Access = async ({ req }) => {
  if (await isRsvpEventManagerRequest(req)) {
    return true;
  }
  if (!req.user || !(await hasAnyAssignedGrantRole(req))) {
    return false;
  }
  const userId = req.user.id;
  const ids = await invitedEventIds(req);
  const conditions: Where[] = [
    { user: { equals: userId } },
    { rsvpEvent: { in: ids.length ? ids : [0] } },
  ];
  return {
    and: conditions,
  };
};
export const allowRsvpResponsesCreate: Access = ({ req }) =>
  isRsvpEventManagerRequest(req);
export const allowRsvpResponsesDelete: Access = ({ req }) =>
  isRsvpEventManagerRequest(req);
export const allowRsvpResponsesUpdate: Access = allowRsvpResponsesRead;
export const isRsvpManagerForResponseField: FieldAccess = ({ req }) =>
  isRsvpEventManagerRequest(req);
export const isRsvpInviteeOrManagerField: FieldAccess = async ({
  doc,
  req,
}) => {
  if (await isRsvpEventManagerRequest(req)) {
    return true;
  }
  return (
    !!req.user &&
    extractRelationId((doc as { user?: unknown } | undefined)?.user) ===
      req.user.id
  );
};
