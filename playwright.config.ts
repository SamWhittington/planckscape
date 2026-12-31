import { defineConfig, devices } from '@playwright/test';
import { CARD, firefoxHome } from './e2e/browsers.ts';

/** Another port lets several checkouts run their tests at once. */
const PORT = Number(process.env.PORT ?? 4411);
const CI = Boolean(process.env.CI);
/** Without a graphics card, as on CI's Linux machines, Chromium draws by software. */
const SOFT = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const chromium = {
  channel: 'chromium',
  launchOptions: { args: process.platform === 'darwin' ? CARD : SOFT },
};

export default defineConfig({
  testMatch: ['e2e/*.spec.ts', 'src/views/*/*.spec.ts'],
  // Other checkouts lie in hidden folders of this one.
  testIgnore: `${import.meta.dirname}/.*/**`,
  timeout: CI ? 240_000 : 90_000,
  expect: { timeout: CI ? 90_000 : 20_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // The browsers share one graphics card.
  workers: CI ? 2 : 4,
  reporter: CI ? [['github'], ['line']] : 'line',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'chromium', use: chromium },
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'firefox', use: { browserName: 'firefox', launchOptions: { env: firefoxHome() } } },
    {
      name: 'phone',
      use: {
        ...devices['iPhone 15'],
        ...chromium,
        browserName: 'chromium',
        reducedMotion: 'reduce',
      },
    },
  ],
  webServer: {
    command: `npx vite build --logLevel warn && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !CI,
  },
});
