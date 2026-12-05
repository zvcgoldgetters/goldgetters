import type { PayloadRequest } from 'payload';
import { extractRelationId } from '../access/roles';

type RsvpEventDoc = { id: number | string };

type Invocation = {
  req: PayloadRequest;
  rsvpEvent: RsvpEventDoc;
};

/**
 * Create one invitation per active player with a linked user when a new RSVP
 * event is created. Managers still decide when invitations are opened via the
 * Open RSVPs control; this only builds the response records, with response
 * 'none' and an invitedAt audit stamp.
 *
 * Players without a linked user cannot receive an invitation and are skipped.
 * They are reported through the request logger rather than silently granting
 * roles or creating unlinked responses.
 */
export async function inviteActivePlayers({
  req,
  rsvpEvent,
}: Invocation): Promise<void> {
  if (typeof rsvpEvent.id !== 'number') {
    throw new Error('RSVP event ID must be numeric.');
  }
  const rsvpEventId = rsvpEvent.id;
  const players = await req.payload.find({
    collection: 'players',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
    where: { status: { equals: 'active' } },
  });

  const existing = await req.payload.find({
    collection: 'rsvp-responses',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
    where: { rsvpEvent: { equals: rsvpEventId } },
  });
  const invitedUserIds = existing.docs
    .map((response) => extractRelationId(response.user))
    .filter((id): id is number => typeof id === 'number');

  const now = new Date().toISOString();
  await players.docs.reduce(async (previous, player) => {
    const invited = await previous;
    const rawUserId = extractRelationId(player.user);
    const userId = typeof rawUserId === 'number' ? rawUserId : undefined;
    if (userId === undefined) {
      req.payload.logger.warn(
        `RSVP auto-invite skipped player ${player.id}: no linked user account.`,
      );
      return invited;
    }
    if (invited.includes(userId)) {
      return invited;
    }

    try {
      await req.payload.create({
        collection: 'rsvp-responses',
        data: {
          invitedAt: now,
          response: 'none',
          rsvpEvent: rsvpEventId,
          user: userId,
        },
        overrideAccess: true,
        req,
      });
    } catch (error) {
      const raced = await req.payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        limit: 1,
        overrideAccess: true,
        req,
        where: {
          and: [
            { rsvpEvent: { equals: rsvpEventId } },
            { user: { equals: userId } },
          ],
        },
      });
      if (!raced.docs.length) {
        throw error;
      }
    }
    return [...invited, userId];
  }, Promise.resolve<number[]>(invitedUserIds));
}

/** Find or create the event for a match, then resume missing invitations. */
export async function recoverMatchInvitations({
  req,
  matchId,
}: {
  req: PayloadRequest;
  matchId: number;
}): Promise<void> {
  const findEvent = () =>
    req.payload.find({
      collection: 'rsvp-events',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
      where: { match: { equals: matchId } },
    });
  const events = await findEvent();
  const event =
    events.docs[0] ??
    (await req.payload
      .create({
        collection: 'rsvp-events',
        data: { match: matchId },
        overrideAccess: true,
        req,
      })
      .catch(async (error: unknown) => {
        const raced = (await findEvent()).docs[0];
        if (!raced) {
          throw error;
        }
        return raced;
      }));
  await inviteActivePlayers({ req, rsvpEvent: event });
  await req.payload.update({
    collection: 'matches',
    id: matchId,
    data: { rsvpSetupPending: false },
    overrideAccess: true,
    req,
  });
}
