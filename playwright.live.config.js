import { defineConfig } from '@playwright/test';

// Load .env for TEST_USER_* when run on a Mac (CI passes them in the environment). The same lines as
// playwright.real.config.js: Playwright loads a config in a CommonJS context, so require() for node builtins.
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const envPath = join(__dirname, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}

/**
 * The deployed site itself (e2e-live/), after a release: no server of ours, no Supabase address of ours. The page
 * brings its own, as it does for a teacher. Uses the one shared live test account, so it must never run at the same
 * time as e2e-real (playwright.real.config.js); `.github/workflows/live-site.yml` shares a concurrency group with
 * the nightly for that. Run with: npx playwright test --config=playwright.live.config.js
 * LIVE_URL points it at another deploy (a Netlify preview, say).
 */
export default defineConfig({
  testDir: './e2e-live',
  testMatch: '*.spec.js',
  timeout: 60_000,
  // One retry: this run crosses the real network, and a slow minute is not a broken release.
  retries: 1,
  // One worker: the tests share one signed-in page and one account.
  workers: 1,
  use: {
    baseURL: process.env.LIVE_URL || 'https://fullvision.ca',
    headless: true,
    screenshot: 'only-on-failure',
    // No trace in CI: this repository is public and a trace records the sign-in form's typed password, the
    // session and refresh tokens, and every page's contents. A developer's own Mac keeps it.
    trace: process.env.CI ? 'off' : 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
