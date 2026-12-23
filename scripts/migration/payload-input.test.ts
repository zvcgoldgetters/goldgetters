// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPayloadInput } from './payload-input';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-import-input-'));
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('Payload importer input', () => {
  it('only reads collections covered by a matching artifact checksum', async () => {
    const source = join(directory, 'teams.json');
    const config = join(directory, 'config.json');
    const manifestPath = join(directory, 'manifest.json');
    const content = JSON.stringify([
      {
        ['source_type']: 'team',
        ['source_id']: '1',
        data: { name: 'Example' },
      },
    ]);
    writeFileSync(source, content);
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: source,
          size: Buffer.byteLength(content),
          sha256: createHash('sha256').update(content).digest('hex'),
        },
      ],
    });
    writeFileSync(manifestPath, manifest);
    const raw = {
      ['schema_version']: 1,
      environment: 'local',
      ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
      ['manifest_path']: manifestPath,
      collections: [{ name: 'teams', path: source }],
    };
    writeFileSync(config, JSON.stringify(raw));
    expect((await loadPayloadInput(config)).records).toHaveLength(1);
    const unsafeContent = JSON.stringify([
      {
        ['source_type']: 'team',
        ['source_id']: '1',
        data: { name: 'Example', league: 42 },
      },
    ]);
    const unsafeManifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: source,
          size: Buffer.byteLength(unsafeContent),
          sha256: createHash('sha256').update(unsafeContent).digest('hex'),
        },
      ],
    });
    writeFileSync(source, unsafeContent);
    writeFileSync(manifestPath, unsafeManifest);
    writeFileSync(
      config,
      JSON.stringify({
        ...raw,
        ['manifest_id']: `sha256:${createHash('sha256').update(unsafeManifest).digest('hex')}`,
      }),
    );
    await expect(loadPayloadInput(config)).rejects.toThrow(
      'Relationship values must use source references',
    );
    writeFileSync(manifestPath, manifest);
    writeFileSync(config, JSON.stringify(raw));
    writeFileSync(source, '[]');
    await expect(loadPayloadInput(config)).rejects.toThrow('mismatch');
    writeFileSync(manifestPath, '{}');
    await expect(loadPayloadInput(config)).rejects.toThrow(
      'Manifest ID mismatch',
    );
  });
  it('validates booking projections and permits only explicit match appearance deltas', async () => {
    const source = join(directory, 'finance.json');
    const manifestPath = join(directory, 'finance-manifest.json');
    const config = join(directory, 'finance-config.json');
    const load = async (name: string, records: unknown[]) => {
      mkdirSync(directory, { recursive: true });
      const content = JSON.stringify(records);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name, path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const booking = {
      ['source_type']: 'booking',
      ['source_id']: '500',
      data: {
        date: '2025-01-15T00:00:00Z',
        category: 'Lidgeld',
        amount: -25,
        status: 'paid',
      },
      references: [],
    };
    expect((await load('bookings', [booking])).records[0]).toMatchObject({
      collection: 'bookings',
      sourceType: 'booking',
      sourceId: '500',
      data: { category: 'Lidgeld', amount: -25, status: 'paid' },
      references: [],
    });
    const linkedBooking = {
      ...booking,
      ['source_id']: '503',
      references: [
        {
          field: 'player',
          ['source_type']: 'drupal-user-player',
          ['source_id']: '9001',
          ['target_collection']: 'players',
        },
        {
          field: 'match',
          ['source_type']: 'match',
          ['source_id']: '9002',
          ['target_collection']: 'matches',
        },
      ],
    };
    expect((await load('bookings', [linkedBooking])).records[0]).toMatchObject({
      sourceType: 'booking',
      sourceId: '503',
      references: [
        { field: 'player', sourceId: '9001', targetCollection: 'players' },
        { field: 'match', sourceId: '9002', targetCollection: 'matches' },
      ],
    });
    const undatedOpenPayment = {
      ...booking,
      ['source_id']: '502',
      data: { ...booking.data, date: null, status: 'confirmed' },
    };
    expect(
      (await load('bookings', [undatedOpenPayment])).records[0],
    ).toMatchObject({
      sourceType: 'booking',
      sourceId: '502',
      data: { date: null, status: 'confirmed' },
    });
    await expect(
      load('bookings', [
        { ...booking, data: { ...booking.data, status: 'unpaid' } },
      ]),
    ).rejects.toThrow('Invalid booking status');
    await expect(
      load('bookings', [
        { ...booking, data: { ...booking.data, category: 'Unknown' } },
      ]),
    ).rejects.toThrow('Invalid booking category');
    const appearance = {
      ['source_type']: 'match',
      ['source_id']: '100',
      data: {},
      references: [
        {
          field: 'appearances',
          ['source_type']: 'drupal-user-player',
          ['source_id']: '14',
          ['target_collection']: 'players',
        },
        {
          field: 'appearances',
          ['source_type']: 'drupal-user-player',
          ['source_id']: '15',
          ['target_collection']: 'players',
        },
      ],
    };
    expect(
      (await load('match-appearances', [appearance])).records[0],
    ).toMatchObject({
      collection: 'matches',
      requireExistingMapping: true,
      additiveAppearances: true,
      references: [
        { field: 'appearances', sourceId: '14' },
        { field: 'appearances', sourceId: '15' },
      ],
    });
    await expect(
      load('match-appearances', [
        { ...appearance, data: { title: 'unsafe overwrite' } },
      ]),
    ).rejects.toThrow('Invalid match appearances input');
    await expect(
      load('match-appearances', [
        {
          ...appearance,
          references: [{ ...appearance.references[0], ['source_id']: '014' }],
        },
      ]),
    ).rejects.toThrow('Invalid match appearance reference');
  });
  it('validates match-events inputs and rejects invalid event combinations', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'match-events.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const load = async (records: object[]) => {
      const content = JSON.stringify(records);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            sha256: createHash('sha256').update(content).digest('hex'),
            size: Buffer.byteLength(content),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'staging',
          ['manifest_path']: manifestPath,
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          collections: [{ name: 'match-events', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };

    const valid = {
      ['source_type']: 'match',
      ['source_id']: '259',
      data: {
        events: [
          { eventType: 'goal', ownGoal: 'none' },
          {
            eventType: 'goal',
            ownGoal: 'none',
            minute: 48,
            ['player_source_id']: '14',
            ['assist_player_source_id']: '19',
          },
          { eventType: 'goal', ownGoal: 'goldgetters', minute: 50 },
          {
            eventType: 'yellow-card',
            ownGoal: 'none',
            minute: 55,
            ['player_source_id']: '14',
          },
        ],
      },
      references: [],
    };
    expect((await load([valid])).records[0]).toMatchObject({
      collection: 'matches',
      requireExistingMapping: true,
      replaceMatchEvents: true,
    });

    await expect(
      load([
        {
          ...valid,
          data: {
            events: [
              {
                eventType: 'goal',
                ownGoal: 'goldgetters',
                ['assist_player_source_id']: '14',
              },
            ],
          },
        },
      ]),
    ).rejects.toThrow(
      'Assists can only be recorded for goals or opponent own goals',
    );
    await expect(
      load([
        {
          ...valid,
          data: {
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                minute: -1,
              },
            ],
          },
        },
      ]),
    ).rejects.toThrow('Invalid match event minute');
    await expect(
      load([
        {
          ...valid,
          data: {
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                ['player_source_id']: '14',
                ['assist_player_source_id']: '14',
              },
            ],
          },
        },
      ]),
    ).rejects.toThrow('A player cannot assist their own goal');
  });
  it('accepts a player team source reference but rejects user links and unknown fields', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'players.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const load = async (
      data: object,
      references: object[],
      sourceType = 'player',
      collection = 'players',
    ) => {
      const content = JSON.stringify([
        {
          ['source_type']: sourceType,
          ['source_id']: '0901',
          data,
          references,
        },
      ]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: collection, path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    await expect(
      load({ name: 'Example' }, [], 'drupal-user-player'),
    ).rejects.toThrow('Reserved player source type');
    await expect(
      load({ name: 'Example' }, [], 'drupal-user-player', 'teams'),
    ).rejects.toThrow('Reserved player source type');
    const reference = {
      field: 'team',
      ['source_type']: 'team',
      ['source_id']: 't1',
      ['target_collection']: 'teams',
    };
    const loadedWithTeam = await load({ name: 'Example', status: 'active' }, [
      reference,
    ]);
    expect(loadedWithTeam.records[0]?.references).toEqual([]);
    expect(loadedWithTeam.ignoredReferences).toMatchObject([
      {
        collection: 'players',
        field: 'team',
        targetCollection: 'teams',
        referenceSourceType: 'team',
        referenceSourceId: 't1',
      },
    ]);
    expect(
      (await load({ name: 'Example', shirtNumber: 12, team: null }, []))
        .records[0]?.data,
    ).toMatchObject({ shirtNumber: 12, team: null });
    await expect(
      load({ name: 'Example', shirtNumber: '12x' }, []),
    ).rejects.toThrow('Invalid shirt number');
    await expect(
      load({ name: 'Example', shirtNumber: '12' }, []),
    ).rejects.toThrow('Invalid shirt number');
    await expect(
      load({ name: 'Example', shirtNumber: -1 }, []),
    ).rejects.toThrow('Invalid shirt number');
    await expect(
      load({ name: 'Example', shirtNumber: true }, []),
    ).rejects.toThrow('Invalid shirt number');
    await expect(
      load({ name: 'Example', team: null }, [reference]),
    ).rejects.toThrow('Cannot clear and assign team together');
    await expect(load({ name: 'Example', team: 42 }, [])).rejects.toThrow(
      'Relationship values',
    );
    await expect(load({ name: 'Example', user: 7 }, [])).rejects.toThrow(
      'Relationship values',
    );
    await expect(
      load({ name: 'Example', password: 'secret' }, []),
    ).rejects.toThrow('Unsupported player field');
    await expect(
      load({ name: 'Example' }, [
        { ...reference, field: 'user', ['target_collection']: 'users' },
      ]),
    ).rejects.toThrow('Unsupported relationship');
  });
  it('accepts and maps enriched drupal-user-players profile fields and rejects invalid values', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'drupal-user-players.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const loadProjection = async (entries: object[]) => {
      const content = JSON.stringify(entries);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'drupal-user-players', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };

    const loaded = await loadProjection([
      {
        uid: 14,
        ['player_name']: 'Bram Example',
        ['player_status']: 'active',
        ['shirt_number']: 10,
        position: 'outfield',
        ['club_role']: 'captain',
        ['license_status']: 'player',
        ['joined_at']: '2018-09-01',
        ['birth_date']: '1994-05-12',
        ['legacy_picture_fid']: 42,
      },
    ]);
    expect(loaded.records).toEqual([
      expect.objectContaining({
        collection: 'players',
        sourceType: 'drupal-user-player',
        sourceId: '14',
        data: {
          name: 'Bram Example',
          status: 'active',
          shirtNumber: 10,
          position: 'outfield',
          clubRole: 'captain',
          licenseStatus: 'player',
          joinedAt: '2018-09-01T00:00:00.000Z',
          birthDate: '1994-05-12T00:00:00.000Z',
        },
      }),
    ]);

    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          email: 'secret@example.test',
        },
      ]),
    ).rejects.toThrow('Invalid Drupal user projection');
    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          position: 'striker',
        },
      ]),
    ).rejects.toThrow('Invalid player position');
    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          ['club_role']: 'boss',
        },
      ]),
    ).rejects.toThrow('Invalid player club role');
    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          ['license_status']: 'pro',
        },
      ]),
    ).rejects.toThrow('Invalid player license status');
    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          ['birth_date']: '1994-02-30',
        },
      ]),
    ).rejects.toThrow('Invalid player birth date');
    await expect(
      loadProjection([
        {
          uid: 14,
          ['player_name']: 'Bram Example',
          ['player_status']: 'active',
          ['legacy_picture_fid']: 0,
        },
      ]),
    ).rejects.toThrow('Invalid legacy picture file ID');
  });
  it('accepts ordered season team references and reconcile_teams only on seasons', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'seasons.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const loadSeason = async (
      row: Record<string, unknown>,
      collection = 'seasons',
    ) => {
      const content = JSON.stringify([row]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: collection, path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const teamRef = (sourceId: string) => ({
      field: 'teams',
      ['source_type']: 'team',
      ['source_id']: sourceId,
      ['target_collection']: 'teams',
    });
    const loaded = await loadSeason({
      ['source_type']: 'season',
      ['source_id']: '30',
      ['reconcile_teams']: true,
      data: { name: '2025-2026' },
      references: [teamRef('40'), teamRef('41')],
    });
    expect(loaded.records[0]?.reconcileTeams).toBe(true);
    expect(loaded.records[0]?.references).toHaveLength(2);
    await expect(
      loadSeason({
        ['source_type']: 'season',
        ['source_id']: '30',
        ['reconcile_teams']: true,
        data: { name: '2025-2026' },
        references: [teamRef('40'), teamRef('40')],
      }),
    ).rejects.toThrow('Duplicate relationship reference');
    await expect(
      loadSeason({
        ['source_type']: 'season',
        ['source_id']: '30',
        ['reconcile_teams']: false,
        data: { name: '2025-2026' },
        references: [],
      }),
    ).rejects.toThrow('Invalid season team reconciliation');
    await expect(
      loadSeason(
        {
          ['source_type']: 'team',
          ['source_id']: '40',
          ['reconcile_teams']: true,
          data: { name: 'Example Team' },
          references: [],
        },
        'teams',
      ),
    ).rejects.toThrow('Invalid season team reconciliation');
  });

  it('validates drupal-users projections, crosswalk IDs, and reserved source type', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'users.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const loadUsers = async (
      row: Record<string, unknown>,
      collection = 'drupal-users',
    ) => {
      const content = JSON.stringify([row]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: collection, path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const loaded = await loadUsers({
      uid: 20,
      email: ' Synthetic@Example.Invalid ',
      ['display_name']: 'Synthetic User',
      roles: ['treasurer', 'member'],
      ['existing_user_id']: 5,
    });
    expect(loaded.records[0]).toMatchObject({
      collection: 'users',
      sourceType: 'drupal-user',
      sourceId: '20',
      existingTargetId: '5',
      data: {
        email: 'synthetic@example.invalid',
        displayName: 'Synthetic User',
        roles: ['treasurer', 'member'],
      },
    });
    await expect(
      loadUsers({
        uid: 20,
        email: 'bad-email',
        ['display_name']: 'Synthetic User',
        roles: ['member'],
      }),
    ).rejects.toThrow('Invalid Drupal user email');
    await expect(
      loadUsers({
        uid: 20,
        email: 'synthetic@example.invalid',
        ['display_name']: 'Synthetic User',
        roles: ['member', 'member'],
      }),
    ).rejects.toThrow('Duplicate Drupal user roles');
    await expect(
      loadUsers(
        {
          ['source_type']: 'drupal-user',
          ['source_id']: '20',
          data: { name: 'Synthetic' },
        },
        'teams',
      ),
    ).rejects.toThrow('Reserved user source type');
  });

  it('validates match records and supported match relationships', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'matches.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const loadMatch = async (row: Record<string, unknown>) => {
      const content = JSON.stringify([row]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'matches', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const loaded = await loadMatch({
      ['source_type']: 'match',
      ['source_id']: '100',
      data: {
        title: 'Home FC - Away FC',
        date: '2025-09-10T20:00:00Z',
        status: 'played',
        homeScore: 3,
        awayScore: 1,
      },
      references: [
        {
          field: 'season',
          ['source_type']: 'season',
          ['source_id']: '30',
          ['target_collection']: 'seasons',
        },
        {
          field: 'homeTeam',
          ['source_type']: 'team',
          ['source_id']: '40',
          ['target_collection']: 'teams',
        },
      ],
    });
    expect(loaded.records[0]).toMatchObject({
      collection: 'matches',
      sourceType: 'match',
      sourceId: '100',
      data: {
        title: 'Home FC - Away FC',
        date: '2025-09-10T20:00:00.000Z',
        status: 'played',
      },
    });
    const offsetMatch = await loadMatch({
      ['source_type']: 'match',
      ['source_id']: '100',
      data: { title: 'Offset date', date: '2025-09-10T22:00:00+02:00' },
    });
    expect(offsetMatch.records[0].data.date).toBe('2025-09-10T20:00:00.000Z');
    await expect(
      loadMatch({
        ['source_type']: 'match',
        ['source_id']: '100',
        data: { title: 'Ambiguous date', date: '2025-09-10T20:00:00' },
      }),
    ).rejects.toThrow('Invalid match date');
    await expect(
      loadMatch({
        ['source_type']: 'match',
        ['source_id']: '100',
        data: {
          title: 'Bad Match',
          date: '2025-09-10T20:00:00Z',
          homeScore: -1,
        },
      }),
    ).rejects.toThrow('Invalid match score');
    await expect(
      loadMatch({
        ['source_type']: 'match',
        ['source_id']: '100',
        data: {
          title: 'Bad Match',
          date: '2025-09-10T20:00:00Z',
          season: 30,
        },
      }),
    ).rejects.toThrow('Relationship values must use source references');
  });
  it('rejects unsupported preview content and incomplete author references', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'preview-input.json');
    const manifestPath = join(directory, 'preview-input-manifest.json');
    const config = join(directory, 'preview-input-config.json');
    const load = async (input: Record<string, unknown>) => {
      const content = JSON.stringify([input]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'previews', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const references = [
      {
        field: 'match',
        ['source_type']: 'match',
        ['source_id']: '10',
        ['target_collection']: 'matches',
      },
      {
        field: 'author',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
      {
        field: 'owner',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
    ];
    const row = {
      ['source_type']: 'preview',
      ['source_id']: '100',
      data: {
        title: 'Preview',
        body: {
          root: {
            type: 'root',
            version: 1,
            direction: null,
            format: '',
            indent: 0,
            children: [
              {
                type: 'paragraph',
                version: 1,
                direction: null,
                format: '',
                indent: 0,
                textFormat: 0,
                textStyle: '',
                children: [
                  {
                    type: 'text',
                    version: 1,
                    text: 'Hello',
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                  },
                ],
              },
            ],
          },
        },
      },
      references,
    };
    expect((await load(row)).records).toHaveLength(1);
    await expect(
      load({ ...row, references: references.slice(0, 2) }),
    ).rejects.toThrow('Invalid preview references');
    await expect(
      load({
        ...row,
        data: {
          title: 'Preview',
          body: {
            root: {
              type: 'root',
              children: [{ type: 'paragraph', children: [{ type: 'link' }] }],
            },
          },
        },
      }),
    ).rejects.toThrow('Invalid preview body');
  });

  it('validates report Lexical bodies and required references', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'reports.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const load = async (inputRow: Record<string, unknown>) => {
      const content = JSON.stringify([inputRow]);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'reports', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const references = [
      {
        field: 'match',
        ['source_type']: 'match',
        ['source_id']: '10',
        ['target_collection']: 'matches',
      },
      {
        field: 'author',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
      {
        field: 'owner',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
    ];
    const row = {
      ['source_type']: 'report',
      ['source_id']: '200',
      data: {
        title: 'Report',
        body: {
          root: {
            type: 'root',
            version: 1,
            direction: null,
            format: '',
            indent: 0,
            children: [
              {
                type: 'paragraph',
                version: 1,
                direction: null,
                format: '',
                indent: 0,
                textFormat: 0,
                textStyle: '',
                children: [
                  {
                    type: 'text',
                    version: 1,
                    text: 'Hello',
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                  },
                ],
              },
            ],
          },
        },
      },
      references,
    };
    expect((await load(row)).records).toHaveLength(1);
    await expect(load({ ...row, ['source_type']: 'preview' })).rejects.toThrow(
      'Invalid report references',
    );
    await expect(
      load({
        ...row,
        data: { ...row.data, image: 'x' },
      }),
    ).rejects.toThrow('Invalid report data');
  });

  it('validates news Lexical bodies, unique slugs, publishedAt, and references', async () => {
    mkdirSync(directory, { recursive: true });
    const source = join(directory, 'news.json');
    const manifestPath = join(directory, 'manifest.json');
    const config = join(directory, 'config.json');
    const load = async (rows: Record<string, unknown>[]) => {
      const content = JSON.stringify(rows);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: source,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(source, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        config,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'news', path: source }],
        }),
      );
      return loadPayloadInput(config);
    };
    const references = [
      {
        field: 'author',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
      {
        field: 'owner',
        ['source_type']: 'drupal-user',
        ['source_id']: '2',
        ['target_collection']: 'users',
      },
    ];
    const row = {
      ['source_type']: 'news',
      ['source_id']: '3100',
      data: {
        title: 'Kickoff',
        slug: 'kickoff',
        publishedAt: '2023-11-14T22:13:20Z',
        body: {
          root: {
            type: 'root',
            version: 1,
            direction: null,
            format: '',
            indent: 0,
            children: [
              {
                type: 'paragraph',
                version: 1,
                direction: null,
                format: '',
                indent: 0,
                textFormat: 0,
                textStyle: '',
                children: [
                  {
                    type: 'text',
                    version: 1,
                    text: 'Hello',
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                  },
                ],
              },
            ],
          },
        },
      },
      references,
    };
    const loaded = await load([row]);
    expect(loaded.records).toHaveLength(1);
    expect(loaded.records[0]?.data.publishedAt).toBe(
      '2023-11-14T22:13:20.000Z',
    );
    await expect(
      load([row, { ...row, ['source_id']: '3101' }]),
    ).rejects.toThrow('Duplicate news slug');
    await expect(
      load([{ ...row, data: { ...row.data, publishedAt: 'bad-date' } }]),
    ).rejects.toThrow('Invalid news publishedAt');
    await expect(
      load([{ ...row, data: { ...row.data, extra: 'x' } }]),
    ).rejects.toThrow('Invalid news data');
    await expect(
      load([{ ...row, data: { ...row.data, image: 'x' } }]),
    ).rejects.toThrow('Relationship values must use source references');
    await expect(load([{ ...row, ['source_type']: 'report' }])).rejects.toThrow(
      'Invalid news references',
    );
  });

  it('orders dependency collections before dependents (teams before seasons)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'gg-payload-order-'));
    const leaguesPath = join(root, 'leagues.json');
    const teamsPath = join(root, 'teams.json');
    const seasonsPath = join(root, 'seasons.json');
    const manifestPath = join(root, 'manifest.json');
    const configPath = join(root, 'config.json');

    const leaguesPayload = JSON.stringify([
      {
        ['source_type']: 'league',
        ['source_id']: '1',
        data: { name: 'Reeks 1' },
        references: [],
      },
    ]);
    const teamsPayload = JSON.stringify([
      {
        ['source_type']: 'team',
        ['source_id']: '10',
        data: { name: 'Goldgetters', shortName: 'GG' },
        references: [
          {
            field: 'league',
            ['source_type']: 'league',
            ['source_id']: '1',
            ['target_collection']: 'leagues',
          },
        ],
      },
    ]);
    const seasonsPayload = JSON.stringify([
      {
        ['source_type']: 'season',
        ['source_id']: '20',
        data: {
          name: '2021-2022',
          startDate: '2021-09-01',
          endDate: '2022-06-30',
        },
        references: [
          {
            field: 'teams',
            ['source_type']: 'team',
            ['source_id']: '10',
            ['target_collection']: 'teams',
          },
        ],
      },
    ]);

    writeFileSync(leaguesPath, leaguesPayload);
    writeFileSync(teamsPath, teamsPayload);
    writeFileSync(seasonsPath, seasonsPayload);

    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: leaguesPath,
          size: Buffer.byteLength(leaguesPayload),
          sha256: createHash('sha256').update(leaguesPayload).digest('hex'),
        },
        {
          path: teamsPath,
          size: Buffer.byteLength(teamsPayload),
          sha256: createHash('sha256').update(teamsPayload).digest('hex'),
        },
        {
          path: seasonsPath,
          size: Buffer.byteLength(seasonsPayload),
          sha256: createHash('sha256').update(seasonsPayload).digest('hex'),
        },
      ],
    });
    writeFileSync(manifestPath, manifest);
    writeFileSync(
      configPath,
      JSON.stringify({
        ['schema_version']: 1,
        environment: 'local',
        ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
        ['manifest_path']: manifestPath,
        collections: [
          { name: 'seasons', path: seasonsPath },
          { name: 'teams', path: teamsPath },
          { name: 'leagues', path: leaguesPath },
        ],
      }),
    );

    const loaded = await loadPayloadInput(configPath);
    expect(loaded.records.map((record) => record.collection)).toEqual([
      'leagues',
      'teams',
      'seasons',
    ]);
  });
});
