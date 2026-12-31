import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { shaders } from './src/kernel/plugin.ts';
import { CARD, firefoxHome } from './e2e/browsers.ts';

export default defineConfig({
  base: './',
  plugins: [shaders(), react()],
  worker: { format: 'es', plugins: () => [shaders()] },
  build: { target: 'es2023', chunkSizeWarningLimit: 600 },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.gpu.test.ts'],
          testTimeout: 60_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'gpu',
          include: ['src/**/*.gpu.test.ts'],
          testTimeout: 60_000,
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
