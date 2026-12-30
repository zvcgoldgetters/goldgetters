import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicMatchSummary } from '@/features/matches/data';
import { GET } from './route';

const { findPublicMatches } = vi.hoisted(() => ({
  findPublicMatches: vi.fn<() => Promise<PublicMatchSummary[]>>(),
}));

vi.mock('@/features/matches/data', () => ({ findPublicMatches }));
vi.mock('@/lib/site-url', () => ({
  getSiteUrl: () => new URL('https://goldgetters.be'),
}));

const HTTP_OK = 200;

const matches: PublicMatchSummary[] = [
  {
    id: 11,
    title: 'Season match',
    date: '2026-10-10T20:00:00.000Z',
    status: 'scheduled',
    homeTeamName: 'ZVC Goldgetters',
    homeTeamImage: null,
    awayTeamName: 'FC Season',
    awayTeamImage: null,
    homeScore: null,
    awayScore: null,
    seasonId: 'season-2026',
    seasonName: '2026-2027',
    leagueName: null,
    venueName: null,
  },
  {
    id: 12,
    title: 'Unassigned match',
    date: '2026-11-12T20:00:00.000Z',
    status: 'scheduled',
    homeTeamName: 'ZVC Goldgetters',
    homeTeamImage: null,
    awayTeamName: 'FC Unassigned',
    awayTeamImage: null,
    homeScore: null,
    awayScore: null,
    seasonId: null,
    seasonName: null,
    leagueName: null,
    venueName: null,
  },
];

describe('calendar feed route', () => {
  beforeEach(() => {
    findPublicMatches.mockResolvedValue(matches);
  });

  it('includes public matches across seasons and ignores legacy season filters', async () => {
    const response = await GET(
      new Request(
        'https://goldgetters.be/wedstrijden/kalender.ics?season=unassigned',
      ),
    );
    const body = await response.text();

    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('content-type')).toBe(
      'text/calendar; charset=utf-8',
    );
    expect(body).toContain('UID:match-11@goldgetters.be');
    expect(body).toContain('UID:match-12@goldgetters.be');
  });
});
