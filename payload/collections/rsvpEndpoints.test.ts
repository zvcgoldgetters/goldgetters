import { describe, expect, it, vi } from 'vitest';
import { primeRequestRoles } from '../access/requestRoles';
import { attendingNames, openRsvps } from './rsvpEndpoints';

function request(role: string | null, visible = true) {
  const findByID = visible
    ? vi.fn().mockResolvedValue({
        id: 4,
        match: 4,
        rsvpSetupPending: false,
        invitationSentAt: null,
      })
    : vi.fn().mockRejectedValue(new Error('denied'));
  const find = vi
    .fn()
    .mockResolvedValueOnce({
      docs: [{ user: 10 }, { user: { id: 20 } }, { user: null }],
    })
    .mockResolvedValueOnce({
      docs: [
        { displayName: ' A ' },
        { displayName: 'B' },
        { displayName: null },
        { displayName: {} },
      ],
    });
  const update = vi.fn().mockResolvedValue({});
  const req = {
    user: role ? { id: 5, roles: [role] } : null,
    routeParams: { id: '4' },
    payload: { findByID, find, update },
  };
  if (role) {
    primeRequestRoles(req as never, [role as never]);
  }
  return {
    req,
    findByID,
    find,
    update,
  };
}

describe('RSVP endpoints', () => {
  it('allows only managers to open an event and stamps a server-generated date', async () => {
    const member = request('member');
    expect((await openRsvps.handler(member.req as never)).status).toBe(403);
    expect(member.update).not.toHaveBeenCalled();
    const manager = request('team-manager');
    expect((await openRsvps.handler(manager.req as never)).status).toBe(200);
    const updateArgs = manager.update.mock.calls[0][0] as {
      data: { invitationSentAt: string };
      overrideAccess: boolean;
    };
    expect(updateArgs.overrideAccess).toBe(true);
    expect(Number.isNaN(Date.parse(updateArgs.data.invitationSentAt))).toBe(
      false,
    );
  });
  it('returns only yes attendee display names after event access succeeds', async () => {
    const anonymous = request(null);
    expect((await attendingNames.handler(anonymous.req as never)).status).toBe(
      403,
    );
    const denied = request('member', false);
    expect((await attendingNames.handler(denied.req as never)).status).toBe(
      404,
    );
    expect(denied.find).not.toHaveBeenCalled();
    const allowed = request('member');
    const response = await attendingNames.handler(allowed.req as never);
    expect(await response.json()).toEqual({
      names: ['A', 'B', 'Naam niet ingesteld', 'Naam niet ingesteld'],
    });
    expect(allowed.findByID).toHaveBeenCalledWith(
      expect.objectContaining({ overrideAccess: false }),
    );
    expect(allowed.find).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          and: [
            { rsvpEvent: { equals: '4' } },
            { response: { equals: 'yes' } },
          ],
        },
      }),
    );
    expect(allowed.find).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        select: { displayName: true },
        where: { id: { in: [10, 20] } },
      }),
    );
  });
});
