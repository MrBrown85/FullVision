// Moves a branch begun before the shared lists were split by page (docs/new-code.md, "Lists Every Page Adds To") over to
// the new places, and brings it up to date with main. Run it once on each such branch, with everything committed:
//
//   git fetch origin && git show origin/main:scripts/new-code/move-lists.mjs | node --input-type=module -
//
// What the branch adds to the Mac's door goes to features/<page>/mac/door.ts, the page being the one it changes most. To
// name another, put it after the last dash.
//
// Git alone would call every line both sides moved a conflict. So the branch, and main as it was when the
// branch last met it, are both rewritten here the way the split rewrote main, and merged from there: only what the branch
// itself changed is compared.
// Take this file out when no branch is older than the split.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = process.cwd();
const need = createRequire(path.join(HERE, 'package.json'));
const load = name => import(pathToFileURL(need.resolve(name)).href);
const { parseAst } = await load('vite');
const prettier = (await load('prettier')).default;

const LAYER = 'data-api/layer.ts';
const PACK = 'scripts/teacher-pack';
const MADE = ['Door', 'Rules'].map(name => `ios/TeacherKit/Sources/TeacherKit/Door/${name}+Made.swift`);
/* The page's own file wins in these, and main's in the lists that are now written once for every page. */
const PAGE_FILE = /^app\/\w+Page\.tsx$/;
const MAINS = ['app/routes.tsx', 'app/inAppLinks.ts'];
const MACS = /^features\/[^/]+\/mac\/(rules|door)\.ts$/;
const BY_NAME = ['data-api/ids.ts', 'ui/Icon.tsx', 'ui/labels.ts'];
/** What docs/data-api.md says of the lists, before and after: branches change the sentences beside it. */
const SAID = [
  '`scripts/teacher-pack/rules.mjs` packs the rules a Mac screen asks (`FullVisionRules`)',
  "A page lists the rules its Mac screen asks in `features/<page>/mac/rules.ts`; `scripts/teacher-pack/rules.mjs` packs every page's (`FullVisionRules`)",
];
export const UNITED = ['app/pages.ts', ...BY_NAME];

const git = (args, cwd = HERE) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const byName = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1);

/** The names of `import { a, b as c } from '…'`, or an export's, as they are written, with where each is from. */
const listed = (text, start) =>
  [...text.matchAll(new RegExp(`^${start} (type )?\\{([^}]*)\\} from '([^']+)';`, 'gm'))].map(m => ({
    all: m[0],
    type: m[1] ?? '',
    names: m[2].split(',').map(name => name.trim()).filter(Boolean), // prettier-ignore
    from: m[3],
  }));

const statement = (word, names, from) => `${word} { ${[...names].sort(byName).join(', ')} } from '${from}';`;
const grouped = (word, pairs) =>
  [...Map.groupBy(pairs, pair => pair.from)]
    .sort(([a], [b]) => byName(a, b))
    .map(([from, some]) => statement(word, new Set(some.map(pair => pair.name)), from))
    .join('\n');

/** What a list holds, each by its name: the properties of ui/'s two objects, or the statements of a file. */
function entriesOf(file, text) {
  const { body } = parseAst(text, { lang: file.endsWith('x') ? 'tsx' : 'ts' });
  const kept = body.flatMap(s => (s.declaration ?? s).declarations ?? []).find(d => file.startsWith('ui/') && ['DRAWINGS', 'LABELS'].includes(d.id.name)); // prettier-ignore
  const nodes = kept ? kept.init.expression.properties : body;
  const lineAfter = at => text.indexOf('\n', at) + 1;
  return nodes.map((node, i) => {
    const { declaration } = node;
    const from = i ? lineAfter(nodes[i - 1].end) : text.lastIndexOf('\n', node.start) + 1;
    return {
      node,
      end: node.end,
      isImport: node.type === 'ImportDeclaration',
      name: node.key?.name ?? node.source?.value ?? (declaration ?? node).id?.name ?? (declaration ?? node).declarations?.[0].id.name, // prettier-ignore
      code: text.slice(node.start, node.end),
      text: text.slice(from, lineAfter(node.end)),
    };
  });
}

/** Those lists in order of name, so two pages' additions seldom land on the same line. */
function inOrder(file, text) {
  const entries = entriesOf(file, text);
  const sort = (from, some) => sorted(from, some.map(e => e.node), node => some.find(e => e.node === node).name); // prettier-ignore
  if (file !== 'data-api/ids.ts') return sort(text, entries);
  const of = type => entries.filter(e => e.node.declaration?.type === type);
  return sort(sort(text, of('VariableDeclaration')), of('TSTypeAliasDeclaration'));
}

/** Puts nodes of `text` in order of name, each with the comment above it. */
function sorted(text, nodes, nameOf) {
  if (nodes.length < 2) return text;
  const lineAfter = at => text.indexOf('\n', at) + 1;
  const parts = nodes.map((node, i) => ({
    name: nameOf(node),
    text: text.slice(i ? lineAfter(nodes[i - 1].end) : text.lastIndexOf('\n', node.start) + 1, lineAfter(node.end)),
  }));
  const from = text.lastIndexOf('\n', nodes[0].start) + 1;
  return text.slice(0, from) + parts.sort((a, b) => byName(a.name, b.name)).map(p => p.text).join('') + text.slice(lineAfter(nodes.at(-1).end)); // prettier-ignore
}

/** The branch's page: the features/ folder it changes most. */
function pageOf(root, before) {
  const lines = new Map();
  for (const row of git(['diff', '--numstat', before, '--', 'features'], root).split('\n').filter(Boolean)) {
    const [more, , file] = row.split('\t');
    lines.set(file.split('/')[1], (lines.get(file.split('/')[1]) ?? 0) + Number(more));
  }
  return [...lines].sort(([, a], [, b]) => b - a)[0]?.[0];
}

/** The frame asks app/pages.ts which pages have no student list. Three branches each named theirs here. */
function frameAsks(text) {
  const names = listed(text, 'import').find(({ from }) => from === './pages.ts');
  const kept = (names?.names ?? []).filter(name => !['NEW_ASSESSMENT_PAGE', 'WITHOUT_LIST'].includes(name));
  return text
    .replace(names ? names.all + '\n' : '', '')
    .replace('import { Shell }', `${statement('import', [...kept, 'WITHOUT_LIST'], './pages.ts')}\nimport { Shell }`)
    .replace(
      /( {2}\/\/[^\n]*\n)*( {2}const page = [^\n]*\n)? {2}const hasList = [^\n]*\n/,
      () =>
        '  const page = useLocation({ select: ({ pathname }) => pathname });\n  const hasList = !WITHOUT_LIST.includes(page);\n',
    );
}

/** A tree of the repository, rewritten as the split rewrote main. `before` is main as the branch last met it. */
export async function rewrite(root, before) {
  const read = file => readFileSync(path.join(root, file), 'utf8');
  const write = async (file, text) => {
    const at = path.join(root, file);
    mkdirSync(path.dirname(at), { recursive: true });
    writeFileSync(at, await prettier.format(text, { ...(await prettier.resolveConfig(path.join(HERE, file))), filepath: at })); // prettier-ignore
  };

  // data-api/ takes each function from the file in shared/ it is in, once layer.ts has started them.
  const home = new Map();
  const waits = new Map();
  let layer = read(LAYER);
  for (const { all, names, from } of listed(layer, 'export')) {
    for (const name of names) home.set(name.split(' as ').at(-1), { name, from });
    layer = layer.replace(all + '\n', '');
  }
  // One loaded only when it is asked for: `export const loadAllMyData = () => import('../shared/all-my-data.ts');`.
  layer = layer.replace(
    /(^\/[^\n]*\n)*^export const (\w+) = \(\) => (import\('[^']+'\));\n/gm,
    (_, _about, name, load) => {
      waits.set(name, load);
      return '';
    },
  );
  if (home.size) await write(LAYER, layer.replace(/\n*(\/\/[^\n]*\n)*\s*$/, '\n'));
  for (const file of readdirSync(path.join(root, 'data-api')).map(name => `data-api/${name}`)) {
    let text = read(file);
    for (const word of ['import', 'export'])
      for (const { all, type, names, from } of listed(text, word)) {
        if (from !== './layer.ts') continue;
        const asked = names.filter(name => waits.has(name));
        const moved = names.filter(name => home.has(name.replace(/^type /, '').split(' as ')[0]));
        const kept = names.filter(name => !moved.includes(name) && !asked.includes(name));
        const direct = moved.map(name => ({ name, from: home.get(name.replace(/^type /, '').split(' as ')[0]).from }));
        const first = kept.length ? statement(word, kept, from) : `import './layer.ts';`;
        text = text.replace(all, () =>
          [first, grouped(`${word}${type && ' type'}`, direct)].filter(Boolean).join('\n'),
        );
      }
    for (const [name, load] of waits) if (file !== LAYER) text = text.replaceAll(`${name}()`, load);
    if (text !== read(file)) await write(file, text.replace(/(^import '\.\/layer\.ts';\n)([\s\S]*?)\1/m, '$1$2'));
  }

  // What the Mac is given: each page lists its own, in features/<page>/mac/. The door's names on main stay where they were.
  const given = text => listed(text, 'import').flatMap(({ names, from }) => names.map(name => ({ name, from })));
  /* Both lists are put back as main had them, so anything else a branch did to one would be lost. */
  const rest = text => text.replace(/^import [^;]*;\n+/gm, '').replace(/^ {2}\w+,\n/gm, '');
  const added = file => {
    const [mine, mains] = [read(file), git(['show', `${before}:${file}`]) + '\n'];
    if (rest(mine) !== rest(mains))
      throw new Error(`${file} is changed beyond its list. Take that part out, and do it after.`);
    writeFileSync(path.join(root, file), mains);
    const had = new Set(given(mains).map(({ name }) => name));
    return { all: given(mine), added: given(mine).filter(({ name }) => !had.has(name)) };
  };
  const giveMac = (page, file, some) =>
    write(`features/${page}/mac/${file}.ts`, grouped('export', some.map(({ name, from }) => ({ name, from: from.replace(`../../features/${page}/`, '../').replace('../../data-api/', '../../../data-api/') })))); // prettier-ignore
  const door = added(`${PACK}/door.mjs`).added;
  if (door.length) await giveMac(process.argv[2] ?? pageOf(root, before), 'door', door);
  for (const [page, rules] of Map.groupBy(added(`${PACK}/rules.mjs`).all, ({ from }) => from.split('/')[3]))
    await giveMac(page, 'rules', rules);

  await write('app/Frame.tsx', frameAsks(read('app/Frame.tsx')));
  for (const file of BY_NAME) await write(file, inOrder(file, read(file)));
  for (const file of MADE) rmSync(path.join(root, file), { force: true });
  const doc = read('docs/data-api.md').replace(/^\| File [^\n]*\n(\|[^\n]*\n)+\n?/m, '');
  await write('docs/data-api.md', doc.replace(...SAID));
}

/** `commit`, rewritten, as a commit of its own. */
async function rewritten(commit, before) {
  const root = mkdtempSync(path.join(tmpdir(), 'fv-move-'));
  try {
    git(['worktree', 'add', '--detach', '--force', root, commit]);
    await rewrite(root, before);
    git(['add', '-A'], root);
    return git(['commit-tree', git(['write-tree'], root), '-p', commit, '-m', 'The shared lists, split by page']);
  } finally {
    git(['worktree', 'remove', '--force', root]);
  }
}

/** The same for what a page gives the Mac: main's lines and the branch's new ones. */
function unitedGiven(mains, mine, old) {
  const [out, own, was] = [mains, mine, old].map(text =>
    listed(text, 'export').flatMap(({ names, from }) => names.map(name => ({ name, from }))),
  );
  const has = (some, { name, from }) => some.some(one => one.name === name && one.from === from);
  if (was.some(one => !has(own, one))) return null; // it took one out
  return grouped('export', [...out, ...own.filter(one => !has(was, one))]);
}

/** Main's list with what the branch added to it, or null when the branch changed something main has too. */
export function united(file, mains, mine, old) {
  const [out, own, was] = [mains, mine, old].map(text => entriesOf(file, text));
  if (own.some(e => was.some(o => o.name === e.name && o.code !== e.code))) return null;
  let text = mains;
  for (const entry of own.filter(e => !out.some(o => o.name === e.name)).reverse()) {
    const now = entriesOf(file, text);
    if (entry.isImport) {
      const header = /^(\/\/[^\n]*\n)*\n?/.exec(text)[0].length;
      text = text.slice(0, header) + entry.code + '\n' + text.slice(header);
      continue;
    }
    // After the last thing it names: a const has to be there before what uses it.
    const after = now.findLast(e => !e.isImport && new RegExp(`\\b${e.name}\\b`).test(entry.code)) ?? now.at(-1);
    const end = text.indexOf('\n', after.end) + 1;
    text = text.slice(0, end) + entry.text + text.slice(end);
  }
  return BY_NAME.includes(file) ? inOrder(file, text) : text;
}

/** Main as the branch last met it. One that took in another branch met it at two places: those are put together first, as
    git's own merge does. */
function metAt(split) {
  return git(['merge-base', '--all', 'HEAD', split])
    .split('\n')
    .reduce((one, two) => {
      const { stdout } = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', one, two], {
        encoding: 'utf8',
      });
      return git(['commit-tree', stdout.split('\n')[0], '-p', one, '-p', two, '-m', 'Where the branch met main']);
    });
}

async function main() {
  if (git(['status', '--porcelain', '--untracked-files=no'])) throw new Error('Commit your work first.');
  const split = git(['log', '--first-parent', '--diff-filter=A', '--format=%H', process.env.SPLIT_ON ?? 'origin/main', '--', 'scripts/new-code/move-lists.mjs']).split('\n').at(-1); // prettier-ignore
  if (!split) throw new Error('The split is not on main yet.');
  if (spawnSync('git', ['merge-base', '--is-ancestor', split, 'HEAD']).status === 0)
    return console.log('Moved already.');
  const before = metAt(split);
  const [base, ours] = [await rewritten(before, before), await rewritten('HEAD', before)];
  const merged = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', `--merge-base=${base}`, ours, split], { encoding: 'utf8' }); // prettier-ignore
  const [tree, ...conflicts] = merged.stdout.trim().split('\n');
  const inTree = (commit, file) => spawnSync('git', ['show', `${commit}:${file}`], { encoding: 'utf8' });
  spawnSync('git', ['merge', '--no-commit', '--no-ff', '-s', 'ours', split]);
  git(['read-tree', '-u', '--reset', tree]);
  const left = [];
  for (const file of new Set([...conflicts, ...UNITED, ...MAINS])) {
    const [main, mine, old] = [split, ours, base].map(commit => inTree(commit, file).stdout);
    const both = MACS.test(file) ? unitedGiven(main, mine, old) : UNITED.includes(file) && united(file, main, mine, old); // prettier-ignore
    if (PAGE_FILE.test(file) && !old) writeFileSync(file, mine);
    else if (both)
      writeFileSync(file, await prettier.format(both, { ...(await prettier.resolveConfig(file)), filepath: file })); // prettier-ignore
    else if (MAINS.includes(file)) writeFileSync(file, main);
    else {
      if (conflicts.includes(file)) left.push(file);
      continue;
    }
    git(['add', file]);
  }
  // As git leaves a conflict of its own: it won't commit until each is settled and added.
  for (const file of left) {
    const stages = [base, ours, split].flatMap((commit, i) => {
      const [mode, , hash] = git(['ls-tree', commit, '--', file]).split(/\s/);
      return hash ? [`${mode} ${hash} ${i + 1}\t${file}`] : [];
    });
    const input = [`0 ${'0'.repeat(40)}\t${file}`, ...stages].join('\n') + '\n';
    execFileSync('git', ['update-index', '--index-info'], { input });
  }
  const wiring = git(['diff', '-U0', base, ours, '--', ...MAINS]).split('\n').filter(l => /^\+[^+]/.test(l)); // prettier-ignore
  if (wiring.length) console.log(`\nThese are main's now (each page is wired there already). What you had added:\n${wiring.join('\n')}`); // prettier-ignore
  if (left.length) return console.log(`\nSettle these, then git add and git commit:\n  ${left.join('\n  ')}`);
  const { status } = spawnSync('git', ['commit', '-q', '-m', 'Merge main: the shared lists, split by page'], { stdio: 'inherit' }); // prettier-ignore
  if (status) return console.log('\nThe move is staged, and the commit was stopped. Fix what is above, git add it, then git commit.'); // prettier-ignore
  console.log(
    '\nMoved. Next: git merge origin/main, node scripts/door-swift.mjs, npm run typecheck, npm run check:new.',
  );
}

if (!process.env.MOVE_LISTS_IMPORT) await main();
