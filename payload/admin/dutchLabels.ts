import type {
  CollectionConfig,
  CollectionSlug,
  Field,
  GlobalConfig,
  GlobalSlug,
} from 'payload';
import type { Config as GeneratedConfig } from '@/payload-types';

type CollectionLabels = { singular: string; plural: string };
type CollectionData =
  GeneratedConfig['collections'][CollectionSlug<GeneratedConfig>];
type GlobalData = GeneratedConfig['globals'][GlobalSlug<GeneratedConfig>];
type MatchEvent = NonNullable<
  GeneratedConfig['collections']['matches']['events']
>[number];
type ModelData = CollectionData | GlobalData | MatchEvent;
type KeysOfUnion<T> = T extends T ? keyof T : never;
type ModelValueForKey<T, K extends PropertyKey> = T extends T
  ? K extends keyof T
    ? T[K]
    : never
  : never;
type FieldName = Extract<KeysOfUnion<ModelData>, string>;
type FieldValue<K extends FieldName> = ModelValueForKey<ModelData, K>;
type OptionLabels = Partial<{
  [K in FieldName]: Partial<Record<Extract<FieldValue<K>, string>, string>>;
}>;

const collectionLabels: Partial<
  Record<CollectionSlug<GeneratedConfig>, CollectionLabels>
> = {
  users: { singular: 'Gebruiker', plural: 'Gebruikers' },
  ['role-grants']: { singular: 'Roltoewijzing', plural: 'Roltoewijzingen' },
  players: { singular: 'Speler', plural: 'Spelers' },
  teams: { singular: 'Ploeg', plural: 'Ploegen' },
  venues: { singular: 'Locatie', plural: 'Locaties' },
  leagues: { singular: 'Competitie', plural: 'Competities' },
  seasons: { singular: 'Seizoen', plural: 'Seizoenen' },
  matches: { singular: 'Wedstrijd', plural: 'Wedstrijden' },
  ['team-events']: {
    singular: 'Ploegactiviteit',
    plural: 'Ploegactiviteiten',
  },
  reports: { singular: 'Wedstrijdverslag', plural: 'Wedstrijdverslagen' },
  previews: { singular: 'Voorbeschouwing', plural: 'Voorbeschouwingen' },
  news: { singular: 'Nieuwsbericht', plural: 'Nieuwsberichten' },
  albums: { singular: 'Fotoalbum', plural: 'Fotoalbums' },
  media: { singular: 'Mediabestand', plural: 'Mediabestanden' },
  bookings: { singular: 'Boeking', plural: 'Boekingen' },
  ['source-records']: { singular: 'Bronrecord', plural: 'Bronrecords' },
  ['import-runs']: { singular: 'Importreeks', plural: 'Importreeksen' },
};

const globalLabels: Partial<Record<GlobalSlug<GeneratedConfig>, string>> = {
  ['club-settings']: 'Clubinstellingen',
};

function hasOwn<T extends object>(value: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(value, key);
}

function getOwnValue<T extends object>(
  value: T,
  key: PropertyKey,
): T[keyof T] | undefined {
  return hasOwn(value, key) ? value[key] : undefined;
}

const fieldLabels: Partial<Record<FieldName, string>> = {
  name: 'Naam',
  title: 'Titel',
  date: 'Datum',
  user: 'Gebruiker',
  status: 'Status',
  shirtNumber: 'Rugnummer',
  photo: 'Foto',
  position: 'Positie',
  clubRole: 'Clubfunctie',
  licenseStatus: 'Licentiestatus',
  joinedAt: 'Aangesloten sinds',
  birthDate: 'Geboortedatum',
  slug: 'URL-pad',
  generateSlug: 'URL-pad automatisch invullen',
  league: 'Competitie',
  contactEmail: 'E-mailadres',
  contactPhone: 'Telefoonnummer',
  website: 'Website',
  image: 'Afbeelding',
  logo: 'Logo',
  kitImage: 'Uitrusting',
  address: 'Adres',
  mapUrl: 'Kaartlink',
  legacyVenueId: 'Oud locatie-ID',
  type: 'Type',
  teams: 'Ploegen',
  period: 'Periode',
  series: 'Reeks',
  rankingUrl: 'Rangschikkingslink',
  homeTeam: 'Thuisploeg',
  awayTeam: 'Bezoekersploeg',
  venue: 'Locatie',
  homeScore: 'Score thuisploeg',
  awayScore: 'Score bezoekersploeg',
  appearances: 'Opgekomen spelers',
  events: 'Wedstrijdgebeurtenissen',
  eventType: 'Gebeurtenis',
  ownGoal: 'Eigen doelpunt van',
  minute: 'Minuut',
  player: 'Speler',
  assistPlayer: 'Assistent',
  notes: 'Notities',
  team: 'Ploeg',
  description: 'Beschrijving',
  match: 'Wedstrijd',
  body: 'Inhoud',
  owner: 'Eigenaar',
  author: 'Auteur',
  publishedAt: 'Publicatiedatum',
  eventDate: 'Datum van de activiteit',
  photographer: 'Fotograaf',
  photos: "Foto's",
  alt: 'Alternatieve tekst',
  legacyFileId: 'Oud bestands-ID',
  uploadedBy: 'Geüpload door',
  category: 'Categorie',
  amount: 'Bedrag',
  season: 'Seizoen',
  note: 'Opmerking',
  sourceId: 'Bron-ID',
  sourceType: 'Brontype',
  sourceUpdatedAt: 'Laatst gewijzigd in bron',
  targetCollection: 'Doelcollectie',
  targetId: 'Doel-ID',
  importRun: 'Importreeks',
  runId: 'Reeks-ID',
  manifestId: 'Manifest-ID',
  environment: 'Omgeving',
  dryRun: 'Proefuitvoering',
  startedAt: 'Gestart op',
  finishedAt: 'Beëindigd op',
  summary: 'Samenvatting',
  roles: 'Rollen',
  displayName: 'Weergavenaam',
  clubName: 'Clubnaam',
  currentTeam: 'Huidige ploeg',
  currentSeason: 'Huidig seizoen',
  currentLeague: 'Huidige competitie',
  defaultVenue: 'Standaardlocatie',
  timezone: 'Tijdzone',
};

const optionLabels: OptionLabels = {
  status: {
    active: 'Actief',
    reserve: 'Reserve',
    inactive: 'Inactief',
    historical: 'Historisch',
    scheduled: 'Gepland',
    played: 'Gespeeld',
    postponed: 'Uitgesteld',
    cancelled: 'Geannuleerd',
    planned: 'Gepland',
    confirmed: 'Bevestigd',
    paid: 'Betaald',
    running: 'Bezig',
    completed: 'Voltooid',
    failed: 'Mislukt',
  },
  position: {
    goalkeeper: 'Doelman',
    outfield: 'Veldspeler',
  },
  clubRole: {
    captain: 'Kapitein',
    chairman: 'Voorzitter',
    secretary: 'Secretaris',
    webmaster: 'Webmaster',
    player: 'Speler',
  },
  licenseStatus: {
    player: 'Speler',
    none: 'Geen',
  },
  type: {
    training: 'Training',
    tournament: 'Toernooi',
    other: 'Andere',
  },
  eventType: {
    goal: 'Doelpunt',
    ['yellow-card']: 'Gele kaart',
    ['red-card']: 'Rode kaart',
  },
  ownGoal: {
    none: 'Geen',
    goldgetters: 'Goldgetters',
    opponent: 'Tegenstander',
  },
};

function getOptionLabel(
  fieldName: string,
  optionValue: string,
): string | undefined {
  const labels = getOwnValue(optionLabels, fieldName);
  if (!labels) {
    return undefined;
  }

  const label: unknown = Object.entries(labels).find(
    ([candidate]) => candidate === optionValue,
  )?.[1];
  return typeof label === 'string' ? label : undefined;
}

const fieldDescriptions: Partial<Record<FieldName, string>> = {
  appearances:
    'Bevestigde spelers die aan deze wedstrijd deelnamen; gebruikt voor officiële deelnamestatistieken.',
  events:
    'Doelpunten, assists, eigen doelpunten en kaarten in chronologische volgorde.',
  sourceId: 'Stabiele ID uit de Drupal-bronexport (uniek per brontype).',
  sourceType:
    'Type bronrecord (bijvoorbeeld gebruiker, bestand of nodebundel); samen met de bron-ID uniek.',
  sourceUpdatedAt:
    'Ruwe tijdstempel uit Drupal. Normaliseer deze in importworkflows vóór zoekopdrachten op datum.',
};

function translateField(field: Field): Field {
  const source = field as unknown as Record<string, unknown>;
  if (typeof source.name !== 'string') {
    if (Array.isArray(source.fields)) {
      return {
        ...field,
        fields: (source.fields as Field[]).map(translateField),
      } as Field;
    }
    if (Array.isArray(source.tabs)) {
      return {
        ...field,
        tabs: (source.tabs as { fields: Field[] }[]).map((tab) => ({
          ...tab,
          fields: tab.fields.map(translateField),
        })),
      } as Field;
    }
    return field;
  }

  const name = source.name;
  const currentAdmin =
    typeof source.admin === 'object' && source.admin
      ? (source.admin as Record<string, unknown>)
      : undefined;
  const description = getOwnValue(fieldDescriptions, name);
  const admin = {
    ...(currentAdmin ?? {}),
    ...(description ? { description } : {}),
  };
  const options = Array.isArray(source.options)
    ? (source.options as unknown[]).map((option) => {
        if (typeof option === 'string') {
          return {
            label: getOptionLabel(name, option) ?? option,
            value: option,
          };
        }
        if (
          typeof option === 'object' &&
          option !== null &&
          'value' in option
        ) {
          const optionObject = option as { value: string; label?: string };
          return {
            ...optionObject,
            label:
              getOptionLabel(name, optionObject.value) ?? optionObject.label,
          };
        }
        return option;
      })
    : undefined;
  const fields = Array.isArray(source.fields)
    ? (source.fields as Field[]).map(translateField)
    : undefined;
  const tabs = Array.isArray(source.tabs)
    ? (source.tabs as { fields: Field[] }[]).map((tab) => ({
        ...tab,
        fields: tab.fields.map(translateField),
      }))
    : undefined;

  return {
    ...field,
    label: getOwnValue(fieldLabels, name) ?? name,
    ...(currentAdmin || description ? { admin } : {}),
    ...(options ? { options } : {}),
    ...(name === 'events'
      ? { labels: { singular: 'Gebeurtenis', plural: 'Gebeurtenissen' } }
      : {}),
    ...(fields ? { fields } : {}),
    ...(tabs ? { tabs } : {}),
  } as unknown as Field;
}

export function withDutchAdminLabels<
  TSlug extends CollectionSlug<GeneratedConfig>,
>(collection: CollectionConfig<TSlug>): CollectionConfig<TSlug> {
  const labels = hasOwn(collectionLabels, collection.slug)
    ? collectionLabels[collection.slug]
    : undefined;

  return {
    ...collection,
    ...(labels ? { labels } : {}),
    fields: collection.fields.map(translateField),
  };
}

export function withDutchGlobalLabels<
  TSlug extends GlobalSlug<GeneratedConfig>,
>(global: GlobalConfig<TSlug>): GlobalConfig<TSlug> {
  return {
    ...global,
    label: hasOwn(globalLabels, global.slug)
      ? globalLabels[global.slug]
      : global.label,
    fields: global.fields.map(translateField),
  };
}
