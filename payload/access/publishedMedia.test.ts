import type { PayloadRequest } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import { readPublishedMedia } from './publishedMedia';

const mergedMediaFields = {
  players: { config: { fields: [{ name: 'photo' }] } },
  teams: {
    config: {
      fields: [{ name: 'image' }, { name: 'logo' }, { name: 'kitImage' }],
    },
  },
};

function makeRequest(linkedCollection: string | undefined): PayloadRequest {
  const find = vi.fn(({ collection }: { collection: string }) => {
    const docsByCollection = {
      media: [{ id: 41, mimeType: 'image/png' }],
      [linkedCollection ?? '']: [{ id: 7 }],
    };
    const docs = docsByCollection[collection as keyof typeof docsByCollection];
    return Promise.resolve({ docs: docs ?? [] });
  });

  return {
    payload: {
      collections: mergedMediaFields,
      find,
    },
    user: null,
  } as unknown as PayloadRequest;
}

describe('published media access integration', () => {
  it('keeps player and team media public after either PR supplies the schema fields', async () => {
    await Promise.all(
      ['players', 'teams'].map(async (linkedCollection) => {
        const req = makeRequest(linkedCollection);
        const result = await readPublishedMedia({
          data: { filename: 'w480-player.png' },
          isReadingStaticFile: true,
          req,
        });

        expect(result).toEqual({ id: { equals: 41 } });
      }),
    );
  });

  it('keeps responsive variants private when no public record references them', async () => {
    const result = await readPublishedMedia({
      data: { filename: 'w480-unreferenced.png' },
      isReadingStaticFile: true,
      req: makeRequest(undefined),
    });

    expect(result).toBe(false);
  });

  it('projects scalar fields for public-reference checks so missing relation tables cannot break media delivery', async () => {
    const find = vi.fn(({ collection }: { collection: string }) => {
      const docsByCollection: Record<string, unknown[]> = {
        media: [{ id: 42, mimeType: 'image/webp' }],
        venues: [{ id: 9 }],
        teams: [{ id: 7 }],
      };
      return Promise.resolve({
        docs: docsByCollection[collection] ?? [],
      });
    });
    const req = {
      payload: {
        collections: {
          ...mergedMediaFields,
          leagues: { config: { fields: [{ name: 'logo' }] } },
        },
        find,
      },
      user: null,
    } as unknown as PayloadRequest;

    const result = await readPublishedMedia({
      data: { filename: 'w960-team.webp' },
      isReadingStaticFile: true,
      req,
    });

    expect(result).toEqual({ id: { equals: 42 } });
    const publicQueries = find.mock.calls
      .map(([query]) => query as { collection: string; select: unknown })
      .filter(({ collection }) => collection !== 'media');
    expect(publicQueries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          collection: 'teams',
          select: { name: true },
        }),
        expect.objectContaining({
          collection: 'venues',
          select: { name: true },
        }),
        expect.objectContaining({
          collection: 'matches',
          select: { title: true },
        }),
      ]),
    );
  });
});
