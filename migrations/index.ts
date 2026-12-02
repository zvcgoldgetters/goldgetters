import * as migration_20261202_130000_backfill_role_grants from './20261202_130000_backfill_role_grants';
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
import * as migration_20261129_153216_rsvp_and_team_events from './20261129_153216_rsvp_and_team_events';
import * as migration_20261129_154359_rsvp_events_drop_title_deadline from './20261129_154359_rsvp_events_drop_title_deadline';
import * as migration_20261129_170000_audit_match_event_schedules from './20261129_170000_audit_match_event_schedules';
import * as migration_20261130_120000_direct_match_rsvp from './20261130_120000_direct_match_rsvp';
import * as migration_20261130_130000_rsvp_status_and_attendance_cleanup from './20261130_130000_rsvp_status_and_attendance_cleanup';
import * as migration_20261130_140000_simplify_rsvp_access from './20261130_140000_simplify_rsvp_access';
import * as migration_20261202_105906_role_grants from './20261202_105906_role_grants';
import * as migration_20261202_120000_rsvp_setup_pending from './20261202_120000_rsvp_setup_pending';
import * as migration_20261202_130000_backfill_role_grants from './20261202_130000_backfill_role_grants';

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
  {
    up: migration_20261129_153216_rsvp_and_team_events.up,
    down: migration_20261129_153216_rsvp_and_team_events.down,
    name: '20261129_153216_rsvp_and_team_events',
  },
  {
    up: migration_20261129_154359_rsvp_events_drop_title_deadline.up,
    down: migration_20261129_154359_rsvp_events_drop_title_deadline.down,
    name: '20261129_154359_rsvp_events_drop_title_deadline',
  },
  {
    up: migration_20261129_170000_audit_match_event_schedules.up,
    down: migration_20261129_170000_audit_match_event_schedules.down,
    name: '20261129_170000_audit_match_event_schedules',
  },
  {
    up: migration_20261130_120000_direct_match_rsvp.up,
    down: migration_20261130_120000_direct_match_rsvp.down,
    name: '20261130_120000_direct_match_rsvp',
  },
  {
    up: migration_20261130_130000_rsvp_status_and_attendance_cleanup.up,
    down: migration_20261130_130000_rsvp_status_and_attendance_cleanup.down,
    name: '20261130_130000_rsvp_status_and_attendance_cleanup',
  },
  {
    up: migration_20261130_140000_simplify_rsvp_access.up,
    down: migration_20261130_140000_simplify_rsvp_access.down,
    name: '20261130_140000_simplify_rsvp_access',
  },
  {
  {
    up: migration_20261202_105906_role_grants.up,
    down: migration_20261202_105906_role_grants.down,
    name: '20261202_105906_role_grants',
  },
  {
    up: migration_20261202_120000_rsvp_setup_pending.up,
    down: migration_20261202_120000_rsvp_setup_pending.down,
    name: '20261202_120000_rsvp_setup_pending',
  },
  {
    up: migration_20261202_130000_backfill_role_grants.up,
    down: migration_20261202_130000_backfill_role_grants.down,
    name: '20261202_130000_backfill_role_grants',
  },
];
