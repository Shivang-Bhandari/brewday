import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/*
 * Wave 3 brief section 4: mobile viewports (iPhone-sized and a mid-range Android size)
 * in Chromium and WebKit, in the Asia/Kolkata time zone. Tests that need a date fix the
 * clock themselves (e2e/support/brewday.ts: Monday 14 Dec 2026, 07:00 IST).
 *
 * update.spec.ts rewrites the built sw.js on disk to stand in for a new deployment, so
 * it runs in its own projects, after every other test, one browser at a time.
 */
const UPDATE_SPEC = /update\.spec\.ts$/;
const IPHONE = devices['iPhone 13'];
const ANDROID = devices['Pixel 5'];

const mainProjects = [
  { name: 'chromium-iphone', use: { ...IPHONE, browserName: 'chromium' as const } },
  { name: 'chromium-android', use: { ...ANDROID, browserName: 'chromium' as const } },
  { name: 'webkit-iphone', use: { ...IPHONE, browserName: 'webkit' as const } },
  { name: 'webkit-android', use: { ...ANDROID, browserName: 'webkit' as const } },
].map((project) => ({ ...project, testIgnore: UPDATE_SPEC }));

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
  },
  projects: [
    ...mainProjects,
    {
      name: 'update-chromium',
      testMatch: UPDATE_SPEC,
      dependencies: mainProjects.map((project) => project.name),
      use: { ...ANDROID, browserName: 'chromium' },
    },
    {
      name: 'update-webkit',
      testMatch: UPDATE_SPEC,
      dependencies: ['update-chromium'],
      use: { ...IPHONE, browserName: 'webkit' },
    },
  ],
  // Runs against the production build so the service worker and manifest are real.
  webServer: {
    command: 'pnpm exec vite build && pnpm exec vite preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
