import { describe, expect, it, vi } from 'vitest';
import { migrations } from '../migrations';
import { Users } from './collections/Users';
import { Media } from './collections/Media';
import { clubSettings } from './globals/ClubSettings';

describe('Payload schema setup', () => {
  it('allows editors to set focal points on media uploads', () => {
    expect(Media.upload).toMatchObject({ focalPoint: true });
  });

  it('registers schema migrations with reversible handlers', () => {
    expect(migrations.map((migration) => migration.name)).toEqual([
      '20251223_205825_initial',
      '20260918_160426_add_reset_password_requested_at',
      '20260920_210000_core_payload_model',
      '20260920_210445_use_payload_slug_fields',
      '20260920_214447_enable_editorial_drafts',
      '20260921_090000_repair_locked_document_relationships',
      '20261126_223642_users_multiple_roles',
      '20261126_224936_media_uploaded_by',
      '20261127_135702_editorial_immutable_owner',
      '20261127_170000_users_roles_json_column',
      '20261127_182949_remove_domain_source_fields',
      '20261128_114500_source_records_composite_unique',
      '20261129_130724_match_events_and_appearances',
      '20261202_105906_role_grants',
      '20261202_130000_backfill_role_grants',
      '20261205_220038_import_runs_generated',
      '20261208_214907_media_s3_object_key',
      '20261213_083215_20261213_nullable_booking_date',
      '20261213_184630_native_media_image_sizes',
      '20261219_115000_player_team_profile_fields',
      '20261220_230000_remove_player_photo_suppression',
      '20261221_120941_team_venue_media',
      '20261222_130100_league_logo_media',
      '20261222_150000_repair_teams_relations',
      '20261223_130000_remove_player_team_relationship',
      '20261208_135625_passwordless_auth_otps',
      '20261209_120000_auth_request_limits',
    ]);
    migrations.map((migration) => {
      expect(migration.up).toEqual(expect.any(Function));
      expect(migration.down).toEqual(expect.any(Function));
      return migration;
    });
  });

  it('defines the authenticated users collection and role validation', () => {
    expect(Users.slug).toBe('users');
    expect(Users.auth).toEqual({
      cookies: { secure: process.env.NODE_ENV === 'production' },
      disableLocalStrategy: {
        enableFields: true,
      },
      strategies: [expect.objectContaining({ name: 'grant-roles' })],
    });

    const rolesField = Users.fields.find(
      (field) => 'name' in field && field.name === 'roles',
    );
    expect(rolesField).toMatchObject({
      name: 'roles',
      type: 'json',
      required: true,
      defaultValue: ['member'],
      saveToJWT: true,
      jsonSchema: {
        schema: {
          items: {
            enum: [
              'administrator',
              'director',
              'team-manager',
              'treasurer',
              'editor',
              'member',
            ],
            type: 'string',
          },
          type: 'array',
          uniqueItems: true,
        },
      },
    });
    const rolesAdminComponents =
      rolesField &&
      'admin' in rolesField &&
      rolesField.admin &&
      'components' in rolesField.admin
        ? (rolesField.admin.components as object)
        : undefined;
    expect(rolesAdminComponents).toBeDefined();
    if (rolesAdminComponents) {
      expect(Reflect.get(rolesAdminComponents, 'Cell')).toBe(
        '/payload/components/UserRolesCell#UserRolesCell',
      );
      expect(Reflect.get(rolesAdminComponents, 'Field')).toBe(
        '/payload/components/UserRolesField#UserRolesField',
      );
    }
  });

  it('protects the club settings global', () => {
    expect(typeof clubSettings.access?.read).toBe('function');
    expect(typeof clubSettings.access?.update).toBe('function');
    expect(typeof clubSettings.access?.readVersions).toBe('function');

    expect(
      clubSettings.fields
        .filter((field) => 'name' in field)
        .map((field) => field.name),
    ).toEqual([
      'clubName',
      'contactEmail',
      'contactPhone',
      'currentTeam',
      'currentSeason',
      'currentLeague',
      'defaultVenue',
      'timezone',
    ]);
  });

  it('registers every domain collection in the Payload config', async () => {
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    const { default: payloadConfig } = await import('../payload.config');
    const config = await payloadConfig;

    expect(typeof config.email).toBe('function');
    expect(
      config.serverURL === '' || /^https?:\/\/[^/]+$/.test(config.serverURL),
    ).toBe(true);
    expect(config.collections.map((collection) => collection.slug)).toEqual([
      'users',
      'role-grants',
      'players',
      'teams',
      'venues',
      'leagues',
      'seasons',
      'matches',
      'team-events',
      'reports',
      'previews',
      'news',
      'albums',
      'auth-otps',
      'auth-login-requests',
      'media',
      'bookings',
      'source-records',
      'import-runs',
      'payload-kv',
      'payload-preferences',
      'payload-migrations',
    ]);
    expect(
      config.collections.every(
        (collection) => collection.lockDocuments === false,
      ),
    ).toBe(true);
    expect(config.globals.map((global) => global.slug)).toEqual([
      'club-settings',
    ]);
    expect(
      config.globals.every((global) => global.lockDocuments === false),
    ).toBe(true);
  });
});
