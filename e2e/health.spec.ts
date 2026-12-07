import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/api/health returns 200 with ok database status', async ({ request }) => {
  const response = await request.get('/api/health');

  expect(response.status()).toBe(OK_STATUS);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(await response.json()).toEqual({
    status: 'ok',
    database: 'ok',
  });
});
