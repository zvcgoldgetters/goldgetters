import type { Access, AccessResult, FieldAccess, Where } from 'payload';
import { extractRelationId, hasAnyRole, hasRole, userRoles } from './roles';

type AccessArgs = Parameters<Access>[0];

type RoleBearingUser =
  | {
      id?: number | string;
      roles?: unknown;
    }
  | null
  | undefined;

export type UserRsvpScope = {
  guestListVisibleEventIds: ReadonlySet<number | string>;
  invitedEventIds: ReadonlySet<number | string>;
  managedEventIds: ReadonlySet<number | string>;
};

type FindCapablePayload = {
  find?: (args: {
    collection: 'rsvp-events' | 'rsvp-responses';
    depth: 0;
    overrideAccess: true;
    pagination: false;
    req: AccessArgs['req'];
    where: Where;
  }) => Promise<{ docs?: unknown[] }>;
};

const emptyResultId = 0;
const rsvpScopeCache = new WeakMap<object, Promise<UserRsvpScope>>();

function createEmptyRsvpScope(): UserRsvpScope {
  return {
    guestListVisibleEventIds: new Set<number | string>(),
    invitedEventIds: new Set<number | string>(),
    managedEventIds: new Set<number | string>(),
  };
}

function getAuthorizedUser(user: unknown): {
  id: number | string;
  roles: unknown;
} | null {
  const candidate = user as RoleBearingUser;
  if (!candidate || !hasAnyRole(candidate, userRoles)) {
    return null;
  }

  if (candidate.id === undefined) {
    return null;
  }

  return { id: candidate.id, roles: candidate.roles };
}

function isDefinedId(
  value: number | string | undefined,
): value is number | string {
  return value !== undefined;
}

async function resolveUserRsvpScope(
  req: AccessArgs['req'],
  userId: number | string,
  payloadWithFind: NonNullable<FindCapablePayload['find']>,
): Promise<UserRsvpScope> {
  const managedResult = await payloadWithFind({
    collection: 'rsvp-events',
    depth: 0,
    overrideAccess: true,
    pagination: false,
    req,
    where: {
      organizers: { in: [userId] },
    },
  });

  const managedEventIds = new Set(
    (managedResult.docs ?? [])
      .map((rawDoc) =>
        extractRelationId((rawDoc as { id?: unknown } | null)?.id),
      )
      .filter(isDefinedId),
  );

  const invitedResult = await payloadWithFind({
    collection: 'rsvp-responses',
    depth: 0,
    overrideAccess: true,
    pagination: false,
    req,
    where: {
      user: { equals: userId },
    },
  });

  const rawInvitedEventIds = new Set(
    (invitedResult.docs ?? [])
      .map((rawDoc) =>
        extractRelationId(
          (rawDoc as { rsvpEvent?: unknown } | null)?.rsvpEvent,
        ),
      )
      .filter(isDefinedId),
  );

  if (rawInvitedEventIds.size === 0) {
    return {
      guestListVisibleEventIds: new Set<number | string>(),
      invitedEventIds: new Set<number | string>(),
      managedEventIds,
    };
  }

  const invitedEventsResult = await payloadWithFind({
    collection: 'rsvp-events',
    depth: 0,
    overrideAccess: true,
    pagination: false,
    req,
    where: {
      and: [
        { id: { in: [...rawInvitedEventIds] } },
        { invitationStatus: { equals: 'sent' } },
      ],
    },
  });

  const invitedEventDocs = invitedEventsResult.docs ?? [];
  const invitedEventIds = new Set(
    invitedEventDocs
      .map((rawDoc) =>
        extractRelationId((rawDoc as { id?: unknown } | null)?.id),
      )
      .filter(isDefinedId),
  );
  const guestListVisibleEventIds = new Set(
    invitedEventDocs
      .filter(
        (rawDoc) =>
          (rawDoc as { guestListVisibility?: unknown } | null)
            ?.guestListVisibility === 'invitees',
      )
      .map((rawDoc) =>
        extractRelationId((rawDoc as { id?: unknown } | null)?.id),
      )
      .filter(isDefinedId),
  );

  return {
    guestListVisibleEventIds,
    invitedEventIds,
    managedEventIds,
  };
}

/**
 * Resolves and caches the authenticated user's organizer and sent-event RSVP
 * scopes for the lifetime of the request.
 */
export async function getUserRsvpScope(
  req: AccessArgs['req'],
): Promise<UserRsvpScope> {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return createEmptyRsvpScope();
  }

  const cached = rsvpScopeCache.get(req);
  if (cached) {
    return cached;
  }

  const payloadWithFind = (req.payload as FindCapablePayload | undefined)?.find;
  if (typeof payloadWithFind !== 'function') {
    return createEmptyRsvpScope();
  }

  const scopePromise = resolveUserRsvpScope(
    req,
    user.id,
    payloadWithFind.bind(req.payload),
  );
  rsvpScopeCache.set(req, scopePromise);

  return scopePromise;
}

/**
 * Checks whether the given user has management authority over an RSVP event
 * via club roles (`administrator`, `team-manager`) or per-event `organizers`.
 */
export function isRsvpEventManager(
  user: RoleBearingUser,
  rsvpEventDoc:
    Record<string, unknown> | { organizers?: unknown } | null | undefined,
): boolean {
  const authorizedUser = getAuthorizedUser(user);
  if (!authorizedUser) {
    return false;
  }

  if (hasAnyRole(authorizedUser, ['administrator', 'team-manager'])) {
    return true;
  }

  const organizers = rsvpEventDoc?.organizers;
  return (
    Array.isArray(organizers) &&
    organizers.some((item) => extractRelationId(item) === authorizedUser.id)
  );
}

export const allowRsvpEventsRead: Access = ({ req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  return getUserRsvpScope(req).then((scope): AccessResult => {
    const allowedIds = [
      ...new Set([...scope.managedEventIds, ...scope.invitedEventIds]),
    ];

    if (allowedIds.length > 0) {
      return { id: { in: allowedIds } };
    }

    if (hasRole(user, 'member')) {
      return { id: { equals: emptyResultId } };
    }

    return false;
  });
};

export const allowRsvpEventsUpdate: Access = ({ req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  return getUserRsvpScope(req).then((scope): AccessResult => {
    if (scope.managedEventIds.size > 0) {
      return { id: { in: [...scope.managedEventIds] } };
    }

    return false;
  });
};

export const allowRsvpResponsesRead: Access = ({ req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  return getUserRsvpScope(req).then((scope): AccessResult => {
    const managedAndVisibleIds = [
      ...new Set([...scope.managedEventIds, ...scope.guestListVisibleEventIds]),
    ];
    const branches: Where[] = [
      ...(scope.invitedEventIds.size > 0
        ? [
            {
              and: [
                { user: { equals: user.id } },
                { rsvpEvent: { in: [...scope.invitedEventIds] } },
              ],
            },
          ]
        : []),
      ...(managedAndVisibleIds.length > 0
        ? [{ rsvpEvent: { in: managedAndVisibleIds } }]
        : []),
    ];

    if (branches.length === 1) {
      return branches[0];
    }

    if (branches.length > 1) {
      return { or: branches };
    }

    if (hasRole(user, 'member')) {
      return { id: { equals: emptyResultId } };
    }

    return false;
  });
};

export const allowRsvpResponsesCreate: Access = ({ data, req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  const eventId = extractRelationId(
    (data as { rsvpEvent?: unknown } | undefined)?.rsvpEvent,
  );
  if (eventId === undefined) {
    return false;
  }

  return getUserRsvpScope(req).then((scope) =>
    scope.managedEventIds.has(eventId),
  );
};

export const allowRsvpResponsesUpdate: Access = ({ req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  return getUserRsvpScope(req).then((scope): AccessResult => {
    const branches: Where[] = [
      ...(scope.invitedEventIds.size > 0
        ? [
            {
              and: [
                { user: { equals: user.id } },
                { rsvpEvent: { in: [...scope.invitedEventIds] } },
              ],
            },
          ]
        : []),
      ...(scope.managedEventIds.size > 0
        ? [{ rsvpEvent: { in: [...scope.managedEventIds] } }]
        : []),
    ];

    if (branches.length === 1) {
      return branches[0];
    }

    if (branches.length > 1) {
      return { or: branches };
    }

    return false;
  });
};

export const allowRsvpResponsesDelete: Access = ({ req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  return getUserRsvpScope(req).then((scope): AccessResult => {
    if (scope.managedEventIds.size > 0) {
      return { rsvpEvent: { in: [...scope.managedEventIds] } };
    }

    return false;
  });
};

export const isRsvpManagerForResponseField: FieldAccess = ({
  data,
  doc,
  req,
  siblingData,
}) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  const docEventId = extractRelationId(
    (doc as { rsvpEvent?: unknown } | undefined)?.rsvpEvent,
  );
  const submittedEventId =
    extractRelationId(
      (siblingData as { rsvpEvent?: unknown } | undefined)?.rsvpEvent,
    ) ??
    extractRelationId((data as { rsvpEvent?: unknown } | undefined)?.rsvpEvent);

  if (
    docEventId !== undefined &&
    submittedEventId !== undefined &&
    submittedEventId !== docEventId
  ) {
    return false;
  }

  const eventId = docEventId ?? submittedEventId;
  if (eventId === undefined) {
    return false;
  }

  return getUserRsvpScope(req).then((scope) =>
    scope.managedEventIds.has(eventId),
  );
};

export const isRsvpInviteeOrManagerField: FieldAccess = ({ doc, req }) => {
  const user = getAuthorizedUser(req.user);
  if (!user) {
    return false;
  }

  if (hasAnyRole(user, ['administrator', 'team-manager'])) {
    return true;
  }

  if (!doc) {
    return false;
  }

  const inviteeUserId = extractRelationId((doc as { user?: unknown }).user);
  if (inviteeUserId !== undefined && inviteeUserId === user.id) {
    return true;
  }

  const eventId = extractRelationId((doc as { rsvpEvent?: unknown }).rsvpEvent);
  if (eventId === undefined) {
    return false;
  }

  return getUserRsvpScope(req).then((scope) =>
    scope.managedEventIds.has(eventId),
  );
};
