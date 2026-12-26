import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  css: {
    // Components may import CSS modules whose styles are not relevant to unit
    // assertions. Avoid loading the app's Tailwind PostCSS config in Vitest.
    postcss: { plugins: [] },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    exclude: ['**/node_modules/**', '**/e2e/**', '**/.git/**'],
    reporters: process.env.CI ? ['default', 'junit'] : 'default',
    outputFile: {
      junit: 'test-results/vitest.xml',
    },
    coverage: {
      enabled: true,
      provider: 'custom',
      customProviderModule: 'vitest-monocart-coverage',
      include: [
        'app/**/api/**/*.{ts,tsx}',
        'features/**/*.{ts,tsx}',
        'lib/**/*.{ts,tsx}',
        'payload/**/*.{ts,tsx}',
      ],
      exclude: ['**/*.test.*', '**/*.integration.test.*'],
      thresholds: {
        statements: 88,
        branches: 82,
        functions: 95,
        lines: 88,
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './'),
      '@payload-config': resolve(__dirname, './payload.config.ts'),
    },
  },
});
