// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPayloadInput } from './payload-input';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-import-input-'));
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('Payload importer input', () => {
  it('only reads collections covered by a matching artifact checksum', async () => {
    const source = join(directory, 'teams.json');
    const config = join(directory, 'config.json');
    const manifestPath = join(directory, 'manifest.json');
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
    const raw = {
      ['schema_version']: 1,
      environment: 'local',
      ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
      ['manifest_path']: manifestPath,
      collections: [{ name: 'teams', path: source }],
    };
    writeFileSync(config, JSON.stringify(raw));
    expect((await loadPayloadInput(config)).records).toHaveLength(1);
    const unsafeContent = JSON.stringify([
      {
        ['source_type']: 'team',
        ['source_id']: '1',
        data: { name: 'Example', league: 42 },
      },
    ]);
    const unsafeManifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: source,
          size: Buffer.byteLength(unsafeContent),
          sha256: createHash('sha256').update(unsafeContent).digest('hex'),
        },
      ],
    });
    writeFileSync(source, unsafeContent);
    writeFileSync(manifestPath, unsafeManifest);
    writeFileSync(
      config,
      JSON.stringify({
        ...raw,
        ['manifest_id']: `sha256:${createHash('sha256').update(unsafeManifest).digest('hex')}`,
      }),
    );
    await expect(loadPayloadInput(config)).rejects.toThrow(
      'Relationship values must use source references',
    );
    writeFileSync(manifestPath, manifest);
    writeFileSync(config, JSON.stringify(raw));
    writeFileSync(source, '[]');
    await expect(loadPayloadInput(config)).rejects.toThrow('mismatch');
    writeFileSync(manifestPath, '{}');
    await expect(loadPayloadInput(config)).rejects.toThrow(
      'Manifest ID mismatch',
    );
  });
});
