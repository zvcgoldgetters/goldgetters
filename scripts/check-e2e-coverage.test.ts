// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const contact = 'components/goldgetters/sections/contact-form.tsx';
const theme = 'components/theme-toggle.tsx';
const generatedChunk = 'localhost-3000/_next/chunk.js';
const script = join(process.cwd(), 'scripts/check-e2e-coverage.mjs');

function check(summary: object) {
  const directory = mkdtempSync(join(tmpdir(), 'goldgetters-coverage-'));
  try {
    const path = join(directory, 'summary.json');
    writeFileSync(path, JSON.stringify(summary));
    return spawnSync(process.execPath, [script, path], { encoding: 'utf8' });
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

describe('browser coverage threshold', () => {
  it('counts loaded first-party sources and excludes generated bundles', () => {
    const result = check({
      [contact]: { lines: { total: 10, covered: 7 } },
      [theme]: { lines: { total: 10, covered: 7 } },
      [generatedChunk]: { lines: { total: 1000, covered: 0 } },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('70.00%');
  });

  it('fails when coverage is below the floor or required sources are missing', () => {
    const low = check({
      [contact]: { lines: { total: 10, covered: 5 } },
      [theme]: { lines: { total: 10, covered: 5 } },
    });
    expect(low.status).not.toBe(0);
    expect(low.stderr).toContain('below 60%');
    const missing = check({ [contact]: { lines: { total: 10, covered: 10 } } });
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain('Missing browser coverage');
  });
});
