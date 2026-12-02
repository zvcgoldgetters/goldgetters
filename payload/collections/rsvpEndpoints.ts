import type { Endpoint } from 'payload';
import { extractRelationId } from '../access/roles';
import { isRsvpEventManagerRequest } from '../access/rsvp';

export const openRsvps: Endpoint = {
  path: '/:id/open',
  method: 'post',
  handler: async (req) => {
    if (!(await isRsvpEventManagerRequest(req))) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const id = req.routeParams?.id;
    if (typeof id !== 'string') {
      return Response.json({ error: 'Invalid event' }, { status: 400 });
    }
    const event = await req.payload.findByID({
      collection: 'rsvp-events',
      id,
      req,
      overrideAccess: false,
      depth: 0,
    });
    const matchId = extractRelationId(event.match);
    if (matchId === undefined) {
      return Response.json({ error: 'RSVP setup incomplete' }, { status: 409 });
    }
    const match = await req.payload.findByID({
      collection: 'matches',
      id: matchId,
      req,
      overrideAccess: true,
      depth: 0,
    });
    if (match.rsvpSetupPending !== false) {
      return Response.json({ error: 'RSVP setup incomplete' }, { status: 409 });
    }
    if (!event.invitationSentAt) {
      await req.payload.update({
        collection: 'rsvp-events',
        id,
        req,
        overrideAccess: true,
        data: { invitationSentAt: new Date().toISOString() },
      });
    }
    return Response.json({ opened: true });
  },
};

export const attendingNames: Endpoint = {
  path: '/:id/attendees',
  method: 'get',
  handler: async (req) => {
    if (!req.user) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const id = req.routeParams?.id;
    if (typeof id !== 'string') {
      return Response.json({ error: 'Invalid event' }, { status: 400 });
    }
    try {
      await req.payload.findByID({
        collection: 'rsvp-events',
        id,
        req,
        overrideAccess: false,
        depth: 0,
      });
    } catch {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }
    const responses = await req.payload.find({
      collection: 'rsvp-responses',
      req,
      overrideAccess: true,
      depth: 0,
      pagination: false,
      where: {
        and: [{ rsvpEvent: { equals: id } }, { response: { equals: 'yes' } }],
      },
    });
    const ids = responses.docs.flatMap((response) => {
      const user: unknown = response.user;
      const userId =
        user !== null && typeof user === 'object' && 'id' in user
          ? user.id
          : user;
      return typeof userId === 'string' || typeof userId === 'number'
        ? [userId]
        : [];
    });
    if (!ids.length) {
      return Response.json(
        { names: [] },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const users = await req.payload.find({
      collection: 'users',
      req,
      overrideAccess: true,
      depth: 0,
      pagination: false,
      select: { displayName: true },
      where: { id: { in: ids } },
    });
    return Response.json(
      {
        names: users.docs.map(
          (user) =>
            (typeof user.displayName === 'string' && user.displayName.trim()) ||
            'Naam niet ingesteld',
        ),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  },
};
