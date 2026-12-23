/* eslint-disable functional/no-loop-statements, functional/immutable-data, functional/no-let -- Validate and collect manifest entries in order before any import. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isUserRole } from '../../payload/access/roles';
import type { ImportRecord } from './payload-adapter';

function parseCanonicalPlayerId(value: unknown, errorMessage: string): string {
  const id = required(value);
  if (
    !Number.isSafeInteger(Number(id)) ||
    Number(id) <= 0 ||
    String(Number(id)) !== id
  ) {
    throw new Error(errorMessage);
  }
  return id;
}

function parseEventMinute(rawMinute: unknown): number | undefined {
  if (rawMinute === undefined || rawMinute === null) {
    return undefined;
  }
  const maxMinute = 120;
  if (
    typeof rawMinute !== 'number' ||
    !Number.isSafeInteger(rawMinute) ||
    rawMinute < 0 ||
    rawMinute > maxMinute
  ) {
    throw new Error('Invalid match event minute');
  }
  return rawMinute;
}

function parseMatchEventInput(rawEvent: unknown) {
  if (!object(rawEvent)) {
    throw new Error('Invalid match event');
  }
  const allowedEventKeys = new Set([
    'eventType',
    'ownGoal',
    'minute',
    'player_source_id',
    'assist_player_source_id',
  ]);
  if (Object.keys(rawEvent).some((key) => !allowedEventKeys.has(key))) {
    throw new Error('Unsupported match event field');
  }
  const eventType = required(rawEvent.eventType);
  if (!['goal', 'yellow-card', 'red-card'].includes(eventType)) {
    throw new Error('Invalid match event type');
  }
  const ownGoal =
    rawEvent.ownGoal === undefined ? 'none' : required(rawEvent.ownGoal);
  if (!['none', 'goldgetters', 'opponent'].includes(ownGoal)) {
    throw new Error('Invalid match event ownGoal');
  }
  if (eventType !== 'goal' && ownGoal !== 'none') {
    throw new Error('Own goal can only be set on goal events');
  }
  const minute = parseEventMinute(rawEvent.minute);
  const playerSourceId =
    rawEvent.player_source_id === undefined ||
    rawEvent.player_source_id === null
      ? undefined
      : parseCanonicalPlayerId(
          rawEvent.player_source_id,
          'Invalid match event player reference',
        );
  const hasAssist =
    rawEvent.assist_player_source_id !== undefined &&
    rawEvent.assist_player_source_id !== null;
  if (hasAssist && (eventType !== 'goal' || ownGoal === 'goldgetters')) {
    throw new Error(
      'Assists can only be recorded for goals or opponent own goals',
    );
  }
  const assistPlayerSourceId = hasAssist
    ? parseCanonicalPlayerId(
        rawEvent.assist_player_source_id,
        'Invalid match event assist reference',
      )
    : undefined;
  if (
    assistPlayerSourceId !== undefined &&
    assistPlayerSourceId === playerSourceId
  ) {
    throw new Error('A player cannot assist their own goal');
  }
  return {
    eventType,
    ownGoal,
    ...(minute === undefined ? {} : { minute }),
    ...(playerSourceId === undefined ? {} : { playerSourceId }),
    ...(assistPlayerSourceId === undefined ? {} : { assistPlayerSourceId }),
  };
}

const orderedCollectionNames = [
  'leagues',
  'venues',
  'drupal-users',
  'teams',
  'seasons',
  'players',
  'drupal-user-players',
  'matches',
  'match-appearances',
  'match-events',
  'bookings',
  'previews',
  'reports',
  'news',
] as const;
const supported = new Set<string>(orderedCollectionNames);
const collectionOrder = new Map<string, number>(
  orderedCollectionNames.map((name, index) => [name, index]),
);
const narrativeRefs = new Map([
  ['match', 'matches'],
  ['author', 'users'],
  ['owner', 'users'],
]);
const newsRefs = new Map([
  ['author', 'users'],
  ['owner', 'users'],
]);
const supportedReferences = new Map<string, Map<string, string>>([
  ['seasons', new Map([['teams', 'teams']])],
  ['teams', new Map([['league', 'leagues']])],
  ['players', new Map([['team', 'teams']])],
  ['previews', narrativeRefs],
  ['reports', narrativeRefs],
  ['news', newsRefs],
  [
    'matches',
    new Map([
      ['season', 'seasons'],
      ['league', 'leagues'],
      ['homeTeam', 'teams'],
      ['awayTeam', 'teams'],
      ['venue', 'venues'],
    ]),
  ],
  [
    'bookings',
    new Map([
      ['season', 'seasons'],
      ['player', 'players'],
      ['match', 'matches'],
    ]),
  ],
  ['match-appearances', new Map([['appearances', 'players']])],
]);

const financeCategories = new Set([
  'Lidgeld',
  'Inschrijving',
  'Licentie',
  'Website',
  'Zaalhuur',
  'Sponsoring',
  'Scheidsrechter',
  'Kledij',
  'Divers',
  'Boete',
  'Cadeau',
]);

const environments = new Set(['local', 'development', 'staging', 'production']);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function isPreviewBody(value: unknown): boolean {
  if (!object(value) || !exactKeys(value, ['root']) || !object(value.root)) {
    return false;
  }
  const root = value.root;
  if (
    !exactKeys(root, [
      'type',
      'version',
      'children',
      'direction',
      'format',
      'indent',
    ]) ||
    root.type !== 'root' ||
    root.version !== 1 ||
    root.direction !== null ||
    root.format !== '' ||
    root.indent !== 0 ||
    !Array.isArray(root.children)
  ) {
    return false;
  }
  return root.children.every((paragraph: unknown) => {
    if (
      !object(paragraph) ||
      !exactKeys(paragraph, [
        'type',
        'version',
        'children',
        'direction',
        'format',
        'indent',
        'textFormat',
        'textStyle',
      ]) ||
      paragraph.type !== 'paragraph' ||
      paragraph.version !== 1 ||
      paragraph.direction !== null ||
      paragraph.format !== '' ||
      paragraph.indent !== 0 ||
      paragraph.textFormat !== 0 ||
      paragraph.textStyle !== '' ||
      !Array.isArray(paragraph.children)
    ) {
      return false;
    }
    return paragraph.children.every((child: unknown) => {
      if (!object(child)) {
        return false;
      }
      if (child.type === 'linebreak') {
        return exactKeys(child, ['type', 'version']) && child.version === 1;
      }
      return (
        exactKeys(child, [
          'type',
          'version',
          'text',
          'detail',
          'format',
          'mode',
          'style',
        ]) &&
        child.type === 'text' &&
        child.version === 1 &&
        typeof child.text === 'string' &&
        child.detail === 0 &&
        child.format === 0 &&
        child.mode === 'normal' &&
        child.style === ''
      );
    });
  });
}

function required(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('Invalid import input');
  }
  return value;
}

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    throw new Error('Invalid JSON input');
  }
}

const allowedPlayerPositions = new Set(['goalkeeper', 'outfield']);
const allowedPlayerClubRoles = new Set([
  'captain',
  'chairman',
  'secretary',
  'webmaster',
  'player',
]);
const allowedPlayerLicenseStatuses = new Set(['player', 'none']);

const ISO_DATE_LENGTH = 10;

function parseIsoDateOnly(value: unknown, errorMessage: string): string {
  const raw = required(value).trim();
  const date = raw.endsWith('T00:00:00.000Z')
    ? raw.slice(0, ISO_DATE_LENGTH)
    : raw;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(errorMessage);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, ISO_DATE_LENGTH) !== date
  ) {
    throw new Error(errorMessage);
  }
  return `${date}T00:00:00.000Z`;
}

function parseOptionalEnum(
  value: unknown,
  allowed: Set<string>,
  errorMessage: string,
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  const parsed = required(value);
  if (!allowed.has(parsed)) {
    throw new Error(errorMessage);
  }
  return parsed;
}

function parseOptionalPositiveInt(
  value: unknown,
  errorMessage: string,
): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(errorMessage);
  }
  return value;
}

function parseOptionalNonNegativeInt(
  value: unknown,
  errorMessage: string,
): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(errorMessage);
  }
  return value;
}

/** Convert an explicitly reviewed Drupal user projection, not a raw user dump. */
function projectDrupalUser(value: unknown): Record<string, unknown> {
  const allowedKeys = new Set([
    'uid',
    'player_name',
    'player_status',
    'shirt_number',
    'position',
    'club_role',
    'license_status',
    'joined_at',
    'birth_date',
    'legacy_picture_fid',
  ]);
  if (
    !object(value) ||
    Object.keys(value).some((key) => !allowedKeys.has(key))
  ) {
    throw new Error('Invalid Drupal user projection');
  }
  const uid = parseOptionalPositiveInt(value.uid, 'Invalid Drupal user ID');
  if (uid === undefined) {
    throw new Error('Invalid Drupal user ID');
  }
  const playerName = required(value.player_name);
  const status = required(value.player_status);
  if (!['active', 'reserve', 'inactive', 'historical'].includes(status)) {
    throw new Error('Invalid reviewed player status');
  }
  const shirtNumber = parseOptionalNonNegativeInt(
    value.shirt_number,
    'Invalid shirt number',
  );
  const position = parseOptionalEnum(
    value.position,
    allowedPlayerPositions,
    'Invalid player position',
  );
  const clubRole = parseOptionalEnum(
    value.club_role,
    allowedPlayerClubRoles,
    'Invalid player club role',
  );
  const licenseStatus = parseOptionalEnum(
    value.license_status,
    allowedPlayerLicenseStatuses,
    'Invalid player license status',
  );
  const joinedAt =
    value.joined_at === undefined || value.joined_at === null
      ? undefined
      : parseIsoDateOnly(value.joined_at, 'Invalid player joined date');
  const birthDate =
    value.birth_date === undefined || value.birth_date === null
      ? undefined
      : parseIsoDateOnly(value.birth_date, 'Invalid player birth date');
  parseOptionalPositiveInt(
    value.legacy_picture_fid,
    'Invalid legacy picture file ID',
  );
  const data: Record<string, unknown> = {
    name: playerName,
    status,
    ...(shirtNumber !== undefined ? { shirtNumber } : {}),
    ...(position !== undefined ? { position } : {}),
    ...(clubRole !== undefined ? { clubRole } : {}),
    ...(licenseStatus !== undefined ? { licenseStatus } : {}),
    ...(joinedAt !== undefined ? { joinedAt } : {}),
    ...(birthDate !== undefined ? { birthDate } : {}),
  };
  return {
    ['source_type']: 'drupal-user-player',
    ['source_id']: String(uid),
    data,
  };
}

/** Convert an explicitly reviewed Drupal auth user projection, not a raw user dump. */
function projectDrupalAuthUser(value: unknown): Record<string, unknown> {
  if (
    !object(value) ||
    Object.keys(value).some(
      (key) =>
        ![
          'uid',
          'email',
          'display_name',
          'roles',
          'existing_user_id',
          'updated_at',
        ].includes(key),
    )
  ) {
    throw new Error('Invalid Drupal auth user projection');
  }
  if (
    typeof value.uid !== 'number' ||
    !Number.isSafeInteger(value.uid) ||
    value.uid <= 0
  ) {
    throw new Error('Invalid Drupal user ID');
  }
  const email = required(value.email).trim().toLowerCase();
  if (!email.includes('@') || /\s/.test(email)) {
    throw new Error('Invalid Drupal user email');
  }
  const displayName = required(value.display_name).trim();
  if (!Array.isArray(value.roles) || value.roles.length === 0) {
    throw new Error('Invalid Drupal user roles');
  }
  const roles = value.roles.map((role) => {
    if (typeof role !== 'string' || !isUserRole(role)) {
      throw new Error('Invalid Drupal user roles');
    }
    return role;
  });
  if (new Set(roles).size !== roles.length) {
    throw new Error('Duplicate Drupal user roles');
  }
  let existingTargetId: string | undefined;
  if (typeof value.existing_user_id === 'number') {
    if (
      !Number.isSafeInteger(value.existing_user_id) ||
      value.existing_user_id <= 0
    ) {
      throw new Error('Invalid existing user ID');
    }
    existingTargetId = String(value.existing_user_id);
  } else if (value.existing_user_id !== undefined) {
    existingTargetId = required(value.existing_user_id);
  }
  return {
    ['source_type']: 'drupal-user',
    ['source_id']: String(value.uid),
    ...(existingTargetId ? { ['existing_target_id']: existingTargetId } : {}),
    ...(value.updated_at !== undefined
      ? { ['updated_at']: value.updated_at }
      : {}),
    data: { name: displayName, displayName, email, roles },
  };
}

/** Load the same bytes whose digest was verified, without logging source values. */
// The checks form one fail-closed validation boundary for untrusted input.
// eslint-disable-next-line complexity
export async function loadPayloadInput(configPath: string) {
  const raw = parseJson(await readFile(configPath, 'utf8'));
  if (
    !object(raw) ||
    raw.schema_version !== 1 ||
    !Array.isArray(raw.collections)
  ) {
    throw new Error('Invalid import configuration');
  }
  if (raw.collections.length === 0) {
    throw new Error('At least one collection is required');
  }
  const environment = required(raw.environment);
  const manifestId = required(raw.manifest_id);
  const manifestBytes = await readFile(required(raw.manifest_path));
  const actualManifestId = `sha256:${createHash('sha256').update(manifestBytes).digest('hex')}`;
  if (manifestId !== actualManifestId) {
    throw new Error('Manifest ID mismatch');
  }
  const manifest = parseJson(
    new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes),
  );
  if (
    !object(manifest) ||
    manifest.schema_version !== 1 ||
    !Array.isArray(manifest.artifacts)
  ) {
    throw new Error('Invalid manifest');
  }
  const sourceTimestamp = required(manifest.exported_at);
  if (!Number.isFinite(Date.parse(sourceTimestamp))) {
    throw new Error('Invalid export timestamp');
  }
  if (!environments.has(environment)) {
    throw new Error('Invalid import environment');
  }
  const verified = new Map<string, Buffer>();
  for (const artifact of manifest.artifacts) {
    if (!object(artifact)) {
      throw new Error('Invalid artifact');
    }
    const path = resolve(required(artifact.path));
    const digest = required(artifact.sha256).toLowerCase();
    const content = await readFile(path);
    if (
      !Number.isSafeInteger(artifact.size) ||
      artifact.size !== content.length ||
      !/^[0-9a-f]{64}$/.test(digest) ||
      createHash('sha256').update(content).digest('hex') !== digest
    ) {
      throw new Error('Artifact checksum or size mismatch');
    }
    verified.set(path, content);
  }
  const records: ImportRecord[] = [];
  const ignoredReferences: {
    collection: string;
    sourceType: string;
    sourceId: string;
    field: string;
    targetCollection: string;
    referenceSourceType: string;
    referenceSourceId: string;
  }[] = [];
  const identities = new Set<string>();
  const newsSlugs = new Set<string>();
  const validatedCollections = raw.collections.map((collection) => {
    if (!object(collection)) {
      throw new Error('Invalid collection');
    }
    const inputName = required(collection.name);
    if (!supported.has(inputName)) {
      throw new Error(`Unsupported target collection: ${inputName}`);
    }
    return {
      inputName,
      path: resolve(required(collection.path)),
    };
  });
  const orderedCollections = [...validatedCollections].sort(
    (left, right) =>
      (collectionOrder.get(left.inputName) ?? Number.MAX_SAFE_INTEGER) -
      (collectionOrder.get(right.inputName) ?? Number.MAX_SAFE_INTEGER),
  );
  for (const collection of orderedCollections) {
    const { inputName, path } = collection;
    const collectionAliases = new Map([
      ['drupal-user-players', 'players'],
      ['drupal-users', 'users'],
      ['match-appearances', 'matches'],
      ['match-events', 'matches'],
    ]);
    const name = collectionAliases.get(inputName) ?? inputName;
    const content = verified.get(path);
    if (!content) {
      throw new Error('Collection input is not a verified artifact');
    }
    const text = new TextDecoder('utf-8', { fatal: true })
      .decode(content)
      .trim();
    let values: unknown;
    try {
      values = text ? parseJson(text) : [];
    } catch {
      values = text
        .split('\n')
        .filter(Boolean)
        .map((line): unknown => parseJson(line));
    }
    const rows: unknown[] = Array.isArray(values) ? values : [values];
    for (const input of rows) {
      const projectors = new Map<
        string,
        (value: unknown) => Record<string, unknown>
      >([
        ['drupal-user-players', projectDrupalUser],
        ['drupal-users', projectDrupalAuthUser],
      ]);
      const projector = projectors.get(inputName);
      const row = projector ? projector(input) : input;
      if (!object(row) || !object(row.data)) {
        throw new Error('Invalid source record');
      }
      const data = row.data;
      if (
        row.reconcile_teams !== undefined &&
        (name !== 'seasons' || row.reconcile_teams !== true)
      ) {
        throw new Error('Invalid season team reconciliation');
      }
      const relationshipFields: Record<string, string[]> = {
        teams: ['league', 'players'],
        seasons: ['teams'],
        players: ['team', 'user'],
        previews: ['match', 'author', 'owner'],
        reports: ['match', 'author', 'owner'],
        news: ['author', 'owner', 'image'],
        matches: [
          'season',
          'league',
          'homeTeam',
          'awayTeam',
          'venue',
          'appearances',
          'events',
        ],
      };
      if (
        (relationshipFields[name] ?? []).some(
          (field) =>
            Object.hasOwn(data as object, field) &&
            !(name === 'players' && field === 'team' && data.team === null) &&
            !(inputName === 'match-events' && field === 'events'),
        )
      ) {
        throw new Error('Relationship values must use source references');
      }
      if (
        name === 'players' &&
        Object.keys(data).some(
          (field) =>
            ![
              'name',
              'status',
              'shirtNumber',
              'team',
              'position',
              'clubRole',
              'licenseStatus',
              'joinedAt',
              'birthDate',
            ].includes(field),
        )
      ) {
        throw new Error('Unsupported player field');
      }
      if (
        name === 'players' &&
        data.shirtNumber !== undefined &&
        data.shirtNumber !== null &&
        (typeof data.shirtNumber !== 'number' ||
          !Number.isSafeInteger(data.shirtNumber) ||
          data.shirtNumber < 0)
      ) {
        throw new Error('Invalid shirt number');
      }
      if (
        name === 'players' &&
        data.position !== undefined &&
        data.position !== null &&
        (typeof data.position !== 'string' ||
          !allowedPlayerPositions.has(data.position))
      ) {
        throw new Error('Invalid player position');
      }
      if (
        name === 'players' &&
        data.clubRole !== undefined &&
        data.clubRole !== null &&
        (typeof data.clubRole !== 'string' ||
          !allowedPlayerClubRoles.has(data.clubRole))
      ) {
        throw new Error('Invalid player club role');
      }
      if (
        name === 'players' &&
        data.licenseStatus !== undefined &&
        data.licenseStatus !== null &&
        (typeof data.licenseStatus !== 'string' ||
          !allowedPlayerLicenseStatuses.has(data.licenseStatus))
      ) {
        throw new Error('Invalid player license status');
      }
      if (
        name === 'players' &&
        data.joinedAt !== undefined &&
        data.joinedAt !== null
      ) {
        data.joinedAt = parseIsoDateOnly(
          data.joinedAt,
          'Invalid player joined date',
        );
      }
      if (
        name === 'players' &&
        data.birthDate !== undefined &&
        data.birthDate !== null
      ) {
        data.birthDate = parseIsoDateOnly(
          data.birthDate,
          'Invalid player birth date',
        );
      }
      if (
        name === 'matches' &&
        inputName !== 'match-appearances' &&
        inputName !== 'match-events'
      ) {
        if (
          Object.keys(data).some(
            (field) =>
              !['title', 'date', 'status', 'homeScore', 'awayScore'].includes(
                field,
              ),
          )
        ) {
          throw new Error('Unsupported match field');
        }
        const matchDate = required(data.date);
        if (
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
            matchDate,
          ) ||
          !Number.isFinite(Date.parse(matchDate))
        ) {
          throw new Error('Invalid match date');
        }
        data.date = new Date(matchDate).toISOString();
        if (
          data.status !== undefined &&
          (typeof data.status !== 'string' ||
            !['scheduled', 'played', 'postponed', 'cancelled'].includes(
              data.status,
            ))
        ) {
          throw new Error('Invalid match status');
        }
        for (const score of [data.homeScore, data.awayScore]) {
          if (
            score !== undefined &&
            score !== null &&
            (typeof score !== 'number' ||
              !Number.isSafeInteger(score) ||
              score < 0)
          ) {
            throw new Error('Invalid match score');
          }
        }
      }
      if (name === 'bookings') {
        if (
          Object.keys(data).some(
            (field) =>
              !['date', 'category', 'amount', 'status', 'note'].includes(field),
          )
        ) {
          throw new Error('Unsupported booking field');
        }
        if (data.date !== null) {
          const bookingDate = required(data.date);
          if (!Number.isFinite(Date.parse(bookingDate))) {
            throw new Error('Invalid booking date');
          }
          data.date = new Date(bookingDate).toISOString();
        }
        if (
          typeof data.category !== 'string' ||
          !financeCategories.has(data.category)
        ) {
          throw new Error('Invalid booking category');
        }
        if (typeof data.amount !== 'number' || !Number.isFinite(data.amount)) {
          throw new Error('Invalid booking amount');
        }
        if (
          typeof data.status !== 'string' ||
          !['paid', 'confirmed'].includes(data.status)
        ) {
          throw new Error('Invalid booking status');
        }
        if (data.note !== undefined && typeof data.note !== 'string') {
          throw new Error('Invalid booking note');
        }
      }
      if (name === 'previews' || name === 'reports') {
        const label = name === 'previews' ? 'preview' : 'report';
        if (
          Object.keys(data).some(
            (field) => !['title', 'body'].includes(field),
          ) ||
          !object(data.body)
        ) {
          throw new Error(`Invalid ${label} data`);
        }
        required(data.title);
        if (!isPreviewBody(data.body)) {
          throw new Error(`Invalid ${label} body`);
        }
      }
      if (name === 'news') {
        if (
          Object.keys(data).some(
            (field) =>
              !['title', 'slug', 'body', 'publishedAt'].includes(field),
          ) ||
          !object(data.body)
        ) {
          throw new Error('Invalid news data');
        }
        required(data.title);
        const slug = required(data.slug);
        if (newsSlugs.has(slug)) {
          throw new Error('Duplicate news slug');
        }
        newsSlugs.add(slug);
        if (!isPreviewBody(data.body)) {
          throw new Error('Invalid news body');
        }
        const publishedAt = required(data.publishedAt);
        if (!Number.isFinite(Date.parse(publishedAt))) {
          throw new Error('Invalid news publishedAt');
        }
        data.publishedAt = new Date(publishedAt).toISOString();
      }
      const sourceType = required(row.source_type);
      const sourceId = required(row.source_id);
      if (
        sourceType === 'drupal-user-player' &&
        inputName !== 'drupal-user-players'
      ) {
        throw new Error('Reserved player source type');
      }
      if (sourceType === 'drupal-user' && inputName !== 'drupal-users') {
        throw new Error('Reserved user source type');
      }
      const specialAppearance = inputName === 'match-appearances';
      const specialMatchEvents = inputName === 'match-events';
      const identityParts = [sourceType, sourceId];
      if (specialAppearance) {
        identityParts.push('appearances');
      } else if (specialMatchEvents) {
        identityParts.push('events');
      }
      const identity = JSON.stringify(identityParts);
      if (identities.has(identity)) {
        throw new Error('Duplicate source identity');
      }
      identities.add(identity);
      let labelData = data;
      if (
        !specialAppearance &&
        !specialMatchEvents &&
        name !== 'bookings' &&
        (name === 'matches' ||
          name === 'previews' ||
          name === 'reports' ||
          name === 'news')
      ) {
        labelData = { ...data, title: required(data.title) };
      } else if (
        !specialAppearance &&
        !specialMatchEvents &&
        name !== 'bookings'
      ) {
        labelData = { ...data, name: required(data.name) };
      }
      if (row.references !== undefined && !Array.isArray(row.references)) {
        throw new Error('Invalid references');
      }
      const references: ImportRecord['references'] = [];
      for (const reference of row.references ?? []) {
        if (!object(reference)) {
          throw new Error('Invalid reference');
        }
        const field = required(reference.field);
        const targetCollection = required(reference.target_collection);
        if (
          (
            supportedReferences.get(inputName) ?? supportedReferences.get(name)
          )?.get(field) !== targetCollection
        ) {
          throw new Error('Unsupported relationship');
        }
        const referenceSourceType = required(reference.source_type);
        const referenceSourceId = required(reference.source_id);
        if (
          name === 'players' &&
          field === 'team' &&
          targetCollection === 'teams'
        ) {
          ignoredReferences.push({
            collection: name,
            sourceType,
            sourceId,
            field,
            targetCollection,
            referenceSourceType,
            referenceSourceId,
          });
          continue;
        }
        if (
          specialAppearance &&
          (referenceSourceType !== 'drupal-user-player' ||
            targetCollection !== 'players' ||
            !Number.isSafeInteger(Number(referenceSourceId)) ||
            Number(referenceSourceId) <= 0 ||
            String(Number(referenceSourceId)) !== referenceSourceId)
        ) {
          throw new Error('Invalid match appearance reference');
        }
        references.push({
          field,
          sourceType: referenceSourceType,
          sourceId: referenceSourceId,
          targetCollection,
        });
      }
      if (
        specialAppearance &&
        (sourceType !== 'match' ||
          !Number.isSafeInteger(Number(sourceId)) ||
          Number(sourceId) <= 0 ||
          String(Number(sourceId)) !== sourceId ||
          Object.keys(data).length !== 0 ||
          references.length === 0 ||
          references.some((reference) => reference.field !== 'appearances'))
      ) {
        throw new Error('Invalid match appearances input');
      }
      if (specialMatchEvents) {
        if (
          sourceType !== 'match' ||
          !Number.isSafeInteger(Number(sourceId)) ||
          Number(sourceId) <= 0 ||
          String(Number(sourceId)) !== sourceId ||
          references.length !== 0 ||
          Object.keys(data).some((field) => field !== 'events') ||
          !Array.isArray(data.events) ||
          data.events.length === 0
        ) {
          throw new Error('Invalid match events input');
        }
        labelData = {
          events: data.events.map(parseMatchEventInput),
        };
      }
      if (
        name === 'bookings' &&
        (sourceType !== 'booking' ||
          !Number.isSafeInteger(Number(sourceId)) ||
          Number(sourceId) <= 0 ||
          String(Number(sourceId)) !== sourceId)
      ) {
        throw new Error('Invalid booking identity');
      }
      if (
        name === 'players' &&
        data.team === null &&
        ignoredReferences.some(
          (reference) =>
            reference.collection === name &&
            reference.sourceType === sourceType &&
            reference.sourceId === sourceId &&
            reference.field === 'team',
        )
      ) {
        throw new Error('Cannot clear and assign team together');
      }
      if (
        name === 'news' &&
        (sourceType !== 'news' ||
          references.length !== 2 ||
          !references.some(
            (ref) => ref.field === 'author' && ref.sourceType === 'drupal-user',
          ) ||
          !references.some(
            (ref) => ref.field === 'owner' && ref.sourceType === 'drupal-user',
          ) ||
          references.find((ref) => ref.field === 'author')?.sourceId !==
            references.find((ref) => ref.field === 'owner')?.sourceId)
      ) {
        throw new Error('Invalid news references');
      }
      const narrativeSourceType =
        new Map([
          ['previews', 'preview'],
          ['reports', 'report'],
        ]).get(name) ?? null;
      if (
        narrativeSourceType !== null &&
        (sourceType !== narrativeSourceType ||
          references.length !== 3 ||
          !references.some(
            (ref) => ref.field === 'match' && ref.sourceType === 'match',
          ) ||
          !references.some(
            (ref) => ref.field === 'author' && ref.sourceType === 'drupal-user',
          ) ||
          !references.some(
            (ref) => ref.field === 'owner' && ref.sourceType === 'drupal-user',
          ) ||
          references.find((ref) => ref.field === 'author')?.sourceId !==
            references.find((ref) => ref.field === 'owner')?.sourceId)
      ) {
        throw new Error(`Invalid ${narrativeSourceType} references`);
      }
      const keys = references.map((reference) =>
        (name === 'seasons' && reference.field === 'teams') ||
        (specialAppearance && reference.field === 'appearances')
          ? JSON.stringify([
              reference.field,
              reference.sourceType,
              reference.sourceId,
            ])
          : reference.field,
      );
      if (new Set(keys).size !== keys.length) {
        throw new Error('Duplicate relationship reference');
      }
      records.push({
        collection: name as ImportRecord['collection'],
        sourceType,
        sourceId,
        ...(row.existing_target_id === undefined
          ? {}
          : { existingTargetId: required(row.existing_target_id) }),
        sourceUpdatedAt:
          row.updated_at === undefined ? undefined : required(row.updated_at),
        data: labelData,
        references,
        reconcileTeams: row.reconcile_teams === true,
        requireExistingMapping: specialAppearance || specialMatchEvents,
        additiveAppearances: specialAppearance,
        replaceMatchEvents: specialMatchEvents,
      });
    }
  }
  return {
    environment,
    manifestId,
    sourceTimestamp,
    records,
    ignoredReferences,
  };
}
