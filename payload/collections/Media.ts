import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowEditorialOwnerOrAdmin,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isEditorial,
} from '../access/roles';
import { immutableOwnerField } from './shared';
import { validateMediaImageUpload } from '../media/validateMediaImageUpload';
import { hydrateMediaFileForEdit } from '../media/hydrateMediaFileForEdit';
import { readPublishedMedia } from '../access/publishedMedia';
import { applyPrivateMediaResponseHeaders } from '../media/privateMediaResponseHeaders';
import {
  revalidateMediaAfterChange,
  revalidateMediaAfterDelete,
} from './revalidation';

export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
    group: ADMIN_GROUPS.media,
    useAsTitle: 'filename',
    hidden: hideFromAdminUnlessRoles(['administrator', 'editor']),
  },
  access: createCollectionAccess({
    read: readPublishedMedia,
    create: isEditorial,
    update: allowEditorialOwnerOrAdmin('uploadedBy'),
    delete: allowEditorialOwnerOrAdmin('uploadedBy'),
  }),
  hooks: {
    beforeOperation: [hydrateMediaFileForEdit, validateMediaImageUpload],
    afterChange: [revalidateMediaAfterChange],
    afterDelete: [revalidateMediaAfterDelete],
  },
  upload: {
    crop: false,
    focalPoint: true,
    modifyResponseHeaders: applyPrivateMediaResponseHeaders,
    imageSizes: [480, 960, 1600].map((width) => ({
      name: `w${width}`,
      width,
      height: undefined,
      fit: 'inside',
      withoutEnlargement: true,
      formatOptions: { format: 'webp' as const, options: { quality: 80 } },
    })),
    mimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'video/*',
    ],
    pasteURL: false,
  },
  fields: [
    { name: 'alt', type: 'text' },
    { name: 'legacyFileId', type: 'number' },
    immutableOwnerField('uploadedBy'),
  ],
};
