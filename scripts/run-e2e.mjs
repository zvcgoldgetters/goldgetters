import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const playwright = spawnSync(
  process.execPath,
  ['node_modules/@playwright/test/cli.js', 'test', ...args],
  { stdio: 'inherit' },
);
if (playwright.status !== 0) {
  process.exit(playwright.status ?? 1);
}

// Focused local runs do not generate a representative coverage report.
if (args.length === 0 || process.env.CI) {
  const coverage = spawnSync(
    process.execPath,
    ['scripts/check-e2e-coverage.mjs'],
    { stdio: 'inherit' },
  );
  process.exit(coverage.status ?? 1);
}
