import { describe, expect, it } from 'vitest';
import { Albums } from '../collections/Albums';
import { Bookings } from '../collections/Bookings';
import { ImportRuns } from '../collections/ImportRuns';
import { Leagues } from '../collections/Leagues';
import { Matches } from '../collections/Matches';
import { Media } from '../collections/Media';
import { News } from '../collections/News';
import { Previews } from '../collections/Previews';
import { Players } from '../collections/Players';
import { Reports } from '../collections/Reports';
import { RoleGrants } from '../collections/RoleGrants';
import { Seasons } from '../collections/Seasons';
import { SourceRecords } from '../collections/SourceRecords';
import { Teams } from '../collections/Teams';
import { TeamEvents } from '../collections/TeamEvents';
import { Users } from '../collections/Users';
import { Venues } from '../collections/Venues';
import { clubSettings } from '../globals/ClubSettings';
import { withDutchAdminLabels, withDutchGlobalLabels } from './dutchLabels';
import { en } from 'payload/i18n/en';
import { nl } from 'payload/i18n/nl';

function translationPaths(value: unknown, path = ''): string[] {
  if (typeof value === 'string') {
    return [path];
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    translationPaths(child, path ? `${path}.${key}` : key),
  );
}

describe('Dutch Payload Admin labels', () => {
  it('sets Dutch singular and plural collection labels without changing slugs', () => {
    const translated = withDutchAdminLabels(Players);

    expect(translated.slug).toBe('players');
    expect(translated.labels).toEqual({
      singular: 'Speler',
      plural: 'Spelers',
    });
  });

  it('translates fields and stored select values without changing their values', () => {
    const translated = withDutchAdminLabels(Players);
    const status = translated.fields.find(
      (field) => 'name' in field && field.name === 'status',
    );

    expect(status).toMatchObject({
      name: 'status',
      label: 'Status',
      options: [
        { label: 'Actief', value: 'active' },
        { label: 'Reserve', value: 'reserve' },
        { label: 'Inactief', value: 'inactive' },
        { label: 'Historisch', value: 'historical' },
      ],
    });
  });

  it('translates nested match event labels and editorial descriptions', () => {
    const translated = withDutchAdminLabels(Matches);
    const events = translated.fields.find(
      (field) => 'name' in field && field.name === 'events',
    );

    expect(events).toMatchObject({
      label: 'Wedstrijdgebeurtenissen',
      labels: { singular: 'Gebeurtenis', plural: 'Gebeurtenissen' },
      admin: {
        description:
          'Doelpunten, assists, eigen doelpunten en kaarten in chronologische volgorde.',
      },
    });
  });

  it('translates collection and global navigation labels', () => {
    expect(withDutchAdminLabels(Bookings).labels).toEqual({
      singular: 'Boeking',
      plural: 'Boekingen',
    });
    expect(withDutchAdminLabels(Albums).labels).toEqual({
      singular: 'Fotoalbum',
      plural: 'Fotoalbums',
    });
    expect(withDutchGlobalLabels(clubSettings).label).toBe('Clubinstellingen');
  });

  it('gives every configured collection field a Dutch editor label', () => {
    const collections = [
      Users,
      RoleGrants,
      Players,
      Teams,
      Venues,
      Leagues,
      Seasons,
      Matches,
      TeamEvents,
      Reports,
      Previews,
      News,
      Albums,
      Media,
      Bookings,
      SourceRecords,
      ImportRuns,
    ];
    const unresolved = collections.flatMap((collection) => {
      const findUntranslated = (fields: typeof collection.fields): string[] =>
        fields.flatMap((field) => {
          const own =
            'name' in field &&
            typeof field.label === 'string' &&
            field.label === field.name
              ? [`${collection.slug}.${field.name}`]
              : [];
          const nested = (() => {
            if ('fields' in field && Array.isArray(field.fields)) {
              return findUntranslated(field.fields);
            }
            if ('tabs' in field && Array.isArray(field.tabs)) {
              return field.tabs.flatMap((tab) => findUntranslated(tab.fields));
            }
            return [];
          })();
          return [...own, ...nested];
        });
      return findUntranslated(withDutchAdminLabels(collection).fields);
    });

    expect(unresolved).toEqual([]);
  });

  it('uses the complete bundled Dutch translation for Payload built-in UI', () => {
    const englishPaths = translationPaths(en.translations);
    const dutchPaths = new Set(translationPaths(nl.translations));

    expect(englishPaths.length).toBeGreaterThan(0);
    expect(englishPaths.filter((path) => !dutchPaths.has(path))).toEqual([]);
  });
});
