import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowRolesOrActivePlayer,
  createCollectionAccess,
  isTreasurer,
} from '../access/roles';
import { relationship } from './shared';

export const Bookings: CollectionConfig = {
  slug: 'bookings',
  admin: {
    group: ADMIN_GROUPS.finance,
    useAsTitle: 'category',
    defaultColumns: [
      'category',
      'status',
      'amount',
      'date',
      'season',
      'player',
    ],
  },
  access: createCollectionAccess({
    read: allowRolesOrActivePlayer(['administrator', 'treasurer']),
    create: isTreasurer,
    update: isTreasurer,
    delete: isTreasurer,
  }),
  fields: [
    {
      name: 'date',
      type: 'date',
      admin: {
        description: 'Laat leeg voor een open boeking zonder geplande datum.',
      },
    },
    {
      name: 'category',
      type: 'select',
      options: [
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
      ],
    },
    { name: 'amount', type: 'number' },
    {
      name: 'status',
      type: 'select',
      options: ['planned', 'confirmed', 'cancelled', 'paid'],
    },
    relationship('season', 'seasons'),
    relationship('player', 'players'),
    relationship('match', 'matches'),
    { name: 'note', type: 'textarea' },
  ],
};
