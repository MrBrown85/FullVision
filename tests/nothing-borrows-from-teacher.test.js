/**
 * teacher/ is the computer app the new one replaced, and it is to be deleted. Nothing live may load a file from it, or take
 * a type from one: what both need is in shared/. This looks for the path of a file there, wherever one is written to be
 * loaded: after a quote, `url(` or `=`. It can't see an address put together from a variable, or a name that a file of
 * teacher/ puts on window.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { expect, it } from 'vitest';

/** What is served, packed into the apps or run on the server, and what builds the new app and the packs. The other scripts
    and settings are left out: they name teacher/ to build, check or measure the old app itself, and change when it goes
    (scripts/build-vite.sh copies teacher/qr-slips.css, which only teacher/app.html links). */
const LIVE = [
  ...[
    'app',
    'data-api',
    'door',
    'features',
    'help',
    'layer',
    'netlify',
    's',
    'shared',
    'supabase',
    'teacher-mobile',
    'ui',
  ],
  ...['scripts/teacher-pack', 'scripts/layer-in-app.mjs', 'vite.app.config.mjs'],
  ...['scripts/build-*.mjs', 'scripts/build-new-*.sh', 'scripts/new-app-*.mjs', '*.html', '*.js', '*.css'].map(
    each => `:(glob)${each}`,
  ),
];
const PATH = /(?:["'`=]|\burl\(\s*)(?:\.{0,2}\/)*(teacher\/[\w*{][^"'`)\s>?]*)/g;
/** The old app's own address, which is still sent on to the new one. */
const OLD_PAGE = 'teacher/app.html';

const borrowed = text => [...text.matchAll(PATH)].map(([, file]) => file).filter(file => file !== OLD_PAGE);

it('nothing live loads a file from teacher/', () => {
  const { status, stdout } = spawnSync('git', ['grep', '-lF', '--untracked', '-e', 'teacher/', '--', ...LIVE], {
    encoding: 'utf8',
  });
  expect([0, 1]).toContain(status); // 1: no file there names it
  const files = stdout.split('\n').filter(file => file && !file.endsWith('.md'));
  const found = files.flatMap(file => borrowed(fs.readFileSync(file, 'utf8')).map(from => `${file} loads ${from}`));
  expect(found, 'Move it to shared/, and load it from there.').toEqual([]);
});

it.each([
  "import { Ui } from '../teacher/ui.ts';",
  "import type { Page } from '../teacher/ui.ts';",
  "let page: import('../teacher/ui.ts').Page;",
  "import '../teacher/ui';",
  "import look from '../teacher/ui.css?raw';",
  "void import('./../teacher/ui.ts');",
  "new URL('../teacher/ui.ts', import.meta.url);",
  "new Worker('../teacher/ui.js');",
  "import.meta.glob('../teacher/*.ts');",
  "void fetch('/teacher/ui.css');",
  "@import '../teacher/ui.css';",
  '@import url(../teacher/ui.css);',
  'a { background: url(/teacher/ui.svg); }',
  '<link rel="stylesheet" href="../teacher/ui.css?v=3" />',
  '<script src=/teacher/ui.js></script>',
  '<script type="module">import "/teacher/ui.ts";</script>',
])('sees it in %s', text => {
  expect(borrowed(text)).toHaveLength(1);
});

it('leaves the old app’s own address, and a file named in a sentence', () => {
  expect(borrowed("const APP = '/teacher/app.html'; // as today's (teacher/ui.ts)")).toEqual([]);
});
