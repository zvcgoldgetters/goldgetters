import { resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ overrideConfigFile: resolve('eslint.config.mjs') });

async function lintAs(filePath: string, source: string) {
  const [result] = await eslint.lintText(source, {
    filePath: resolve(filePath),
  });

  return result.messages;
}

describe('Goldgetters component styling boundary', () => {
  it('rejects className in feature components', async () => {
    const messages = await lintAs(
      'features/news/news-list.tsx',
      'export function Probe() { return <div className="p-4" />; }',
    );
    expect(
      messages.some((message) => message.ruleId === 'no-restricted-syntax'),
    ).toBe(true);
  }, 60_000);

  it('rejects className and style props in site and section components', async () => {
    const messages = await lintAs(
      'components/goldgetters/site/footer.test.tsx',
      'export function Probe() { return <div className="p-4" style={{ color: "red" }} />; }',
    );

    expect(
      messages.filter((message) => message.ruleId === 'no-restricted-syntax'),
    ).toHaveLength(2);
  }, 60_000);

  it('allows design components to define their classes', async () => {
    const messages = await lintAs(
      'components/goldgetters/design/footer.tsx',
      'export function Probe() { return <div className="p-4" />; }',
    );

    expect(
      messages.some((message) => message.ruleId === 'no-restricted-syntax'),
    ).toBe(false);
  });
});

describe('directory boundaries', () => {
  it('rejects framework imports in lib', async () => {
    const messages = await lintAs(
      'lib/matches.ts',
      "import type { Metadata } from 'next';",
    );
    expect(
      messages.some((message) => message.ruleId === 'no-restricted-imports'),
    ).toBe(true);
  }, 60_000);

  it('rejects feature imports from shared components, including relative paths', async () => {
    const messages = await lintAs(
      'components/ui/button.tsx',
      "import { validateContactPayload } from '../../features/contact/schema';",
    );
    expect(
      messages.some(
        (message) => message.ruleId === 'import/no-restricted-paths',
      ),
    ).toBe(true);
  }, 60_000);

  it('allows shared helpers in features', async () => {
    const messages = await lintAs(
      'features/contact/schema.ts',
      "import { toNonEmptyStringOrNull } from '@/lib/value-normalization';",
    );
    expect(
      messages.some(
        (message) => message.ruleId === 'import/no-restricted-paths',
      ),
    ).toBe(false);
  }, 60_000);
});
