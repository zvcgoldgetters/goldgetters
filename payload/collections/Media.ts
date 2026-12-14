import type { CollectionConfig } from 'payload';
import {
  allowEditorialOwnerOrAdmin,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isEditorial,
} from '../access/roles';
import { immutableOwnerField } from './shared';
import { validateMediaImageUpload } from '../media/validateMediaImageUpload';
import { readPublishedMedia } from '../access/publishedMedia';
import { applyPrivateMediaResponseHeaders } from '../media/privateMediaResponseHeaders';

export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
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
    beforeOperation: [validateMediaImageUpload],
  },
  upload: {
    crop: false,
    focalPoint: false,
    modifyResponseHeaders: applyPrivateMediaResponseHeaders,
    imageSizes: [480, 960, 1600].map((width) => ({
      name: `w${width}`,
      width,
      height: undefined,
      withoutEnlargement: true,
      formatOptions: { format: 'webp' as const, options: { quality: 80 } },
    })),
    mimeTypes: ['image/*', 'application/pdf', 'video/*'],
    pasteURL: false,
  },
  fields: [
    { name: 'alt', type: 'text' },
    { name: 'legacyFileId', type: 'number' },
    immutableOwnerField('uploadedBy'),
  ],
};
