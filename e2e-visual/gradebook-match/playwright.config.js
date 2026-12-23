import path from 'node:path';
import base from '../../playwright.config.js';

/* Today's Gradebook beside the rebuilt one, measured part by part and pixel by pixel. Nightly, and by hand before a change to the
   rebuilt page merges; never on a pull request:

     PORT=8451 npx playwright test --config=e2e-visual/gradebook-match/playwright.config.js

   It fails while any difference is left that approved.json doesn't hold. The report and the pictures go to MATCH_DIR,
   or else test-results/gradebook-match/. MATCH_ONLY="1440 light" runs one window. */

const ROOT = process.cwd();

export default {
  ...base,
  testDir: '.',
  testMatch: '*.match.js',
  outputDir: path.join(ROOT, 'test-results'),
  timeout: 1_800_000,
  workers: 1,
  retries: 0,
  use: { ...base.use, actionTimeout: 60_000 },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: base.webServer.map(server => ({ ...server, cwd: ROOT, timeout: 240_000 })),
};
