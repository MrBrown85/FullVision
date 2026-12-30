import { defineConfig } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import './e2e/firefox-labels.js';
import './e2e/translate/on.js';
import { NEW_APP_PORT, ON_LIVE_LAYER } from './e2e/new-app.js';
import { runningTests, waitingTests } from './e2e/waiting.js';
import { runsNewAppAlone } from './scripts/new-app-only.mjs';

// Set PORT to run a second worktree's browser tests at the same time, e.g. PORT=8348 npx playwright test
const PORT = Number(process.env.PORT) || 8347;
// The test files' own dates (Node) in BC time too, as the browser's below.
process.env.TZ = 'America/Vancouver';

/* True when the run names only WebKit projects (--project=webkit-student), so e2e/chromium-args.js drops the
   Chromium switches a spec passes to its launcher. Workers inherit the variable. */
const projectsNamed = process.argv.flatMap((a, i, all) =>
  a.startsWith('--project=') ? [a.slice(10)] : a === '--project' && all[i + 1] ? [all[i + 1]] : [],
);
if (projectsNamed.length && projectsNamed.every(p => p.startsWith('webkit'))) process.env.FV_WEBKIT_ONLY = '1';

/* A run of new-app specs alone doesn't build today's app. Its address is then one that never answers, so a test that
   did open it fails and says why. Workers can't see what was asked for, so they inherit this too. */
if (!process.env.TEST_WORKER_INDEX) process.env.FV_NEW_APP_ALONE = runsNewAppAlone(process.argv) ? '1' : '';
const newAppAlone = !!process.env.FV_NEW_APP_ALONE;

/* The specs each WebKit project runs: one small file a spec in e2e/webkit/<project>/, holding the spec's name on its
   line (a pattern like student-card-[\w-]+ is fine). A new spec adds a file, so no two pull requests edit one line
   (docs/decisions/2026-12-01-conflict-proof-shared-files.md). tests/webkit-specs.test.js checks each names a spec. */
function webkitSpecs(project) {
  const dir = resolve('e2e/webkit', project);
  const names = readdirSync(dir)
    .filter(f => f.endsWith('.txt'))
    .sort()
    .flatMap(f => readFileSync(resolve(dir, f), 'utf8').split('\n'))
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));
  return new RegExp('(' + names.join('|') + ')\\.spec\\.js$');
}

const isWaiting = ON_LIVE_LAYER && !!process.env.FV_WAITING;
const specsWith = pattern =>
  readdirSync(resolve('e2e')).filter(
    f => f.endsWith('.spec.js') && pattern.test(readFileSync(resolve('e2e', f), 'utf8')),
  );
const liveSpecs = specsWith(/from '\.\/(?:new-app|dashboard-quizzes)/);
const newAppSpecs = ON_LIVE_LAYER ? liveSpecs : specsWith(/from '\.\/new-app/);

const newAppConfig = ON_LIVE_LAYER ? 'vite.e2e.config.mjs' : 'vite.app.config.mjs';

export default defineConfig({
  testDir: './e2e',
  // GitHub's machines are several times slower than a teacher's computer and
  // run four browsers at once, so a page that is right can still take longer
  // than 5 s to show something. On CI a test and each expect get three times
  // the room; what they assert is the same. Locally the limits stay tight.
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  // One retry on CI: a test that fails twice is real breakage and fails the
  // run; one that passes on the retry is reported as flaky.
  retries: process.env.CI ? 1 : 0,
  // test.only runs one test and passes the rest unrun.
  forbidOnly: !!process.env.CI,
  // A test that fails at random is set aside, not chased through the queue: "@flaky" in its title keeps it out
  // of the run that gates a merge, and CI's e2e-flaky job runs those alone, never blocking (Colin, Nov 25,
  // 2026). FV_FLAKY=1 runs only them here too. Each one set aside has an open issue labelled flaky-test.
  // FV_LAYER=new runs the new app's specs alone, on the live site's data layer, but for those e2e/waiting.js names. With
  // FV_WAITING=1 too it runs only those. FV_NOT_LIVE=1 leaves out what FV_LAYER=new runs: a pull request runs each test on
  // one layer (tests/e2e-every-test-runs.test.js).
  grep: process.env.FV_FLAKY ? /@flaky/ : isWaiting ? waitingTests : undefined,
  grepInvert: [
    ...(process.env.FV_FLAKY ? [] : [/@flaky/]),
    ...(ON_LIVE_LAYER && !isWaiting ? waitingTests : []),
    ...(!ON_LIVE_LAYER && process.env.FV_NOT_LIVE ? liveSpecs.map(runningTests) : []),
  ],
  // A GitHub runner has 4 cores; Playwright's default (half the cores) ran
  // only 2 tests at a time there. Locally the default already uses half
  // the Mac's cores.
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    // The browser's clock reads BC time, on the Mac and on GitHub alike (vitest.config.js says why).
    timezoneId: 'America/Vancouver',
    baseURL: newAppAlone ? 'http://todays-app-was-not-built.invalid' : 'http://localhost:' + PORT,
    headless: true,
    screenshot: 'only-on-failure',
  },
  projects: [
    // Everything but the WebKit-only run below.
    { name: 'chromium', ...(ON_LIVE_LAYER && { testMatch: newAppSpecs }), use: { browserName: 'chromium' } },
    /* The student page in WebKit (Safari's engine), shaped like an iPhone:
       most students open it on an iPhone. Only with FV_WEBKIT=1, because CI
       installs Chromium alone (`npx playwright install webkit` first).
       Run: FV_WEBKIT=1 npx playwright test --project=webkit-student
       Playwright's WebKit is not iOS Safari: no address bar that collapses,
       no real safe areas, no iOS text-size setting. */
    ...(process.env.FV_WEBKIT
      ? [
          {
            name: 'webkit-student',
            testMatch: webkitSpecs('student'),
            use: {
              browserName: 'webkit',
              viewport: { width: 390, height: 844 },
              deviceScaleFactor: 3,
              isMobile: true,
              hasTouch: true,
            },
          },
          /* Teachers use Safari on a Mac: the Bulletins page, its Dashboard
             tile, the Reflect builder and the grader's Hand in WebKit at a desktop size. Run: FV_WEBKIT=1 npx playwright
             test --project=webkit-teacher */
          {
            name: 'webkit-teacher',
            testMatch: webkitSpecs('teacher'),
            use: { browserName: 'webkit' },
          },
          /* Teachers' phones are mostly iPhones: the phone's grader, Students
             card, profile, tabs and Bulletins in WebKit (each spec sets the
             phone's size). Run: FV_WEBKIT=1 npx playwright test
             --project=webkit-phone */
          {
            name: 'webkit-phone',
            testMatch: webkitSpecs('phone'),
            use: { browserName: 'webkit' },
          },
        ]
      : []),
    /* The new web app (app/) in Safari's and Firefox's engines: every spec that imports e2e/new-app*, nightly
       (.github/workflows/new-app-nightly.yml).
       Run: FV_NEW_APP=1 npx playwright test --project=webkit-new-app (or firefox-new-app) */
    ...(process.env.FV_NEW_APP
      ? ['webkit', 'firefox'].map(browserName => ({
          name: browserName + '-new-app',
          testMatch: newAppSpecs,
          use: { browserName },
        }))
      : []),
  ],
  // Each builds its pages first. A slow machine of GitHub's was still building after 60 seconds, twice in one day.
  webServer: [
    !newAppAlone && {
      // Build dist/ with dummy credentials, then serve it through the
      // production edge function (scripts/e2e-server.mjs) so every page gets
      // the live site's nonce CSP: a handler the CSP blocks in production is
      // blocked here too. Supabase itself is faked by helpers.js `mockAuth`.
      command: 'npm run build:e2e && node scripts/e2e-server.mjs',
      port: PORT,
      env: { ...process.env, PORT: String(PORT), FV_LAYER: '' },
      // An explicit PORT always starts its own server, so a second worktree
      // never tests another worktree's dist/.
      reuseExistingServer: !process.env.CI && !process.env.PORT,
      timeout: 120_000,
    },
    {
      // The new web app (app/): built, then served as it is.
      command: `npx vite build --config ${newAppConfig} && npx vite preview --config ${newAppConfig} --outDir dist-app --port ${NEW_APP_PORT} --strictPort`,
      port: NEW_APP_PORT,
      env: { ...process.env, SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'e2e-test-anon-key' },
      reuseExistingServer: !process.env.CI && !process.env.PORT,
      timeout: 120_000,
    },
  ].filter(server => !!server),
});
