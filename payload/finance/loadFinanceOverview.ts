import type { Payload, PayloadRequest } from 'payload';
import {
  computeFinanceOverview,
  type FinanceBookingInput,
  type FinanceOverview,
} from '../../lib/finance';
import { resolveRequestRoles } from '../access/requestRoles';
import { canReadFinance, hasFinanceRole } from './roles';

export type FinanceSeasonOption = {
  id: string;
  label: string;
  period: string | null;
};

export type FinanceOverviewData = {
  canManageFinance: boolean;
  overview: FinanceOverview;
  seasons: FinanceSeasonOption[];
  selectedSeasonId: string | null;
};

export type FinanceOverviewResult =
  | { data: null; status: 'unauthenticated' }
  | { data: null; status: 'forbidden' }
  | { data: FinanceOverviewData; status: 'ok' };

type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function readSeasonParam(searchParams: unknown): string | null {
  if (
    typeof searchParams !== 'object' ||
    searchParams === null ||
    Array.isArray(searchParams)
  ) {
    return null;
  }

  const raw = (searchParams as SearchParamsRecord).season;
  const value = Array.isArray(raw) ? raw.at(0) : raw;
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.toLowerCase() === 'all' ? 'all' : trimmed;
}

function extractRelationId(value: unknown): string | null {
  if (typeof value === 'string' || typeof value === 'number') {
    const id = String(value).trim();
    return id === '' ? null : id;
  }
  if (typeof value === 'object' && value !== null && 'id' in value) {
    return extractRelationId((value as { id?: unknown }).id);
  }
  return null;
}

async function resolveCurrentSeasonId(
  payload: Payload,
  req: PayloadRequest,
  seasons: FinanceSeasonOption[],
): Promise<string | null> {
  if (seasons.length === 0) {
    return null;
  }
  try {
    const settings = await payload.findGlobal({
      slug: 'club-settings',
      depth: 0,
      overrideAccess: true,
      req,
    });
    const configuredId = extractRelationId(
      (settings as { currentSeason?: unknown } | null)?.currentSeason,
    );
    if (configuredId && seasons.some((season) => season.id === configuredId)) {
      return configuredId;
    }
  } catch {
    // Fall back to latest season if club settings cannot be read.
  }
  return seasons.at(-1)?.id ?? null;
}

async function resolveSelectedSeasonId(
  payload: Payload,
  req: PayloadRequest,
  seasons: FinanceSeasonOption[],
  seasonParam: string | null | undefined,
): Promise<string | null> {
  const normalizedParam =
    typeof seasonParam === 'string' ? seasonParam.trim() : '';
  if (normalizedParam.toLowerCase() === 'all') {
    return null;
  }
  if (normalizedParam !== '') {
    return seasons.find((season) => season.id === normalizedParam)?.id ?? null;
  }
  return resolveCurrentSeasonId(payload, req, seasons);
}

function extractRelationLabel(value: unknown, field: string): string | null {
  if (typeof value !== 'object' || value === null || !(field in value)) {
    return null;
  }
  const label = (value as Record<string, unknown>)[field];
  if (typeof label !== 'string') {
    return null;
  }
  const trimmed = label.trim();
  return trimmed === '' ? null : trimmed;
}

type LoadFinanceOverviewArgs = {
  payload: Payload;
  req: PayloadRequest;
  seasonParam?: string | null;
};

export async function loadFinanceOverview({
  payload,
  req,
  seasonParam,
}: LoadFinanceOverviewArgs): Promise<FinanceOverviewResult> {
  if (!req.user) {
    return { data: null, status: 'unauthenticated' };
  }

  const roles = await resolveRequestRoles(req);
  const canManageFinance = hasFinanceRole(roles);
  const allowedToRead = canManageFinance || (await canReadFinance({ req }));
  if (!allowedToRead) {
    return { data: null, status: 'forbidden' };
  }

  const [seasonsResult, bookingsResult] = await Promise.all([
    payload.find({
      collection: 'seasons',
      depth: 0,
      pagination: false,
      sort: 'name',
      overrideAccess: false,
      req,
    }),
    payload.find({
      collection: 'bookings',
      depth: 1,
      pagination: false,
      sort: 'id',
      overrideAccess: false,
      req,
    }),
  ]);

  const seasons: FinanceSeasonOption[] = seasonsResult.docs.map((season) => ({
    id: String(season.id),
    label: season.name,
    period: typeof season.period === 'string' ? season.period : null,
  }));
  const selectedSeasonId = await resolveSelectedSeasonId(
    payload,
    req,
    seasons,
    seasonParam,
  );
  const bookings: FinanceBookingInput[] = bookingsResult.docs.map((doc) => ({
    id: doc.id,
    amount: doc.amount,
    category: doc.category,
    date: doc.date,
    match: extractRelationLabel(doc.match, 'title'),
    matchId: typeof doc.match === 'object' ? doc.match?.id : undefined,
    note: doc.note,
    player: extractRelationLabel(doc.player, 'name'),
    playerId: typeof doc.player === 'object' ? doc.player?.id : undefined,
    season: doc.season,
    status: doc.status,
  }));
  const overview = computeFinanceOverview(bookings, {
    seasonId: selectedSeasonId,
    seasons,
  });

  return {
    data: {
      canManageFinance,
      overview,
      seasons,
      selectedSeasonId,
    },
    status: 'ok',
  };
}
