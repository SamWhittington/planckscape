import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { shaders } from './src/kernel/plugin.ts';
import { prose } from './src/kernel/prose.ts';
import { CARD, firefoxHome } from './e2e/browsers.ts';

export default defineConfig({
  base: './',
  plugins: [shaders(), prose(), react()],
  worker: { format: 'es', plugins: () => [shaders()] },
  build: {
    target: 'es2023',
    manifest: true,
    // What a view shares with the page has long been loaded: only its styles are fetched ahead.
    modulePreload: {
      polyfill: false,
      resolveDependencies: (_, files, { hostType }) =>
        hostType === 'html' ? files : files.filter((f) => f.endsWith('.css')),
    },
    // three.js alone is this large; compressed it is a quarter. The budget is in scripts/budgets.mjs.
    chunkSizeWarningLimit: 1000,
    // The posters are loaded with the gallery, however small they are.
    assetsInlineLimit: (file) => (file.endsWith('.webp') ? false : undefined),
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts', 'scripts/*.test.mjs'],
          exclude: ['src/**/*.gpu.test.ts'],
          // To catch what hangs: a slow machine takes its time.
          testTimeout: 300_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'gpu',
          include: ['src/**/*.gpu.test.ts'],
          testTimeout: 120_000,
          // Pictures count in frames, of which a busy card gives few.
          expect: { poll: { timeout: 40_000 } },
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [
              {
                browser: 'chromium',
                provider: playwright({ launchOptions: { channel: 'chromium', args: CARD } }),
              },
              { browser: 'webkit' },
              {
                browser: 'firefox',
                provider: playwright({ launchOptions: { env: firefoxHome() } }),
              },
            ],
          },
        },
      },
    ],
  },
});
