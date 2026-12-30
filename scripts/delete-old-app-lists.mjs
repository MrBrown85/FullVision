// What scripts/delete-old-app.mjs deletes and changes beside teacher/ itself. It goes with that script.
import { OLD_TESTS } from './delete-old-app-tests.mjs';

/** Shared files only teacher/ loads, and the tools that only work on it. */
export const ALSO_GOES = [
  'shared/line-icons-more.ts',
  'shared/obs-capture.ts',
  'shared/obs-card.ts',
  'shared/obs-follow-ups.ts',
  'shared/open-glide.ts',
  'shared/work-glance.ts',
  'shared/work-viewer.ts',
  'shared/work-wall.ts',
  // Two builds of the old app, worked by the same hands and compared.
  'scripts/differential-run.mjs',
  'scripts/differential',
  'docs/differential-run.md',
  'tests/bundle-budget/teacher-app.json',
  // The old app's pages beside the new one's: what moves, and the Gradebook pixel by pixel each night.
  'scripts/motion-compare.mjs',
  'e2e-visual/gradebook-match',
];

/** Its unit and browser tests, and the helpers only they use: files that go whole, and files that lose the tests named. */
export const TESTS = OLD_TESTS;

/** Helpers and fixtures nothing names that stay all the same. */
export const SPARED = new Set([]);

/** Type files that stay as they are. */
export const KEEPS = new Set(['types/database.d.ts']);

const ROUTES = ['dashboard', 'assignments', 'student', 'gradebook', 'bulletins', 'observations', 'observations/starters', 'reports']; // prettier-ignore
const routeList = ROUTES.map(route => `  '/${route}',\n`).join('');
const toOldApp = route => `[[redirects]]\n  from = "/${route}"\n  to = "/teacher/app.html"\n  status = 200\n\n`;

/** The new app is one bundle: no page's tags say what it loads, so the names its shared files share are read from them. */
const IN_SHARED = `// Every name the shared files put on the page, for the tests and for the files only the computer app's bundle loads.
const sharedFiles = moduleFiles.filter(file => file.startsWith('shared/'));
const inShared = Object.fromEntries(sharedFiles.flatMap(definedBy).map(name => [name, 'writable']));
const onlyInTheApp = sharedFiles.filter(file => !byFile[file]);

export default [
`;

/** Exact edits: [file, [from, to], …]. `from` is found once, or is a pattern. */
export const EDITS = [
  /* The build */
  ['vite.config.mjs', ["'login.html', 'teacher/app.html', 'teacher-mobile/index.html'", "'login.html', 'teacher-mobile/index.html'"], ['/** The five pages,', '/** The four pages,'], ["a build: teacher/router.ts and s/app.ts then add no", "a build: s/app.ts then adds no"], ["(the desktop's s/quiz.css would come before teacher/quiz.css)", '']], // prettier-ignore
  ['scripts/build-vite.sh', ['copy shared/{fonts,loading-screen,styles,tokens}.css teacher/qr-slips.css shared/link-nav.js', 'copy shared/{fonts,loading-screen,styles,tokens}.css shared/link-nav.js'], ['for page in login.html launch.html teacher/app.html teacher-mobile/index.html; do', 'for page in login.html launch.html teacher-mobile/index.html; do'], ['The five pages', 'The four pages']], // prettier-ignore
  ['scripts/build-new-site.sh', ['rm "$OUT/login.html" "$OUT/teacher/app.html" "$OUT/sw.js"', 'rm "$OUT/login.html" "$OUT/sw.js"'], ["page and the teacher's phone app stay as that build made them;\n# the teacher's pages for a computer go. A phone", "page and the teacher's phone app stay as that build made them.\n# A phone"]], // prettier-ignore
  ['scripts/sw-precache.mjs', ["['login.html', 'teacher/app.html', 'teacher-mobile/index.html']", "['login.html', 'teacher-mobile/index.html']"]], // prettier-ignore
  // The worker of a build without the new app: what the phone's browser tests run on. fullvision.ca has the new app's.
  ['sw.js', ["  // Teacher desktop\n  '/teacher/app.html',\n", ''], [`// The desktop app's pages (teacher/router.ts _routes). Each is app.html under
// another address, so one cached copy serves them all: the copy is stored as
// /teacher/app.html, and an offline reload of /gradebook?course=… gets it.
const APP_SHELL = '/teacher/app.html';
const APP_ROUTES = [
${routeList}];

function isAppRoute(url) {
  const path = url.pathname.length > 1 ? url.pathname.replace(/\\/$/, '') : url.pathname;
  return url.origin === self.location.origin && APP_ROUTES.includes(path);
}

`, ''], ["// names: the desktop app's routes share app.html; a folder is its\n", '// names: a folder is its\n'], ["  if (isAppRoute(url)) return APP_SHELL;\n", ''], ["    return isAppRoute(url) || url.pathname.endsWith('/') ? type === 'text/html' : true;", "    return url.pathname.endsWith('/') ? type === 'text/html' : true;"], ["    // A page route (the app shell's addresses, \"/\" or a folder) is a page.", '    // "/" or a folder is a page.'], ['login.html, teacher/app.html and\n// teacher-mobile/index.html', 'login.html and\n// teacher-mobile/index.html']], // prettier-ignore
  ['netlify.toml', [`# Desktop app pages. Each address serves the app shell; teacher/router.ts
# draws the page. Keep this list in step with _routes in teacher/router.ts
# (tests/app-routes.test.js checks). Netlify matches these with or without
# a trailing slash, and keeps the query string.
${ROUTES.map(toOldApp).join('')}`, `# The teacher's pages for a computer are in _redirects, which the build writes and Netlify reads before this file
# (scripts/new-app-site.mjs, APP_PAGES).

`], ["# The desktop app's pages are app.html under other names; like every HTML\n# page they", "# The teacher's pages are one page under other names; like every HTML\n# page they"]], // prettier-ignore
  ['scripts/new-app-site.mjs', ["/** Today's own page for a computer. Sent on with 302, which no browser keeps, so today's app can be served again. */", "/** The old app's page, deleted. A bookmark or a tab left open still asks for it. */"]], // prettier-ignore

  /* Servers for work and tests: the old app's addresses are the new app's now, on its own server */
  ['scripts/dev-local.mjs', [`// The desktop app's pages, served as app.html like netlify.toml does.
const APP_ROUTES = [
${routeList}];

`, ''], ["  if (urlPath === '/app.html') return '/teacher/app.html';\n  if (APP_ROUTES.includes(urlPath.replace(/\\/$/, ''))) return '/teacher/app.html';\n", '']], // prettier-ignore
  ['scripts/e2e-server.mjs', [`// netlify.toml's rewrites the tests use, including the desktop app's pages.
const APP_ROUTES = [
${routeList}];
const REWRITES = { '/': '/login.html', '/app.html': '/teacher/app.html', '/health': '/health.html' };
for (const route of APP_ROUTES) REWRITES[route] = '/teacher/app.html';
`, "// netlify.toml's rewrites the tests use.\nconst REWRITES = { '/': '/login.html', '/health': '/health.html' };\n"]], // prettier-ignore

  /* Checks */
  ['tsconfig.json', ['    "teacher/**/*.js",\n', ''], ['    "teacher/**/*.ts",\n', '']],
  ['eslint.config.mjs', ["['shared/**/*.ts', 'teacher/**/*.ts',", "['shared/**/*.ts',"], ["['shared/**/*.js', 'teacher/**/*.js',", "['shared/**/*.js',"], ["['shared', 'teacher', 'teacher-mobile', 's']", "['shared', 'teacher-mobile', 's']"], ["        ...pages.desktop.globals,\n        ...pages.phone.globals,", '        ...inShared,\n        ...pages.phone.globals,'], ['...globals.browser, ...pages.desktop.globals, ...pages.phone', '...globals.browser, ...inShared, ...pages.phone'], ['modules whose globals are the desktop page plus', "modules whose globals are the shared files' and the phone page's plus"], ["import { pageGlobals } from './scripts/lint-globals.mjs';", "import { definedBy, pageGlobals } from './scripts/lint-globals.mjs';"], ['  ...perFile,\n', '  { files: onlyInTheApp, languageOptions: { globals: inShared } },\n  ...perFile,\n'], ['export default [\n', IN_SHARED]], // prettier-ignore
  ['scripts/typecheck-ratchet.mjs', ["['shared', 'teacher', 'teacher-mobile', 's']", "['shared', 'teacher-mobile', 's']"], ['under shared/, teacher/, teacher-mobile/', 'under shared/, teacher-mobile/']], // prettier-ignore
  ['scripts/check-file-case.mjs', ["['teacher/app.html', 's/index.html',", "['s/index.html',"], ["['shared', 's', 'teacher', 'teacher-mobile']", "['shared', 's', 'teacher-mobile']"], ['in the three pages', 'in the two pages'], ['shared/, s/, teacher/ and teacher-mobile/', 'shared/, s/ and teacher-mobile/']], // prettier-ignore
  ['scripts/size-limits.mjs', ['(tests/size-baseline/teacher/ui.ts.json)', '(tests/size-baseline/shared/calc.ts.json)'], ["    // The marks round what goes with teacher/ (scripts/delete-old-app.mjs) are not counted.\n    const src = fs.readFileSync(path.join(root, rel), 'utf8').replace(/^ *\\/\\/ old-app-only: (start|end)\\n/gm, '');", "    const src = fs.readFileSync(path.join(root, rel), 'utf8');"]], // prettier-ignore
  ['scripts/lint-globals.mjs', [/^ {2}desktop: \[\n[\s\S]*?^ {2}\],\n/m, ''], ["  desktop: 'teacher/app.html',\n", ''], ['(such as\n// \'/shared/bank-sets.js\' or the paths in teacher/router.ts\'s _onDemand)', "(such as\n// '/shared/bank-sets.js')"]], // prettier-ignore
  ['scripts/modules/entry-page.mjs', ["  'teacher/app.html',\n", ''], [", 'teacher/app.html': 'shared/supabase.ts' }", ' }'], ['/** The five pages,', '/** The four pages,']], // prettier-ignore
  ['scripts/split/load-order.mjs', ["['teacher/entry.js', 'teacher-mobile/entry.js',", "['teacher-mobile/entry.js',"], ['in the order `teacher/entry.js` loads them', "in the order the phone's entry loads them"]], // prettier-ignore
  [
    'scripts/split/cut-module.mjs',
    ["  'teacher/entry.js',\n  'teacher-mobile/entry.js',", "  'teacher-mobile/entry.js',"],
  ],
  ['scripts/launch-images.mjs', ["  { page: 'teacher/app.html', kinds: ['pad'], schemes: ['light', 'dark'] },\n", '']],
  ['.github/workflows/perf-ab.yml', ["      - 'teacher/*.html'\n", ''], ["      - 'teacher/**/*.js'\n", ''], ["      - 'teacher/**/*.ts'\n", '']], // prettier-ignore
  ['.github/workflows/perf.yml', ["        'teacher/**',\n", '']],
  // The browser tests that are left take under half the time, so fewer machines take about what each takes now.
  ['.github/workflows/ci.yml', ["'[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]' || '[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]'", "'[1, 2, 3, 4]' || '[1, 2, 3, 4, 5, 6, 7, 8]'"], ["    # On a pull request the sixteen are eleven here and five in e2e-live, since Dec 30, 2026: the new app's\n", "    # Eight since the old computer app and its tests went, four of them on a pull request, beside five in e2e-live: the new app's\n"]], // prettier-ignore
  ['docs/testing.md', ['with those that wait for that layer, on 11 (`e2e`). After a merge both run whole, on 8 and 16.', 'with those that wait for that layer, on 4 (`e2e`). After a merge both run whole, on 8 each.']], // prettier-ignore
  ['e2e/skipped.js', ["  'dashboard-competencies.spec.js': { screenshots: PICTURES },\n", '']],
  ['e2e-perf/speed.spec.js', [" * What does fail on a class like that is tests/speed-guard.test.js, which\n * counts work instead of timing it.\n", " * What does fail is e2e-perf/new-app.spec.js, for the computer app.\n"]], // prettier-ignore
  ['docs/plans/speed-assessment.md', ['`tests/speed-guard.test.js` counts what each draw and click costs on Assignments, the Gradebook and the grader, against `tests/speed-baseline.json`, in every pull request (#1379).', '`e2e-perf/new-app.spec.js` times the Gradebook, the Grader and Assignments on a class with 640 pieces of work in, after each merge, and is red over its limits. The old app’s `tests/speed-guard.test.js` went with the old app.']], // prettier-ignore
  ['.github/workflows/new-app-nightly.yml', [", and the rebuilt Gradebook beside today's, measured and pixel by\n# pixel (e2e-visual/gradebook-match/). A pull request", '. A pull request'], ["    # A Mac draws words as teachers' Macs do: Linux's are a pixel off here and there, which the match would report.\n", ''], ["Three Macs and the match's own are four of", 'Three Macs are three of'], ['          - browser: chromium\n            on: macos-26\n            run: npm run match:gradebook\n', ''], [/      - name: Keep the match's report and pictures\n[\s\S]*?gradebook-match\/\n\n/, '']], // prettier-ignore
  [
    'package.json',
    ['    "match:gradebook": "playwright test --config=e2e-visual/gradebook-match/playwright.config.js",\n', ''],
  ],
  ['tests/e2e-app-booted.test.js', ["  ['account-open-failed.spec.js:31', 'makes the next boot fail, then reloads to see it'],\n  ['demo-mode-pill.spec.js:102', 'leaves for the sign-in page at once'],\n  ['signup-confirmation.spec.js:91', 'leaves for the sign-in page at once'],\n", ''], ["  ['outbox-idb.spec.js:354', 'tests a class that waits for an outbox loading late, so its tab acts during boot'],\n", '']], // prettier-ignore
  ['tests/new-app-only.test.js', ["      'new-download-all-my-data.spec.js',\n      'new-gradebook-scores.spec.js',\n      'new-grader-levels.spec.js',\n", ''], ["'e2e/new-help.spec.js', 'e2e/new-gradebook-scores.spec.js'", "'e2e/new-help.spec.js', 'e2e/new-student.spec.js'"], ["['report.spec.js']", "['student.spec.js']"]], // prettier-ignore
  ['knip.json', ['    "e2e-visual/gradebook-match/gradebook.match.js",\n', '']],
  ['e2e-visual/pages.spec.js', [/^const DESKTOP_APP = \[\n[\s\S]*?^\];\n/m, ''], [/^  \{\n    name: '[^']+',\n(?:(?!^  \},\n)[\s\S])*?^    sheets: DESKTOP_APP,\n[\s\S]*?^  \},\n/gm, '']], // prettier-ignore
  ['e2e/sw-versions-server.mjs', ["export const servedAt = (src, page = 'teacher/app.html') =>", 'export const servedAt = (src, page) =>'], ['const APP_ROUTES = [', "// The old computer app's addresses, for a device that still holds it (e2e/old-app-saved.spec.js). A build's own\n// _redirects come first.\nconst APP_ROUTES = ["]], // prettier-ignore
  ['scripts/eval/app.mjs', ["  'teacher/ui.ts',\n", ''], ["  'shared/line-icons-more.ts',\n", '']],
  [
    'scripts/lint-guarded-globals.mjs',
    ['missing from teacher/app.html and teacher-mobile/index.html?', 'missing from teacher-mobile/index.html?'],
  ],
  /* A refused save is still told from an ended sign-in; only the old app's Sign In Again over unsent words goes. */
  [
    'tests/session-ended-or-refused.test.js',
    [/^    real\.prompt = .*\n/m, ''],
    [/^    window\.UI\.queueSessionExpiredRetry = vi\.fn\(\);\n/m, ''],
    [/^    clearLongFormAuthContext\(\);\n/m, ''],
    [/^    window\.UI\.queueSessionExpiredRetry = real\.prompt;\n    delete real\.prompt;\n/m, ''],
    [/^ +setLongFormAuthContext\(.*\n/gm, ''],
    [/^ +expect\(window\.UI\.queueSessionExpiredRetry\).*\n/gm, ''],
    [
      /^  it\.each\(Object\.keys\(ENDED\)\)\([\s\S]*$/m,
      `  const ended = what => {
    globalThis.refreshSupabaseSession = vi.fn(async () => {
      throw new Error('Auth session missing!');
    });
    answers.waits = ENDED[what];
  };
  it.each(Object.keys(ENDED))('ended, as said by %s: the teacher is asked to sign in', async what => {
    ended(what);
    await _callRpcWithAuthGuard('update_student', { p_id: 'waits', p_patch: {} }, {});
    expect(globalThis.showSessionExpiredToast).toHaveBeenCalledTimes(1);
  });

  const waits = async what => {
    ended(what);
    push('waits');
    await outbox.flush();
    expect(outbox.stats()).toMatchObject({ queued: 1, deadLettered: 0, signedOut: true });
  };
  const WORDS = 'only its words';
  it.each(Object.keys(ENDED).filter(what => what !== WORDS))('ended, as said by %s: the save waits', waits);
  // The outbox doesn't know these words and gives the save up, as it did on the phone before the old app went. The old app's
  // Sign In Again had hidden it. Take .fails off with the fix (offline-queue.ts, _isSessionExpired).
  it.fails(\`ended, as said by \${WORDS}: the save waits\`, () => waits(WORDS));
});
`,
    ],
    [
      'the other was sent twice, asked the teacher to sign in for nothing, and beside an open report or observation held back\n * every save after it.',
      'the other was sent twice and asked the teacher to sign in for nothing.\n *',
    ],
  ],

  /* What named the old app and fails, or misleads, without it */
  [
    '.github/workflows/new-app-nightly.yml',
    [
      /Gradebook's odd-case test on 5,000 made-up classes\. A pull request runs the same browser tests in Chromium and the\n# odd-case test on far fewer classes\./,
      "grades of 5,000 made-up classes, the live site's against shared/calc.ts. A pull request runs the same browser tests in\n# Chromium and the grades of far fewer classes.",
    ],
    [
      '      - name: Run the odd-case test on 5,000 classes\n',
      '      - name: Compare the grades of 5,000 made-up classes\n',
    ],
    ['vitest run tests/gradebook-odd-classes.test.js', 'vitest run tests/new-grades-same-as-today.test.js'],
    [
      "          FC_RUNS: '5000'\n",
      "          FC_RUNS: '5000'\n          # Other classes each night. To see a failure again, give FC_SEED the run's number.\n          FC_SEED: ${{ github.run_number }}\n",
    ],
  ],
  [
    'netlify.toml',
    [
      "(scripts/build-new-site.sh). Without it, today's app.",
      '(scripts/build-new-site.sh). Without it\n  # there is no computer app, and scripts/build.sh stops a build here.',
    ],
  ],
  [
    'scripts/build.sh',
    [
      '# From switch day the phone app is on the new data layer too (scripts/new-door.mjs).\n',
      `# Without FV_SITE=new there is no computer app: every address of it would be Page Not Found.
if [ "\${NETLIFY:-}" = "true" ] && [ "\${FV_SITE:-}" != "new" ]; then
  echo "Stopped: FV_SITE is not \\"new\\", so this site would have no computer app. netlify.toml sets it under [build.environment]." >&2
  exit 1
fi
# From switch day the phone app is on the new data layer too (scripts/new-door.mjs).
`,
    ],
    ["the new web app in place of today's teacher pages, on the same site", 'the computer app, on the same site'],
  ],
  ['vite.config.mjs', ["cascade's order changes .", "cascade's order changes."]],
  [
    'scripts/splash-shots.mjs',
    [
      ' * Run by hand after a UI change, not in CI:\n',
      ` * Its computer pictures walk the old computer app's screens, deleted on Dec 29 2026: point those walks at the new app before
 * the next run. The printed card takes its look from teacher/, which is gone too.
 *
 * Run by hand after a UI change, not in CI:\n`,
    ],
  ],
  [
    'scripts/feature-inventory.mjs',
    [
      " * --desktop maps today's desktop app and",
      ' * --desktop maps the old computer app (in a checkout from before it was deleted, Dec 29 2026)\n * and',
    ],
  ],
  [
    'scripts/modules/repo.mjs',
    [
      "export const ROUTER = 'teacher/router.ts';",
      "// The old computer app's, deleted on Dec 29 2026. A checkout without them has no such lists, and what follows gives none.\nexport const ROUTER = 'teacher/router.ts';",
    ],
  ],

  /* What the unit tests load first */
  ['tests/setup.js', ["// The same for teacher/held-score.ts (a score kept under Missing or Excused), which the grader imports.\nObject.assign(globalThis, await loadModule('teacher/held-score.ts'));\n// The same for teacher/take-back-ui.ts (Take Back in the menus), which the gradebook imports.\nObject.assign(globalThis, await loadModule('teacher/take-back-ui.ts'));\n", ''], ["import { desktopTestFiles } from './helpers/entry-files.js';", "import { SHARED_TEST_FILES } from './helpers/entry-files.js';"], ["of desktopTestFiles()) {", 'of SHARED_TEST_FILES) {'], ["  // Demo Mode's class, where it always came: right after line-icons-more.js.\n  if (file === 'shared/line-icons-more.ts') seedClass();\n", "  // Demo Mode's class, where it always came: right after the first typed-score file.\n  if (file === 'shared/points-typed.ts') seedClass();\n"], [/\/\/ Page module stubs \(required by teacher\/router\.ts\)\n[\s\S]*?\n\}\);\n\n/, ''], ['// Boot dependency stubs (required by teacher/router.ts boot())', '// What starts a page, which no unit test does'], ["// Override setTimeout to prevent teacher/ui.ts _populateDockUser from firing", "// A file that sets a timer as it loads sets none here"], [/\/\/ Write Comments' boxes start closed[\s\S]*?\n\};\n\n/, ''], ['  wcOpenAll();\n', ''], [/\/\/ The desktop's files, in the order teacher\/app\.html runs them[\s\S]*?with no line here\.\n/, '// The files the pages share, in the order a page runs them (tests/helpers/entry-files.js, SHARED_TEST_FILES).\n']], // prettier-ignore

  /* Docs */
  [
    'docs/ARCHITECTURE.md',
    [
      /^## The old computer app\n\n[\s\S]*?\n(?=\n## The old data layer)/m,
      "## The old computer app\n\nThe computer app from before December 29 2026 was in `teacher/`. It is deleted; git history has it (`git log --diff-filter=D -- teacher/app.html`). Its address opens the Dashboard, and a browser that still holds its saved copy moves to the new app (`e2e/old-app-saved.spec.js`, which keeps its last worker in `e2e/old-release/`). What it said of made-up classes is in `tests/fixtures/old-answers/`, for the new app's grades to be held to. `sw.js` and `login.html` at the top of the repo were its worker and sign-in page, and still serve a build without the new app, which the phone page's browser tests run on; `scripts/new-app-worker.mjs` reads from `sw.js` which files the phone page needs offline.\n",
    ],
    [
      /^Shared runtime modules load before the page modules, in this order in the old computer app: .*$/m,
      'Shared runtime modules, in the order a page runs them:',
    ],
    [/^- `shared\/open-glide\.ts`.*\n/m, ''],
    [/^- `shared\/line-icons-more\.ts`.*\n/m, ''],
    ['The phone loads the same list with these differences:', 'The phone loads that list with these differences:'],
    [' `shared/open-glide.ts`, `shared/link-nav.js`, `shared/line-icons-more.ts`,', ' `shared/link-nav.js`,'],
    [
      /; nothing live outside `teacher\/` loads a file from there \(`tests\/nothing-borrows-from-teacher\.test\.js`\)/,
      '',
    ],
  ],
  ['CLAUDE.md', ['`teacher/` is out of use. ', ''], [' `teacher/`: the old computer app.', '']],
  [
    'docs/new-code.md',
    [
      'The phone page, the student page, `shared/` and the old app in `teacher/` keep',
      'The phone page, the student page and `shared/` keep',
    ],
  ],
  [
    'docs/ROADMAP.md',
    [
      '`teacher/calc-scale.ts` and `shared/grade-state.ts` are not mutated yet.',
      '`shared/grade-state.ts` is not mutated yet.',
    ],
  ],
  [
    'docs/status/type-check-the-rest.md',
    [/^\| `teacher\/ui\.ts` .*\n/m, ''],
    [/^\| `teacher\/page-student\.ts` .*\n/m, ''],
    [
      /^`teacher\/page-gradebook\.ts` \(177 lines\)[\s\S]*?\n\n\*\*`teacher\/report-questionnaire\.ts`\*\*.*\n/m,
      '`s/page-view.ts` (153) has one loose section; it leaves when someone next works in the file.\n',
    ],
  ],
  [
    'README.md',
    [
      '- a desktop single-page app at `teacher/app.html`',
      '- the computer app at `app/index.html`, with its screens in `features/`',
    ],
    ['The desktop and phone apps share', 'The computer and phone apps share'],
    [
      '- entry point: `teacher/app.html`\n- router: `teacher/router.js`\n- page modules in `teacher/`',
      '- entry point: `app/main.tsx`\n- routes: `app/routes.tsx`\n- screens in `features/`, over `door/` and `layer/`',
    ],
    [
      '├── teacher/                 desktop SPA\n',
      '├── app/                     the computer app: its start and routes\n├── features/                the computer app: a folder a screen\n├── door/, layer/            the data the screens read and save\n',
    ],
  ],
];
