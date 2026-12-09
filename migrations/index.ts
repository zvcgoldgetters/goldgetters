import * as migration_20261220_230000_remove_player_photo_suppression from './20261220_230000_remove_player_photo_suppression';
import * as migration_20251223_205825_initial from './20251223_205825_initial';
import * as migration_20260918_160426_add_reset_password_requested_at from './20260918_160426_add_reset_password_requested_at';
import * as migration_20260920_210000_core_payload_model from './20260920_210000_core_payload_model';
import * as migration_20260920_210445_use_payload_slug_fields from './20260920_210445_use_payload_slug_fields';
import * as migration_20260920_214447_enable_editorial_drafts from './20260920_214447_enable_editorial_drafts';
import * as migration_20260921_090000_repair_locked_document_relationships from './20260921_090000_repair_locked_document_relationships';
import * as migration_20261126_223642_users_multiple_roles from './20261126_223642_users_multiple_roles';
import * as migration_20261126_224936_media_uploaded_by from './20261126_224936_media_uploaded_by';
import * as migration_20261127_135702_editorial_immutable_owner from './20261127_135702_editorial_immutable_owner';
import * as migration_20261127_170000_users_roles_json_column from './20261127_170000_users_roles_json_column';
import * as migration_20261127_182949_remove_domain_source_fields from './20261127_182949_remove_domain_source_fields';
import * as migration_20261128_114500_source_records_composite_unique from './20261128_114500_source_records_composite_unique';
import * as migration_20261129_130724_match_events_and_appearances from './20261129_130724_match_events_and_appearances';
import * as migration_20261202_105906_role_grants from './20261202_105906_role_grants';
import * as migration_20261202_130000_backfill_role_grants from './20261202_130000_backfill_role_grants';
import * as migration_20261205_220038_import_runs_generated from './20261205_220038_import_runs_generated';
import * as migration_20261208_214907_media_s3_object_key from './20261208_214907_media_s3_object_key';
import * as migration_20261213_083215_20261213_nullable_booking_date from './20261213_083215_20261213_nullable_booking_date';
import * as migration_20261213_184630_native_media_image_sizes from './20261213_184630_native_media_image_sizes';
import * as migration_20261219_115000_player_team_profile_fields from './20261219_115000_player_team_profile_fields';
import * as migration_20261221_120941_team_venue_media from './20261221_120941_team_venue_media';
import * as migration_20261222_130100_league_logo_media from './20261222_130100_league_logo_media';
import * as migration_20261222_150000_repair_teams_relations from './20261222_150000_repair_teams_relations';
import * as migration_20261223_130000_remove_player_team_relationship from './20261223_130000_remove_player_team_relationship';
import * as migration_20261208_135625_passwordless_auth_otps from './20261208_135625_passwordless_auth_otps';
import * as migration_20261209_120000_auth_request_limits from './20261209_120000_auth_request_limits';

export const migrations = [
  {
    up: migration_20251223_205825_initial.up,
    down: migration_20251223_205825_initial.down,
    name: '20251223_205825_initial',
  },
  {
    up: migration_20260918_160426_add_reset_password_requested_at.up,
    down: migration_20260918_160426_add_reset_password_requested_at.down,
    name: '20260918_160426_add_reset_password_requested_at',
  },
  {
    up: migration_20260920_210000_core_payload_model.up,
    down: migration_20260920_210000_core_payload_model.down,
    name: '20260920_210000_core_payload_model',
  },
  {
    up: migration_20260920_210445_use_payload_slug_fields.up,
    down: migration_20260920_210445_use_payload_slug_fields.down,
    name: '20260920_210445_use_payload_slug_fields',
  },
  {
    up: migration_20260920_214447_enable_editorial_drafts.up,
    down: migration_20260920_214447_enable_editorial_drafts.down,
    name: '20260920_214447_enable_editorial_drafts',
  },
  {
    up: migration_20260921_090000_repair_locked_document_relationships.up,
    down: migration_20260921_090000_repair_locked_document_relationships.down,
    name: '20260921_090000_repair_locked_document_relationships',
  },
  {
    up: migration_20261126_223642_users_multiple_roles.up,
    down: migration_20261126_223642_users_multiple_roles.down,
    name: '20261126_223642_users_multiple_roles',
  },
  {
    up: migration_20261126_224936_media_uploaded_by.up,
    down: migration_20261126_224936_media_uploaded_by.down,
    name: '20261126_224936_media_uploaded_by',
  },
  {
    up: migration_20261127_135702_editorial_immutable_owner.up,
    down: migration_20261127_135702_editorial_immutable_owner.down,
    name: '20261127_135702_editorial_immutable_owner',
  },
  {
    up: migration_20261127_170000_users_roles_json_column.up,
    down: migration_20261127_170000_users_roles_json_column.down,
    name: '20261127_170000_users_roles_json_column',
  },
  {
    up: migration_20261127_182949_remove_domain_source_fields.up,
    down: migration_20261127_182949_remove_domain_source_fields.down,
    name: '20261127_182949_remove_domain_source_fields',
  },
  {
    up: migration_20261128_114500_source_records_composite_unique.up,
    down: migration_20261128_114500_source_records_composite_unique.down,
    name: '20261128_114500_source_records_composite_unique',
  },
  {
    up: migration_20261129_130724_match_events_and_appearances.up,
    down: migration_20261129_130724_match_events_and_appearances.down,
    name: '20261129_130724_match_events_and_appearances',
  },
  {
    up: migration_20261202_105906_role_grants.up,
    down: migration_20261202_105906_role_grants.down,
    name: '20261202_105906_role_grants',
  },
  {
    up: migration_20261202_130000_backfill_role_grants.up,
    down: migration_20261202_130000_backfill_role_grants.down,
    name: '20261202_130000_backfill_role_grants',
  },
  {
    up: migration_20261205_220038_import_runs_generated.up,
    down: migration_20261205_220038_import_runs_generated.down,
    name: '20261205_220038_import_runs_generated',
  },
  {
    up: migration_20261208_214907_media_s3_object_key.up,
    down: migration_20261208_214907_media_s3_object_key.down,
    name: '20261208_214907_media_s3_object_key',
  },
  {
    up: migration_20261213_083215_20261213_nullable_booking_date.up,
    down: migration_20261213_083215_20261213_nullable_booking_date.down,
    name: '20261213_083215_20261213_nullable_booking_date',
  },
  {
    up: migration_20261213_184630_native_media_image_sizes.up,
    down: migration_20261213_184630_native_media_image_sizes.down,
    name: '20261213_184630_native_media_image_sizes',
  },
  {
    up: migration_20261219_115000_player_team_profile_fields.up,
    down: migration_20261219_115000_player_team_profile_fields.down,
    name: '20261219_115000_player_team_profile_fields',
  },
  {
    up: migration_20261220_230000_remove_player_photo_suppression.up,
    down: migration_20261220_230000_remove_player_photo_suppression.down,
    name: '20261220_230000_remove_player_photo_suppression',
  },
  {
    up: migration_20261221_120941_team_venue_media.up,
    down: migration_20261221_120941_team_venue_media.down,
    name: '20261221_120941_team_venue_media',
  },
  {
    up: migration_20261222_130100_league_logo_media.up,
    down: migration_20261222_130100_league_logo_media.down,
    name: '20261222_130100_league_logo_media',
  },
  {
    up: migration_20261222_150000_repair_teams_relations.up,
    down: migration_20261222_150000_repair_teams_relations.down,
    name: '20261222_150000_repair_teams_relations',
  },
  {
    up: migration_20261223_130000_remove_player_team_relationship.up,
    down: migration_20261223_130000_remove_player_team_relationship.down,
    name: '20261223_130000_remove_player_team_relationship',
  },
  {
    up: migration_20261208_135625_passwordless_auth_otps.up,
    down: migration_20261208_135625_passwordless_auth_otps.down,
    name: '20261208_135625_passwordless_auth_otps',
  },
  {
    up: migration_20261209_120000_auth_request_limits.up,
    down: migration_20261209_120000_auth_request_limits.down,
    name: '20261209_120000_auth_request_limits',
  },
];
