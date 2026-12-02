// scripts/capture-send-released.mjs — takes Check and Send's screens from the released student page into
// e2e/fixtures/send-released/, for e2e/student-send-kinds.spec.js to hold the five ticks' defaults to
// (docs/plans/student-work-card-plan.md, slice P1: a piece with every default behaves exactly as released).
//
// Serve a build of origin/production first: a worktree of it, `npm run build:e2e`, then
// `PORT=8417 node scripts/e2e-server.mjs` there. Then, from here:
//   FV_RELEASED=http://localhost:8417 npx playwright test --config scripts/capture-send-released.config.mjs
// It writes one JSON file per piece setting: photos (Files off) and photos_files.
import { writeFileSync, mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { screens } from '../e2e/send-screens.js';
import { PHONE } from '../e2e/student-card-fake.js';

test('capture the released Check and Send', async ({ browser }) => {
  test.setTimeout(120_000);
  mkdirSync('e2e/fixtures/send-released', { recursive: true });
  for (const send of ['photos', 'photos_files']) {
    const got = await screens(browser, { ...PHONE, baseURL: process.env.FV_RELEASED }, { students_send: send });
    writeFileSync(`e2e/fixtures/send-released/${send}.json`, JSON.stringify(got, null, 2) + '\n');
  }
});
