import type { Endpoint } from 'payload';
import { isRsvpEventManagerRequest } from '../access/rsvp';
import { recoverMatchInvitations } from '../rsvp/autoInvite';

export const retryMatchInvitations: Endpoint = {
  path: '/:id/retry-invitations',
  method: 'post',
  handler: async (req) => {
    if (!(await isRsvpEventManagerRequest(req))) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const id = req.routeParams?.id;
    if (typeof id !== 'string') {
      return Response.json({ error: 'Invalid match' }, { status: 400 });
    }
    const match = await req.payload.findByID({
      collection: 'matches',
      id,
      req,
      overrideAccess: false,
      depth: 0,
    });
    if (match.rsvpSetupPending === false) {
      const existing = await req.payload.find({
        collection: 'rsvp-events',
        depth: 0,
        limit: 1,
        overrideAccess: true,
        req,
        where: { match: { equals: match.id } },
      });
      if (existing.docs.length > 0) {
        return Response.json({ ready: true });
      }
    }
    await recoverMatchInvitations({
      req,
      matchId: typeof match.id === 'number' ? match.id : Number(match.id),
    });
    return Response.json({ ready: true });
  },
};
