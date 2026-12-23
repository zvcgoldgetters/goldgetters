import type { MatchStatus } from '@/features/matches/data';

export const ICAL_TIMEZONE = 'Europe/Brussels';
export const DEFAULT_MATCH_DURATION_MINUTES = 60;
const ICAL_LINE_OCTET_LIMIT = 75;
const ICAL_CRLF = '\r\n';
const MS_PER_MINUTE = 60_000;
const PAD_WIDTH = 2;

export type IcalMatchInput = {
  id: string | number;
  title: string;
  date: string;
  status: MatchStatus;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  seasonName?: string | null;
  leagueName?: string | null;
  venueName?: string | null;
  venueAddress?: string | null;
};

export type IcalFeedOptions = {
  siteUrl: string;
  calendarName?: string;
  durationMinutes?: number;
  now?: Date;
};

export function escapeIcalText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\r', '\\n')
    .replaceAll('\n', '\\n')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,');
}

type FoldState = {
  parts: readonly string[];
  current: string;
  currentBytes: number;
};

export function foldIcalLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= ICAL_LINE_OCTET_LIMIT) {
    return line;
  }

  const state = Array.from(line).reduce<FoldState>(
    (acc, char) => {
      const charBytes = encoder.encode(char).length;
      const limit =
        acc.parts.length === 0
          ? ICAL_LINE_OCTET_LIMIT
          : ICAL_LINE_OCTET_LIMIT - 1;

      if (acc.currentBytes + charBytes > limit && acc.current.length > 0) {
        return {
          parts: [...acc.parts, acc.current],
          current: char,
          currentBytes: charBytes,
        };
      }

      return {
        parts: acc.parts,
        current: `${acc.current}${char}`,
        currentBytes: acc.currentBytes + charBytes,
      };
    },
    { parts: [], current: '', currentBytes: 0 },
  );

  const allParts =
    state.current.length > 0 ? [...state.parts, state.current] : state.parts;
  return allParts.join(`${ICAL_CRLF} `);
}

export function formatIcalUtcDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(PAD_WIDTH, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    'T',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    'Z',
  ].join('');
}

function buildMatchUid(id: string | number): string {
  return `match-${String(id).trim()}@goldgetters.be`;
}

function buildMatchSummary(match: IcalMatchInput): string {
  const home = match.homeTeamName?.trim();
  const away = match.awayTeamName?.trim();
  if (home && away) {
    return `${home} - ${away}`;
  }
  return match.title.trim() || 'ZVC Goldgetters wedstrijd';
}

function buildMatchLocation(match: IcalMatchInput): string | null {
  const parts = [match.venueName?.trim(), match.venueAddress?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(', ') : null;
}

function buildMatchUrl(siteUrl: string, id: string | number): string {
  const base = siteUrl.replace(/\/+$/, '');
  return `${base}/wedstrijden/${encodeURIComponent(String(id).trim())}`;
}

function getMatchStatusLine(match: IcalMatchInput): string | null {
  if (
    match.status === 'played' &&
    typeof match.homeScore === 'number' &&
    typeof match.awayScore === 'number'
  ) {
    return `Uitslag: ${match.homeScore}-${match.awayScore}`;
  }
  if (match.status === 'postponed') {
    return 'Status: Uitgesteld';
  }
  return null;
}

function buildMatchDescription(match: IcalMatchInput, url: string): string {
  const scoreLine = getMatchStatusLine(match);

  return [
    match.leagueName?.trim() || null,
    match.seasonName?.trim() ? `Seizoen ${match.seasonName.trim()}` : null,
    scoreLine,
    `Details: ${url}`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function buildEventLines(
  match: IcalMatchInput,
  options: {
    siteUrl: string;
    durationMinutes: number;
    dtStamp: string;
  },
): readonly string[] {
  if (match.status === 'cancelled') {
    return [];
  }

  const start = new Date(match.date);
  if (Number.isNaN(start.getTime())) {
    return [];
  }

  const end = new Date(
    start.getTime() + options.durationMinutes * MS_PER_MINUTE,
  );
  const url = buildMatchUrl(options.siteUrl, match.id);
  const location = buildMatchLocation(match);
  const icalStatus = match.status === 'postponed' ? 'TENTATIVE' : 'CONFIRMED';

  return [
    'BEGIN:VEVENT',
    `UID:${buildMatchUid(match.id)}`,
    `DTSTAMP:${options.dtStamp}`,
    `DTSTART:${formatIcalUtcDate(start)}`,
    `DTEND:${formatIcalUtcDate(end)}`,
    `SUMMARY:${escapeIcalText(buildMatchSummary(match))}`,
    `STATUS:${icalStatus}`,
    ...(location ? [`LOCATION:${escapeIcalText(location)}`] : []),
    `DESCRIPTION:${escapeIcalText(buildMatchDescription(match, url))}`,
    `URL:${url}`,
    'END:VEVENT',
  ];
}

export function buildMatchesIcalFeed(
  matches: readonly IcalMatchInput[],
  options: IcalFeedOptions,
): string {
  const calendarName = options.calendarName?.trim() || 'ZVC Goldgetters';
  const durationMinutes =
    options.durationMinutes ?? DEFAULT_MATCH_DURATION_MINUTES;
  const dtStamp = formatIcalUtcDate(options.now ?? new Date());

  const eventLines = matches.flatMap((match) =>
    buildEventLines(match, {
      siteUrl: options.siteUrl,
      durationMinutes,
      dtStamp,
    }),
  );

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ZVC Goldgetters//Matches Calendar//NL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcalText(calendarName)}`,
    `X-WR-TIMEZONE:${ICAL_TIMEZONE}`,
    ...eventLines,
    'END:VCALENDAR',
  ];

  return `${lines.map(foldIcalLine).join(ICAL_CRLF)}${ICAL_CRLF}`;
}
