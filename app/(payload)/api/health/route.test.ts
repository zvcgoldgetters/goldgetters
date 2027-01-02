import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCount = vi.fn();

vi.mock('@/payload/config/requestPayloadConfig', () => ({
  getRequestPayloadConfig: () => Promise.resolve({}),
}));

vi.mock('payload', () => ({
  getPayload: vi.fn(() =>
    Promise.resolve({
      count: mockCount,
    }),
  ),
}));

const HTTP_OK = 200;
const HTTP_SERVICE_UNAVAILABLE = 503;

describe('GET /api/health', () => {
  beforeEach(() => {
    mockCount.mockReset();
  });

  it('returns 200 ok when Payload and database probe succeeds', async () => {
    mockCount.mockResolvedValue({ totalDocs: 0 });
    const { GET } = await import('./route');

    const response = await GET();
    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      status: 'ok',
      database: 'ok',
    });
  });

  it('returns 503 unavailable without leaking error details when probe fails', async () => {
    mockCount.mockRejectedValue(new Error('secret db connection string'));
    const { GET } = await import('./route');

    const response = await GET();
    expect(response.status).toBe(HTTP_SERVICE_UNAVAILABLE);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body: unknown = await response.json();
    expect(body).toEqual({
      status: 'error',
      database: 'unavailable',
    });
    expect(JSON.stringify(body)).not.toContain('secret db connection string');
  });
});
