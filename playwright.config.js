import { defineConfig } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { NEW_APP_PORT } from './e2e/new-app.js';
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

const newAppSpecs = readdirSync(resolve('e2e')).filter(
  f => f.endsWith('.spec.js') && readFileSync(resolve('e2e', f), 'utf8').includes("from './new-app"),
);

/* Playwright's Firefox (159) goes down when Playwright and the page's own code both read an element's
   ariaLabelledByElements, whatever the page: getByRole reads it, then so does the accessibility checker, or evaluateAll.
   Seen on a page of one labelled <section>, Dec 25 2026. The app never reads it. Without it, both follow aria-labelledby. */
const FIREFOX = { 'accessibility.ARIAElementReflection.enabled': false };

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
  grep: process.env.FV_FLAKY ? /@flaky/ : undefined,
  grepInvert: process.env.FV_FLAKY ? undefined : /@flaky/,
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
    { name: 'chromium', use: { browserName: 'chromium' } },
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
          use: { browserName, ...(browserName === 'firefox' && { launchOptions: { firefoxUserPrefs: FIREFOX } }) },
        }))
      : []),
  ],
  webServer: [
    !newAppAlone && {
      // Build dist/ with dummy credentials, then serve it through the
      // production edge function (scripts/e2e-server.mjs) so every page gets
      // the live site's nonce CSP: a handler the CSP blocks in production is
      // blocked here too. Supabase itself is faked by helpers.js `mockAuth`.
      command: 'npm run build:e2e && node scripts/e2e-server.mjs',
      port: PORT,
      env: { ...process.env, PORT: String(PORT) },
      // An explicit PORT always starts its own server, so a second worktree
      // never tests another worktree's dist/.
      reuseExistingServer: !process.env.CI && !process.env.PORT,
      timeout: 60_000,
    },
    {
      // The new web app (app/), for e2e/frame.spec.js: built, then served as it is.
      command: `npx vite build --config vite.app.config.mjs && npx vite preview --config vite.app.config.mjs --outDir dist-app --port ${NEW_APP_PORT} --strictPort`,
      port: NEW_APP_PORT,
      env: { ...process.env, SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'e2e-test-anon-key' },
      reuseExistingServer: !process.env.CI && !process.env.PORT,
      timeout: 60_000,
    },
  ].filter(server => !!server),
});
