import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const secret = 'unique-sensitive-value-that-must-not-be-printed';
const validEnv = {
  ['PAYLOAD_SECRET']: secret,
  ['PAYLOAD_SERVER_URL']: 'https://private-url.example.test',
  ['DATABASE_URI']: 'libsql://private-database.example.test',
  ['DATABASE_AUTH_TOKEN']: 'private-database-token',
};

function runCheck(env: Record<string, string>) {
  return spawnSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/check-production-env.ts'],
    {
      cwd: process.cwd(),
      env: env as NodeJS.ProcessEnv,
      encoding: 'utf8',
    },
  );
}

describe('production environment command', () => {
  it('reports missing configuration and fails without revealing values', () => {
    const result = runCheck({
      ...validEnv,
      ['PAYLOAD_SECRET']: 'weak-private',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PAYLOAD_SECRET must be at least');
    expect(result.stderr).toContain('Warning: SMTP is not configured.');
    [...Object.values(validEnv), 'weak-private'].forEach((value) => {
      expect(result.stdout + result.stderr).not.toContain(value);
    });
  });

  it('succeeds with valid required settings, reports warnings, and hides values', () => {
    const result = runCheck(validEnv);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      'Production environment validation passed.',
    );
    expect(result.stderr).toContain('Warning: SMTP is not configured.');
    Object.values(validEnv).forEach((value) => {
      expect(result.stdout + result.stderr).not.toContain(value);
    });
  });

  it('fails and names missing settings for an empty environment', () => {
    const result = runCheck({});
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PAYLOAD_SECRET is required');
    expect(result.stderr).toContain('DATABASE_URI or DATABASE_URL is required');
  });

  it.each([
    'file:./example.db',
    'libsql://db.example.test',
    'http://db.example.test',
    'https://db.example.test',
    'ws://db.example.test',
    'wss://db.example.test',
    ':memory:',
  ])('accepts supported database scheme in %s', (databaseUri) => {
    const result = runCheck({ ...validEnv, ['DATABASE_URI']: databaseUri });
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).not.toContain(databaseUri);
  });

  it('rejects unsupported database schemes without exposing the URL', () => {
    const databaseUri =
      'postgresql://private-user:private-password@private-host/db';
    const result = runCheck({ ...validEnv, ['DATABASE_URI']: databaseUri });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('must be a valid libSQL database URL');
    expect(result.stdout + result.stderr).not.toContain(databaseUri);
    expect(result.stdout + result.stderr).not.toContain('private-password');
  });

  it('checks DATABASE_URL when DATABASE_URI is empty', () => {
    const result = runCheck({
      ...validEnv,
      ['DATABASE_URI']: '',
      ['DATABASE_URL']: 'postgresql://private-host/db',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('must be a valid libSQL database URL');
    expect(result.stdout + result.stderr).not.toContain('private-host');
  });

  it.each([
    'https:private-host/db',
    'libsql://private-host/db#private-fragment',
    'https://private-host/db?unknown=private-query',
    'libsql://private-host/db?tls=0',
    'https://private-host/db?tls=0',
    'http://private-host/db?tls=1',
    'file://private-host/db',
    'file://localhost:123/db',
    'file://private-user:private-password@localhost/db',
    'file:private%ZZ.db',
  ])(
    'rejects malformed database URL without exposing values',
    (databaseUri) => {
      const result = runCheck({ ...validEnv, ['DATABASE_URI']: databaseUri });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('must be a valid libSQL database URL');
      expect(result.stdout + result.stderr).not.toContain(databaseUri);
      expect(result.stdout + result.stderr).not.toContain('private-');
    },
  );
});
