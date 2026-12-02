import type { Endpoint } from 'payload';
import { hasAnyRole } from '../access/roles';
import { recoverMatchInvitations } from '../rsvp/autoInvite';

export const retryMatchInvitations: Endpoint = {
  path: '/:id/retry-invitations',
  method: 'post',
  handler: async (req) => {
    if (!hasAnyRole(req.user, ['administrator', 'team-manager'])) {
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
      return Response.json({ ready: true });
    }
    await recoverMatchInvitations({ req, matchId: match.id });
    return Response.json({ ready: true });
  },
};
