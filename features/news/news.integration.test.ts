// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-news-detail-'));
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('findPublishedNewsBySlug', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'news-detail.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret-news-detail');
    execFileSync('npm', ['run', 'migrate'], {
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });

    const author = await payload.create({
      collection: 'users',
      data: {
        email: 'news-author@example.invalid',
        password: 'synthetic-password',
        displayName: 'Club Reporter',
        roles: ['editor'],
      },
      overrideAccess: true,
      context: { skipFirstUserBootstrap: true },
    });

    await payload.create({
      collection: 'news',
      data: {
        title: 'Published Match Story',
        slug: 'published-match-story',
        publishedAt: '2026-01-10T12:00:00.000Z',
        author: author.id,
        owner: author.id,
        _status: 'published',
        body: {
          root: {
            type: 'root',
            version: 1,
            direction: null,
            format: '',
            indent: 0,
            children: [
              {
                type: 'paragraph',
                version: 1,
                direction: null,
                format: '',
                indent: 0,
                textFormat: 0,
                textStyle: '',
                children: [
                  {
                    type: 'text',
                    version: 1,
                    text: 'Great victory',
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                  },
                ],
              },
            ],
          },
        },
      } as never,
      overrideAccess: true,
    });

    await payload.create({
      collection: 'news',
      draft: true,
      data: {
        title: 'Unpublished Draft Story',
        slug: 'unpublished-draft-story',
        author: author.id,
        owner: author.id,
        _status: 'draft',
      } as never,
      overrideAccess: true,
    });
  }, 120_000);

  afterAll(async () => {
    if (payload) {
      await payload.destroy();
    }
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it('returns published news without private author fields and hides drafts', async () => {
    const { findPublishedNewsBySlug } = await import('./data');
    const published = await findPublishedNewsBySlug(
      'published-match-story',
      payload,
    );
    expect(published).not.toBeNull();
    expect(published).toMatchObject({
      title: 'Published Match Story',
      slug: 'published-match-story',
      publishedAt: '2026-01-10T12:00:00.000Z',
      authorName: 'Club Reporter',
    });
    expect(JSON.stringify(published)).not.toContain(
      'news-author@example.invalid',
    );

    expect(
      await findPublishedNewsBySlug('unpublished-draft-story', payload),
    ).toBeNull();
    expect(
      await findPublishedNewsBySlug('missing-article', payload),
    ).toBeNull();
    expect(await findPublishedNewsBySlug('   ', payload)).toBeNull();
  });
});
