export const ADMIN_GROUPS = {
  content: 'Inhoud',
  clubCompetition: 'Club / Competitie',
  media: 'Media',
  finance: 'Financiën',
  systemMigration: 'Systeem / Migratie',
} as const;

export type AdminGroup = (typeof ADMIN_GROUPS)[keyof typeof ADMIN_GROUPS];
