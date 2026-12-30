import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { resolveLegacyDrupalUserRedirectPath } from '@/features/team/legacy-user-redirect';
import { GET } from './route';

vi.mock('@/features/team/legacy-user-redirect', () => ({
  resolveLegacyDrupalUserRedirectPath: vi.fn(),
}));

describe('GET /drupal/user/[uid]', () => {
  it('returns HTTP 308 to /team/[id] for resolved public players', async () => {
    vi.mocked(resolveLegacyDrupalUserRedirectPath).mockResolvedValueOnce(
      '/team/12',
    );
    const request = new NextRequest('https://goldgetters.be/drupal/user/14');

    const response = await GET(request, {
      params: Promise.resolve({ uid: '14' }),
    });

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe(
      'https://goldgetters.be/team/12',
    );
  });

  it('returns HTTP 307 fallback to /team for unknown or non-public UIDs', async () => {
    vi.mocked(resolveLegacyDrupalUserRedirectPath).mockResolvedValueOnce(null);
    const request = new NextRequest('https://goldgetters.be/drupal/user/999');

    const response = await GET(request, {
      params: Promise.resolve({ uid: '999' }),
    });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://goldgetters.be/team',
    );
  });
});
