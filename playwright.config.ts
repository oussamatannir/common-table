import { defineConfig, devices } from '@playwright/test';

// Runs against the real build with the website's security headers: `npm run build`, then `npm run e2e`.
// Locally both projects use the installed Edge; CI uses Playwright's Chromium.
const chromium = { channel: process.env.CI ? undefined : 'msedge' };
const live = process.env.SITE; // SITE=https://... tests a published copy instead
const site = live ?? 'http://127.0.0.1:4174/';

export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts', workers: 1, timeout: live ? 240_000 : 60_000, reporter: 'list',
  forbidOnly: !!process.env.CI,
  use: { baseURL: site },
  webServer: live ? undefined : { command: 'npm start', url: site, reuseExistingServer: false },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1280, height: 580 }, ...chromium } },
    // a quick pass over every screen at phone width: nothing scrolls sideways, nothing logs an error
    { name: 'phone', testMatch: 'screens.spec.ts', grep: /every screen/, use: { ...devices['Pixel 7'], ...chromium } },
  ],
});
