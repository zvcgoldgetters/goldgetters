import { describe, expect, it } from 'vitest';
import { denyAll, isAdministrator } from '../access/roles';
import { Albums } from './Albums';
import { Bookings } from './Bookings';
import { ImportRuns } from './ImportRuns';
import { Leagues } from './Leagues';
import { Matches } from './Matches';
import { Media } from './Media';
import { News } from './News';
import { Players } from './Players';
import { Previews } from './Previews';
import { Reports } from './Reports';
import { RoleGrants } from './RoleGrants';
import { Seasons } from './Seasons';
import { SourceRecords } from './SourceRecords';
import { TeamEvents } from './TeamEvents';
import { Teams } from './Teams';
import { Users } from './Users';
import { Venues } from './Venues';
import { ADMIN_GROUPS } from './admin-groups';

const collections = [
  News,
  Reports,
  Previews,
  Albums,
  Players,
  Teams,
  Venues,
  Leagues,
  Seasons,
  Matches,
  TeamEvents,
  Media,
  Bookings,
  Users,
  RoleGrants,
  SourceRecords,
  ImportRuns,
];

describe('Payload admin sidebar groups', () => {
  it('centralizes the sidebar group labels', () => {
    expect(ADMIN_GROUPS).toEqual({
      content: 'Inhoud',
      clubCompetition: 'Club / Competitie',
      media: 'Media',
      finance: 'Financiën',
      systemMigration: 'Systeem / Migratie',
    });
  });

  it('places every collection in an editor-friendly group', () => {
    expect(
      Object.fromEntries(
        collections.map(({ slug, admin }) => [slug, admin?.group]),
      ),
    ).toEqual({
      news: ADMIN_GROUPS.content,
      reports: ADMIN_GROUPS.content,
      previews: ADMIN_GROUPS.content,
      albums: ADMIN_GROUPS.content,
      players: ADMIN_GROUPS.clubCompetition,
      teams: ADMIN_GROUPS.clubCompetition,
      venues: ADMIN_GROUPS.clubCompetition,
      leagues: ADMIN_GROUPS.clubCompetition,
      seasons: ADMIN_GROUPS.clubCompetition,
      matches: ADMIN_GROUPS.clubCompetition,
      'team-events': ADMIN_GROUPS.clubCompetition,
      media: ADMIN_GROUPS.media,
      bookings: ADMIN_GROUPS.finance,
      users: ADMIN_GROUPS.systemMigration,
      'role-grants': ADMIN_GROUPS.systemMigration,
      'source-records': ADMIN_GROUPS.systemMigration,
      'import-runs': ADMIN_GROUPS.systemMigration,
    });
  });

  it('keeps internal collection visibility and data access restricted', () => {
    expect(RoleGrants.admin?.hidden).toBe(true);
    [SourceRecords, ImportRuns].forEach(({ admin }) => {
      const hidden = admin?.hidden;
      expect(hidden).toBeTypeOf('function');
      if (typeof hidden !== 'function') {
        return;
      }

      expect(
        hidden({
          user: { id: 1, collection: 'users', roles: ['administrator'] },
        }),
      ).toBe(false);
      expect(
        hidden({ user: { id: 2, collection: 'users', roles: ['member'] } }),
      ).toBe(true);
    });

    expect(RoleGrants.access).toMatchObject({
      create: denyAll,
      read: denyAll,
      update: denyAll,
      delete: denyAll,
    });
    [SourceRecords, ImportRuns].forEach(({ access }) => {
      expect(access).toMatchObject({
        create: isAdministrator,
        read: isAdministrator,
        update: isAdministrator,
        delete: isAdministrator,
      });
    });
  });
});
