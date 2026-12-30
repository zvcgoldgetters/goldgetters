import pellegrimsBase from '@pellegrims/eslint-config-base';
import { plugin as shadcn } from '@shadcn/lint';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

// Reuse the base plugins because ESLint 10 rejects duplicate plugin registrations.
const basePlugins = pellegrimsBase.reduce(
  (plugins, config) => ({ ...plugins, ...config.plugins }),
  {},
);

const withSharedPlugins = (config) =>
  config.plugins
    ? {
        ...config,
        plugins: {
          ...config.plugins,
          ...(config.plugins.import ? { import: basePlugins.import } : {}),
          ...(config.plugins['@typescript-eslint']
            ? { '@typescript-eslint': basePlugins['@typescript-eslint'] }
            : {}),
        },
      }
    : config;

const eslintConfig = [
  ...pellegrimsBase,
  ...nextCoreWebVitals.map(withSharedPlugins),
  ...nextTypescript.map(withSharedPlugins),
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: { shadcn },
    rules: {
      'shadcn/no-restyle': [
        'error',
        {
          allow: ['layout'],
          contracts: [
            { pattern: '^Button$', allow: ['layout', 'rounded-full'] },
          ],
        },
      ],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': ['error', { allow: ['layout'] }],
      'shadcn/no-inline-styles': 'error',
      'shadcn/require-static-classes': 'error',
      'shadcn/no-unknown-classes': 'error',
    },
  },
  {
    files: [
      'components/ui/**',
      'components/goldgetters/design/**',
      'components/goldgetters/layout/**',
    ],
    rules: {
      'shadcn/no-restyle': 'off',
      'shadcn/no-arbitrary-values': 'off',
      'shadcn/require-static-classes': 'off',
    },
  },
  {
    files: [
      'components/goldgetters/site/**/*.{js,jsx,ts,tsx}',
      'components/goldgetters/sections/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='className']",
          message:
            'Move Tailwind classes to a reusable component in components/goldgetters/design/.',
        },
        {
          selector: "JSXAttribute[name.name='style']",
          message:
            'Move custom styles to a reusable component in components/goldgetters/design/.',
        },
      ],
    },
  },
  {
    files: ['app/(payload)/admin/**/*.tsx', 'app/(payload)/layout.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off',
    },
  },
  {
    files: [
      'migrations/**/*.ts',
      'payload/collections/**/*.ts',
      'playwright.config.ts',
      'vitest.config.ts',
    ],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    ignores: [
      'node_modules/**',
      'coverage/**',
      '.next/**',
      'out/**',
      'build/**',
      'migrations/**',
      'app/(payload)/admin/importMap.js',
      'public/sw.js',
      'next-env.d.ts',
    ],
  },
];

export default eslintConfig;
