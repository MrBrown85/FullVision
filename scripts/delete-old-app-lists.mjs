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
  // What led here.
  'scripts/move-out-of-teacher.mjs',
  'tests/bundle-budget/teacher-app.json',
];

/** Its unit and browser tests, and the helpers only they use. */
export const TESTS = OLD_TESTS;

/** Type files that stay as they are. */
export const KEEPS = new Set(['types/database.d.ts']);

const ROUTES = ['dashboard', 'assignments', 'student', 'gradebook', 'bulletins', 'observations', 'observations/starters', 'reports']; // prettier-ignore
const routeList = ROUTES.map(route => `  '/${route}',\n`).join('');
const toOldApp = route => `[[redirects]]\n  from = "/${route}"\n  to = "/teacher/app.html"\n  status = 200\n\n`;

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
  ['eslint.config.mjs', ["['shared/**/*.ts', 'teacher/**/*.ts',", "['shared/**/*.ts',"], ["['shared/**/*.js', 'teacher/**/*.js',", "['shared/**/*.js',"], ["['shared', 'teacher', 'teacher-mobile', 's']", "['shared', 'teacher-mobile', 's']"]], // prettier-ignore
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
  ['.github/workflows/perf.yml', ["'teacher/**', ", '']],

  /* What the unit tests load first */
  ['tests/setup.js', ["// The same for teacher/held-score.ts (a score kept under Missing or Excused), which the grader imports.\nObject.assign(globalThis, await loadModule('teacher/held-score.ts'));\n// The same for teacher/take-back-ui.ts (Take Back in the menus), which the gradebook imports.\nObject.assign(globalThis, await loadModule('teacher/take-back-ui.ts'));\n", ''], ["import { desktopTestFiles } from './helpers/entry-files.js';", "import { SHARED_TEST_FILES } from './helpers/entry-files.js';"], ["of desktopTestFiles()) {", 'of SHARED_TEST_FILES) {'], ["  // Demo Mode's class, where it always came: right after line-icons-more.js.\n  if (file === 'shared/line-icons-more.ts') seedClass();\n", "  // Demo Mode's class, where it always came: right after the first typed-score file.\n  if (file === 'shared/points-typed.ts') seedClass();\n"], [/\/\/ Page module stubs \(required by teacher\/router\.ts\)\n[\s\S]*?\n\}\);\n\n/, ''], ['// Boot dependency stubs (required by teacher/router.ts boot())', '// What starts a page, which no unit test does'], ["// Override setTimeout to prevent teacher/ui.ts _populateDockUser from firing", "// A file that sets a timer as it loads sets none here"], [/\/\/ Write Comments' boxes start closed[\s\S]*?\n\};\n\n/, ''], ['  wcOpenAll();\n', ''], [/\/\/ The desktop's files, in the order teacher\/app\.html runs them[\s\S]*?with no line here\.\n/, '// The files the pages share, in the order a page runs them (tests/helpers/entry-files.js, SHARED_TEST_FILES).\n']], // prettier-ignore
];
