import { defineConfig } from '@playwright/test';

/** Needs the API running with DEMO_MODE=on. Set WEB_URL to test a deployed site instead of the local build. */
const local = !process.env.WEB_URL;
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: process.env.WEB_URL || 'http://localhost:5173', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: local ? { command: 'npx vite preview --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true } : undefined,
});
