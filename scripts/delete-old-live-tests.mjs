// Deletes the tests that ran the old computer app against the live server: e2e-real/ and e2e-live/site.spec.js. They sign in
// to its page and save to its tables, so none can run once scripts/delete-old-app.mjs has run. Run after it, for a commit of
// its own, with that work committed:
//
//   node scripts/delete-old-live-tests.mjs
//
// What they held against the live site is in e2e-live/new-site.spec.js: signing in, the sign-in page's policy, a mark read
// back on a second device, a card made and a photo handed in through the live functions, and an unknown card refused. The
// saves themselves run against a throwaway database in e2e-saves/.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

process.chdir(path.resolve(import.meta.dirname, '..'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('Commit your work first.');
if (fs.existsSync('teacher/app.html')) throw new Error('scripts/delete-old-app.mjs runs first.');

const GOES = [
  'e2e-real',
  'e2e-live/site.spec.js',
  'playwright.real.config.js',
  '.github/workflows/live-student.yml',
  'scripts/delete-old-live-tests.mjs',
];

const README = `# Checks of the live site

\`new-site.spec.js\` checks fullvision.ca itself after each release and each night (\`.github/workflows/live-site.yml\`; "Live
checks" in \`docs/testing.md\`). To run it on a Mac: \`npx playwright test --config=playwright.live.config.js\`.

It signs in to a test account of its own in \`gradebook-prod\`, with a made-up class it makes and deletes. One run at a time:
nobody runs it at 10:30 UTC. It reads \`TEST_USER_EMAIL\` and \`TEST_USER_PASSWORD\` from \`.env\` at the root of the repository,
which git ignores, or from the repository's secrets on GitHub, and skips without them.
`;

/** Exact edits: [file, [from, to], …]. */
const EDITS = [
  [
    'e2e-live/new-site.spec.js',
    ['import { servesNewApp, signInPageIsStrict,', 'import { signInPageIsStrict,'],
    ['(.github/workflows/live-site.yml), once it serves the new app: the', '(.github/workflows/live-site.yml): the'],
    [' site.spec.js is for the app before it.\n', '\n'],
    ["  test.skip(!(await servesNewApp(baseURL)), 'The app before the new one is served: site.spec.js');\n", ''],
  ],
  [
    'e2e-live/watch.js',
    [/^\/\/ What both checks of the deployed site share[^\n]*/, '// What no page of the deployed site may do.'],
    [/\/\*\* Whether fullvision\.ca serves the new app[\s\S]*?^\}\n\n/m, ''],
  ],
  [
    'playwright.live.config.js',
    ['The same lines as\n// playwright.real.config.js: Playwright loads', 'Playwright loads'],
    [
      / \* brings its own, as it does for a teacher\.[\s\S]*? \* LIVE_URL/,
      ` * brings its own, as it does for a teacher. Uses the one live test account, so one run at a time: the workflow has a
 * concurrency group for that. Run with: npx playwright test --config=playwright.live.config.js
 * LIVE_URL`,
    ],
  ],
  [
    '.github/workflows/live-site.yml',
    [
      /# Never gates a merge[\s\S]*?# one run at a time everywhere\.\n/,
      "# Never gates a merge and never touches production's code. It uses the live test account, so one run at a time.\n",
    ],
    ['test account of e2e-real/README.md)', 'test account of e2e-live/README.md)'],
    ['  group: live-student\n', '  group: live-site\n'],
    ['See e2e-real/README.md.', 'See e2e-live/README.md.'],
  ],
  ['.github/workflows/real-saves-half.yml', ['live-student.yml says why', "ci.yml's e2e job says why"]],
  [
    'scripts/live-report.mjs',
    [
      ', shared by .github/workflows/live-site.yml and live-student.yml: one',
      ' (.github/workflows/live-site.yml): one',
    ],
    [' Both workflows call it, so the two never drift.', ''],
  ],
  [
    'docs/duet.md',
    ['open `live-student-failing` issues', 'open `live-site-failing` issues'],
    ['open issues labelled live-student-failing', 'open issues labelled live-site-failing'],
  ],
  ['scripts/types/to-ts-refs.mjs', ["'e2e', 'e2e-real', 'scripts'", "'e2e', 'scripts'"]],
  ['eslint.config.mjs', ["      'e2e-real/**/*.js',\n", '']],
  ['package.json', [/^ {4}"test:e2e:real[^\n]*\n/gm, '']],
  ['CLAUDE.md', [/ `e2e-real\/`: against a live account\./, ' `e2e-live/`: against the live site, after a release.']],
  [
    'README.md',
    [
      '├── e2e-real/                Playwright specs against a real Supabase project\n',
      '├── e2e-live/                Playwright specs against the live site, after a release\n',
    ],
  ],
  ['docs/migrations.md', [/ \(The card test in `e2e-real\/`[^)]*\)/, '']],
  [
    'docs/testing.md',
    [
      /also runs `PORT=8392 npx playwright test --config=playwright\.real\.config\.js e2e-real\/student\/` before its pull request opens \(see "Live checks"\)/,
      'also runs the student specs in `e2e-saves/` before its pull request opens (`npm run test:saves:new`): they use the real function on a throwaway database',
    ],
    [' `live-student.yml` tests the app before the new one and runs only by hand. Neither gates;', ' It never gates;'],
    [
      /^The live ones and `e2e-real` share one live test account[^\n]*\n/m,
      'It uses one live test account (`e2e-live/README.md`), so one runs at a time: before a run on the Mac, wait until `pgrep -fl "playwright.*live"` answers nothing. Never start one at 10:30 UTC.\n',
    ],
  ],
];

for (const file of GOES) fs.rmSync(file, { recursive: true });
fs.writeFileSync('e2e-live/README.md', README);
for (const [file, ...changes] of EDITS) {
  let text = fs.readFileSync(file, 'utf8');
  for (const [from, to] of changes) {
    const next = text.replace(from, () => to);
    if (next === text) throw new Error(`${file}: not found: ${String(from).slice(0, 80)}`);
    text = next;
  }
  fs.writeFileSync(file, text);
}
const written = ['e2e-live/README.md', ...EDITS.map(([file]) => file)];
execFileSync('npx', ['prettier', '--log-level', 'warn', '--write', ...written], { stdio: 'inherit' });
