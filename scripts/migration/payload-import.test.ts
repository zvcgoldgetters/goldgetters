// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-import-cli-'));

afterAll(() => rmSync(directory, { recursive: true, force: true }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

function stubArgv(...args: string[]): void {
  vi.stubGlobal('process', {
    ...process,
    argv: ['node', 'payload-import.ts', ...args],
    env: process.env,
    stdout: process.stdout,
  });
}

function writeFixtureConfig(environment: string): string {
  const source = join(directory, `${environment}-teams.json`);
  const manifestPath = join(directory, `${environment}-manifest.json`);
  const configPath = join(directory, `${environment}-config.json`);
  const content = JSON.stringify([
    {
      ['source_type']: 'team',
      ['source_id']: '1',
      data: { name: 'Example' },
    },
  ]);
  writeFileSync(source, content);
  const manifest = JSON.stringify({
    ['schema_version']: 1,
    ['exported_at']: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path: source,
        size: Buffer.byteLength(content),
        sha256: createHash('sha256').update(content).digest('hex'),
      },
    ],
  });
  writeFileSync(manifestPath, manifest);
  writeFileSync(
    configPath,
    JSON.stringify({
      ['schema_version']: 1,
      environment,
      ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
      ['manifest_path']: manifestPath,
      collections: [{ name: 'teams', path: source }],
    }),
  );
  return configPath;
}

describe('Payload importer CLI guards', () => {
  it('requires PAYLOAD_MIGRATING=true before importing payload.config', async () => {
    const configPath = writeFixtureConfig('staging');
    const configLoaded = vi.fn();
    const getPayload = vi.fn();
    vi.doMock('payload', () => ({ getPayload }));
    vi.doMock('../../payload.config', () => {
      configLoaded();
      return { default: {} };
    });
    vi.stubEnv('PAYLOAD_MIGRATING', '');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
    stubArgv(configPath);
    vi.resetModules();

    await expect(import('./payload-import')).rejects.toThrow(
      'PAYLOAD_MIGRATING=true is required',
    );
    expect(configLoaded).not.toHaveBeenCalled();
    expect(getPayload).not.toHaveBeenCalled();
  });

  it('requires PAYLOAD_IMPORT_TRANSACTIONS=true before importing payload.config', async () => {
    const configPath = writeFixtureConfig('staging');
    const configLoaded = vi.fn();
    vi.doMock('../../payload.config', () => {
      configLoaded();
      return { default: {} };
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', '');
    stubArgv(configPath);
    vi.resetModules();

    await expect(import('./payload-import')).rejects.toThrow(
      'PAYLOAD_IMPORT_TRANSACTIONS=true is required',
    );
    expect(configLoaded).not.toHaveBeenCalled();
  });

  it('refuses production apply before importing payload.config', async () => {
    const configPath = writeFixtureConfig('production');
    const configLoaded = vi.fn();
    vi.doMock('../../payload.config', () => {
      configLoaded();
      return { default: {} };
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
    stubArgv(configPath, 'apply');
    vi.resetModules();

    await expect(import('./payload-import')).rejects.toThrow(
      'Production apply requires a separately approved cutover procedure',
    );
    expect(configLoaded).not.toHaveBeenCalled();
  });

  it('defaults to dry-run when apply is omitted and destroys payload', async () => {
    const configPath = writeFixtureConfig('staging');
    const destroy = vi.fn().mockResolvedValue(undefined);
    const getPayload = vi.fn().mockResolvedValue({ destroy });
    const runPayloadRecords = vi
      .fn()
      .mockResolvedValue({ runId: 'run-1', summary: { errors: 0 } });
    const stdoutSpy = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    vi.doMock('payload', () => ({ getPayload }));
    vi.doMock('../../payload.config', () => ({ default: { id: 'mock' } }));
    vi.doMock('./payload-run', () => ({ runPayloadRecords }));
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
    stubArgv(configPath);
    vi.resetModules();

    await import('./payload-import');

    expect(getPayload).toHaveBeenCalledWith({ config: { id: 'mock' } });
    expect(runPayloadRecords).toHaveBeenCalledWith(
      { destroy },
      expect.objectContaining({ dryRun: true, environment: 'staging' }),
    );
    expect(stdoutSpy).toHaveBeenCalledWith(
      '{"runId":"run-1","summary":{"errors":0}}\n',
    );
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
