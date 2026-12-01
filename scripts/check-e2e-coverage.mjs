import { readFileSync } from 'node:fs';

// Browser coverage contains only loaded client-side code; server and Payload
// access rules are covered separately by integration tests.
const minimumLineCoverage = 60;
const requiredSources = [
  'components/goldgetters/sections/contact-form.tsx',
  'components/theme-toggle.tsx',
];
const summaryPath = process.argv[2] ?? 'monocart-report/coverage-summary.json';
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));

requiredSources.forEach((source) => {
  if (!summary[source]?.lines?.total) {
    throw new Error(`Missing browser coverage for ${source}`);
  }
});

const sourceEntries = Object.entries(summary).filter(([path]) =>
  /^(app|components|lib)\//.test(path),
);
const totals = sourceEntries.reduce(
  (result, [, entry]) => {
    const lines = entry.lines;
    if (
      !lines ||
      !Number.isFinite(lines.total) ||
      !Number.isFinite(lines.covered) ||
      lines.total < 0 ||
      lines.covered < 0 ||
      lines.covered > lines.total
    ) {
      throw new Error('Invalid browser line coverage');
    }
    return {
      total: result.total + lines.total,
      covered: result.covered + lines.covered,
    };
  },
  { total: 0, covered: 0 },
);
if (totals.total === 0) {
  throw new Error('No first-party browser coverage found');
}
const percentage = (100 * totals.covered) / totals.total;
if (percentage < minimumLineCoverage) {
  throw new Error(
    `Browser line coverage ${percentage.toFixed(2)}% is below ${minimumLineCoverage}%`,
  );
}
process.stdout.write(
  `First-party loaded browser line coverage: ${percentage.toFixed(2)}% (minimum ${minimumLineCoverage}%)\n`,
);
