import { defineConfig } from '@playwright/test';

// The speed recorder (e2e-perf/). One worker and no retries, so the numbers
// come from one quiet browser. It records; it never gates (see the spec).
// Set PORT (or PERF_PORT) to run it beside another worktree's tests.
const PORT = Number(process.env.PORT || process.env.PERF_PORT) || 8349;

export default defineConfig({
  testDir: './e2e-perf',
  // The computer app's guard has a config of its own (playwright.speed.config.js).
  testMatch: 'speed.spec.js',
  // A slow network (PERF_NET, e2e-perf/speed.spec.js slowDown) takes minutes to load a page from cold.
  timeout: process.env.PERF_NET ? 600_000 : 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/perf/report.json' }]],
  use: { baseURL: 'http://localhost:' + PORT, headless: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'npm run build:e2e && node scripts/e2e-server.mjs',
    env: { ...process.env, PORT: String(PORT) },
    port: PORT,
    // Always start its own server, so it never measures another worktree's dist/.
    reuseExistingServer: false,
    timeout: 300_000, // perf-ab builds the live site, with the computer app
  },
});
