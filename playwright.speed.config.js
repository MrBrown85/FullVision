import { defineConfig } from '@playwright/test';

// The speed guard of the computer app (e2e-perf/new-app.spec.js), built on the live site's data layer. One browser, one test
// at a time, and no second try: a page over its limit is red.
const PORT = Number(process.env.PORT) || 8351;
const OUT = 'dist-app-speed';
process.env.SPEED_APP = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e-perf',
  testMatch: 'new-app.spec.js',
  timeout: 600_000,
  expect: { timeout: 30_000 },
  retries: 0,
  workers: 1,
  reporter: 'list',
  // The kept copy would answer for the server from the second round on.
  use: { headless: true, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npx vite build --config vite.app.config.mjs && npx vite preview --config vite.app.config.mjs --outDir ${OUT} --port ${PORT} --strictPort`,
    env: { ...process.env, FV_LAYER: 'new', FV_APP_OUT: OUT, SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'e2e-test-anon-key' }, // prettier-ignore
    port: PORT,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
