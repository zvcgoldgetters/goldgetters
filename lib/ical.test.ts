import { describe, expect, it } from 'vitest';
import {
  buildMatchesIcalFeed,
  escapeIcalText,
  foldIcalLine,
  formatIcalUtcDate,
  type IcalMatchInput,
} from './ical';

const BASE_MATCH: IcalMatchInput = {
  id: 42,
  title: 'ZVC Goldgetters vs Opponent',
  date: '2026-01-15T19:00:00.000Z',
  status: 'scheduled',
  homeTeamName: 'ZVC Goldgetters',
  awayTeamName: 'FC Example',
  seasonName: '2025-2026',
  leagueName: 'Beker',
  venueName: 'Sporthal Sint-Amands',
  venueAddress: 'Kerkstraat 1, 9000 Gent',
};

const REPEAT_COUNT = 50;
const MAX_OCTETS = 75;

describe('iCal feed generation', () => {
  it('formats UTC dates per RFC 5545', () => {
    expect(formatIcalUtcDate(new Date('2026-07-15T18:30:05.000Z'))).toBe(
      '20260715T183005Z',
    );
  });

  it('escapes RFC 5545 special characters and newlines', () => {
    expect(escapeIcalText('A, B; C\\D\r\nE\nF')).toBe(
      'A\\, B\\; C\\\\D\\nE\\nF',
    );
  });

  it('folds lines at 75 octets without splitting UTF-8 characters', () => {
    const longLine = `SUMMARY:${'é'.repeat(REPEAT_COUNT)}`;
    const folded = foldIcalLine(longLine);
    const segments = folded.split('\r\n');
    expect(segments.length).toBeGreaterThan(1);
    const encoder = new TextEncoder();
    segments.forEach((segment, index) => {
      expect(encoder.encode(segment).length).toBeLessThanOrEqual(MAX_OCTETS);
      if (index > 0) {
        expect(segment.startsWith(' ')).toBe(true);
      }
    });
    expect(folded.replaceAll('\r\n ', '')).toBe(longLine);
  });

  it('builds a valid RFC 5545 feed with Europe/Brussels timezone and stable UIDs', () => {
    const now = new Date('2026-12-23T19:00:00.000Z');
    const feed = buildMatchesIcalFeed([BASE_MATCH], {
      siteUrl: 'https://goldgetters.be/',
      now,
    });

    expect(feed).toContain('BEGIN:VCALENDAR\r\n');
    expect(feed).toContain('VERSION:2.0\r\n');
    expect(feed).toContain('X-WR-TIMEZONE:Europe/Brussels\r\n');
    expect(feed).toContain('UID:match-42@goldgetters.be\r\n');
    expect(feed).toContain('DTSTAMP:20261223T190000Z\r\n');
    expect(feed).toContain('DTSTART:20260115T190000Z\r\n');
    expect(feed).toContain('DTEND:20260115T200000Z\r\n');
    expect(feed).toContain('SUMMARY:ZVC Goldgetters - FC Example\r\n');
    expect(feed).toContain('STATUS:CONFIRMED\r\n');
    expect(feed).toContain(
      'LOCATION:Sporthal Sint-Amands\\, Kerkstraat 1\\, 9000 Gent\r\n',
    );
    expect(feed).toContain('URL:https://goldgetters.be/wedstrijden/42\r\n');
    expect(feed.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('excludes cancelled matches and invalid dates, and marks postponed as TENTATIVE', () => {
    const feed = buildMatchesIcalFeed(
      [
        { ...BASE_MATCH, id: 1, status: 'cancelled' },
        { ...BASE_MATCH, id: 2, date: 'not-a-date' },
        { ...BASE_MATCH, id: 3, status: 'postponed' },
      ],
      {
        siteUrl: 'https://goldgetters.be',
        now: new Date('2026-12-23T19:00:00.000Z'),
      },
    );

    expect(feed).not.toContain('UID:match-1@goldgetters.be');
    expect(feed).not.toContain('UID:match-2@goldgetters.be');
    expect(feed).toContain('UID:match-3@goldgetters.be');
    expect(feed).toContain('STATUS:TENTATIVE\r\n');
    expect(feed).toContain('Status: Uitgesteld');
  });

  it('includes final score for played matches and omits private fields', () => {
    const feed = buildMatchesIcalFeed(
      [
        {
          ...BASE_MATCH,
          id: 9,
          status: 'played',
          homeScore: 5,
          awayScore: 2,
        },
      ],
      { siteUrl: 'https://goldgetters.be' },
    );

    expect(feed).toContain('Uitslag: 5-2');
    expect(feed).not.toContain('@example.com');
  });
});
