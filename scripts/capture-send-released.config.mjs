// The Playwright config for scripts/capture-send-released.mjs: no server of its own (it reads the one at
// FV_RELEASED), Chromium, one worker.
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  testMatch: 'capture-send-released.mjs',
  workers: 1,
  use: { browserName: 'chromium' },
});
