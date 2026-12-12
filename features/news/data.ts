import config from '@/payload.config';
import { getPayload } from 'payload';

export type PublicNewsArticle = {
  id: string;
  title: string;
  slug: string;
  publishedAt: string | null;
  authorName: string | null;
  body: unknown;
};

function readAuthorDisplayName(author: unknown): string | null {
  if (!author || typeof author !== 'object') {
    return null;
  }
  const displayName = (author as { displayName?: unknown }).displayName;
  return typeof displayName === 'string' && displayName.trim() !== ''
    ? displayName.trim()
    : null;
}

export async function findPublishedNewsBySlug(
  slug: string,
): Promise<PublicNewsArticle | null> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) {
    return null;
  }

  const payload = await getPayload({ config: await config });
  const result = await payload.find({
    collection: 'news',
    draft: false,
    where: {
      and: [
        { slug: { equals: normalizedSlug } },
        { _status: { equals: 'published' } },
      ],
    },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  });

  const doc = result.docs.at(0) as
    | {
        id?: unknown;
        title?: unknown;
        slug?: unknown;
        publishedAt?: unknown;
        author?: unknown;
        body?: unknown;
      }
    | undefined;

  if (!doc || typeof doc.title !== 'string' || typeof doc.slug !== 'string') {
    return null;
  }

  return {
    id:
      typeof doc.id === 'string' || typeof doc.id === 'number'
        ? String(doc.id)
        : '',
    title: doc.title,
    slug: doc.slug,
    publishedAt: typeof doc.publishedAt === 'string' ? doc.publishedAt : null,
    authorName: readAuthorDisplayName(doc.author),
    body: doc.body ?? null,
  };
}
