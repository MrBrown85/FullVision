import { defineConfig } from '@playwright/test';
import { IS_NEW, PORT, SERVER, STUDENT_PORT } from './e2e-saves/where.js';

/* The new web app, signed in, against a real database that is not the live one (e2e-saves/README.md).
   npm run test:saves. It refuses to start if the address is the live project's. */
const { url, key } = SERVER;
/** Each layer's build and pictures have folders of their own. */
const OUT = IS_NEW ? 'dist-app-new' : 'dist-app';
process.env.TZ = 'America/Vancouver';

export default defineConfig({
  testDir: './e2e-saves',
  outputDir: IS_NEW ? 'test-results-new' : 'test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // A save that worked the second time failed the first: that is what these tests are for.
  retries: 0,
  forbidOnly: !!process.env.CI,
  // One class, so one test at a time.
  workers: 1,
  globalSetup: './e2e-saves/setup.js',
  reporter: process.env.CI ? [['list'], ['json', { outputFile: 'test-results/saves.json' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'America/Vancouver',
    viewport: { width: 1440, height: 1000 },
    screenshot: 'only-on-failure',
    // The repository is public, and a trace holds the password typed.
    trace: 'off',
    // Its requests would go round the ones a test refuses or holds.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: [
    {
      command: `npx vite build --config vite.app.config.mjs && npx vite preview --config vite.app.config.mjs --outDir ${OUT} --port ${PORT} --strictPort`,
      port: PORT,
      env: { ...process.env, FV_APP_OUT: OUT, SUPABASE_URL: url, SUPABASE_KEY: key },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // The student page, from its source as npm run dev serves it.
      command: 'node scripts/dev-local.mjs',
      port: STUDENT_PORT,
      env: { ...process.env, PORT: String(STUDENT_PORT), SUPABASE_URL: url, SUPABASE_KEY: key },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
