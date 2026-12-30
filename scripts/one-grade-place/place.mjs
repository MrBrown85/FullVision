// One place works out a grade: layer/grades/ (docs/decisions/2026-12-30-one-place-for-grade-math.md). This finds every other
// place a live file does, or asks shared/calc.ts to. tests/one-grade-place.test.js holds what it finds to today's list,
// tests/one-grade-place.json, which only gets shorter.
//
//   node scripts/one-grade-place/place.mjs            what is still left
//   node scripts/one-grade-place/place.mjs --update   writes the list again from the code, unless it would have more on it
//   node scripts/one-grade-place/place.mjs HEAD^1     fails when the list has more on it than it had at that commit (ci.yml)
//
// Three things are on the list, each under its file:
//   calc    a name taken from shared/calc.ts, by an import, through a file that passes it on, or from the window
//   insides a part of the calculator taken out of it, to work a grade out with: a mean, or what a rubric's row is worth
//   sums    a grade worked out on the spot (sums.mjs, which says what it can't see)
// A sum that has a grade's shape and isn't one says so beside it: `// Not a grade: how wide the bar is`.
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { traverse } from '@babel/core';
import { format, resolveConfig } from 'prettier';
import { filesAt, liveFiles, once, readOnce } from './live.mjs';
import { bare, sumLines, sumsIn } from './sums.mjs';

/** @typedef {import('./live.mjs').Source} Source */
/** @typedef {{ calc?: string[], insides?: string[], sums?: string[] }} Left */
/** @typedef {Record<string, Left>} List */

const ROOT = resolve(import.meta.dirname, '../..');
const LIST = 'tests/one-grade-place.json';
const CALC = 'shared/calc.ts';
/** What is said of a file that takes no one name. */
const WHOLE = { loads: '(nothing by name)', all: '(everything)' };
const KINDS = /** @type {const} */ (['calc', 'insides', 'sums']);
const isPlace = (/** @type {string} */ file) => file.startsWith('layer/grades/') || file === CALC;

/** Every other name in layer/grades/ answers a question about a grade. These are what it adds up with. levelOnRow is how
    door/ asks for a rubric row's worth, which is not always the level given on it. */
/** @type {Record<string, string[]>} */
const INSIDES = {
  'layer/grades/numbers.ts': ['mean', 'median', 'sum'],
  'layer/grades/piece.ts': ['rowLevel'],
  'layer/grades/scale.ts': ['letterOf', 'levelOfPercent', 'levelOfPoints', 'percentOf', 'pointsOfLevel'],
  'door/studentRubrics.ts': ['levelOnRow'],
};

const exportsOf = once(
  (/** @type {any} */ tree) =>
    /** @type {string[]} */ (
      tree.body.flatMap((/** @type {any} */ { type, declaration, specifiers = [] }) => {
        if (type !== 'ExportNamedDeclaration' || /^TS(?:Interface|TypeAlias)/.test(declaration?.type)) return [];
        const declared = declaration?.declarations?.map((/** @type {any} */ each) => each.id.name) ?? [
          declaration?.id?.name,
        ];
        return [...declared, ...specifiers.map((/** @type {any} */ each) => each.exported.name)].filter(Boolean);
      })
    ),
);

const wordsIn = once((/** @type {Source} */ { text }) => new Set(text.match(/[\w$]+/g)));
const isWindow = (/** @type {any} */ node) => /^(?:window|globalThis|self)$/.test(bare(node)?.name ?? '');
/** Every bare name nothing in the file makes, and each one asked of the window. */
const windowNames = once((/** @type {Source} */ { tree }) => {
  /** @type {string[]} */
  const found = [];
  traverse(/** @type {any} */ ({ type: 'File', program: tree }), {
    Program: path => void found.push(...Object.keys(/** @type {any} */ (path.scope).globals)),
    // window.x, window['x'] and (window as any).x
    MemberExpression({ node }) {
      const { object, property } = /** @type {any} */ (node);
      if (isWindow(object)) found.push(property.name ?? property.value);
    },
    // const { x } = window
    VariableDeclarator({ node: { id, init } }) {
      if (id.type !== 'ObjectPattern' || !isWindow(init)) return;
      found.push(...id.properties.map(each => /** @type {any} */ (each).key?.name));
    },
  });
  return found;
});
/** The names of `all` a file reads off the window. @param {Source} source @param {Set<string>} all */
const offTheWindow = (source, all) =>
  all.isDisjointFrom(wordsIn(source)) ? [] : windowNames(source).filter(name => all.has(name));

/** Who passes a name on from another file: `export { x } from`, or an import of it that is exported again.
    @param {Map<string, Source>} live @param {string} root @param {Record<string, string[]>} from */
function passedOn(live, root, from) {
  const known = { ...from };
  for (let isMore = true; isMore;) {
    isMore = false;
    for (const [file, { tree, imports }] of live) {
      if (isPlace(file)) continue;
      const out = new Set(exportsOf(tree));
      const names = imports.flatMap(each =>
        (filesAt(root, file, each.from) ?? []).flatMap(at =>
          (known[at] ?? []).filter(name => each.names.includes('*') || (each.names.includes(name) && out.has(name))),
        ),
      );
      const isAll = tree.body.some((/** @type {any} */ { type }) => type === 'ExportAllDeclaration');
      const passed = names.filter(name => (isAll || out.has(name)) && !known[file]?.includes(name));
      if (!passed.length) continue;
      known[file] = [...(known[file] ?? []), ...passed];
      isMore = true;
    }
  }
  return known;
}

/** The names of `from` a file takes. @param {Source} source @param {string} root @param {Record<string, string[]>} from */
const takenBy = ({ file, imports }, root, from) =>
  imports.flatMap(({ from: asked, names }) =>
    (filesAt(root, file, asked) ?? []).flatMap(at => {
      const all = from[at];
      if (!all || at === file) return [];
      if (at === CALC && !names.length) return [WHOLE.loads];
      if (names.includes('*')) return at in INSIDES || at === CALC ? [WHOLE.all] : [];
      return names.filter(name => all.includes(name));
    }),
  );

const NOT_ONE = /(?:\/\/|\/\*|--)\s*Not a grade:\s*(.*?)\s*(?:\*\/|$)/;
const tidy = (/** @type {string} */ code) => code.replace(/\s+/g, ' ');
const sorted = (/** @type {string[]} */ all) => [...new Set(all)].sort();

/** Less each sum with a note of its own, on its line or the one above. `idle`: the notes with no sum by them.
    @param {string} file @param {string} text @param {readonly { line: number, text: string }[]} found */
function unexcused(file, text, found) {
  const notes = text.split('\n').flatMap((line, at) => ((NOT_ONE.exec(line)?.[1]?.length ?? 0) >= 10 ? [at + 1] : []));
  const sums = found.filter(({ line }) => {
    const at = notes.findIndex(note => note === line || note === line - 1);
    if (at >= 0) notes.splice(at, 1);
    return at < 0;
  });
  return { sums: sums.map(each => tidy(each.text)).sort(), idle: notes.map(line => `${file}:${line}`) };
}

const sumsLeft = once((/** @type {Source} */ { file, text, tree }) => {
  const found = sumsIn(tree).map(({ node }) => ({ line: node.loc.start.line, text: text.slice(node.start, node.end) }));
  return unexcused(file, text, found);
});

/** Imports nothing here can follow, on purpose. */
const UNREAD = [
  's/app.ts import(address(f) + retry)', // GRADE_FILES again, from a new address: each is imported by its path above it
  'shared/photo-readers.ts import(/* @vite-ignore */ LIBRARY_URL)', // a library's own file, not ours
];
/** @param {Map<string, Source>} live @param {string} root @param {Record<string, string>} edits */
const unreadIn = (live, root, edits) =>
  [...live.values()]
    .flatMap(({ file, imports, unread }) => [
      ...unread.map(each => `${file} ${each}`),
      ...imports
        .filter(({ from }) => filesAt(root, file, from, { edits }) === null)
        .map(({ from }) => `${file} ${from}`),
    ])
    .filter(each => !UNREAD.includes(each));

/** What is left outside layer/grades/ in a copy of the repo, and the "Not a grade" notes with no sum by them.
    @param {string} [root] @param {Record<string, string>} [edits] files as they would be, for a test
    @returns {{ left: List, idle: string[], unread: string[] }} */
export function whatIsLeft(root = ROOT, edits = {}) {
  const live = liveFiles(root, edits);
  const names = exportsOf(live.get(CALC)?.tree ?? { body: [] });
  const calc = passedOn(live, root, { [CALC]: names });
  const insides = passedOn(live, root, INSIDES);
  const all = new Set(names);
  /** @type {List} */
  const left = {};
  /** @type {string[]} */
  const idle = [];
  /** @param {string} file @param {Required<Left>} found */
  const put = (file, found) => {
    const some = Object.fromEntries(KINDS.filter(kind => found[kind].length).map(kind => [kind, found[kind]]));
    if (Object.keys(some).length) left[file] = some;
  };
  for (const [file, source] of [...live].sort(([one], [other]) => (one < other ? -1 : 1))) {
    if (file === CALC) continue;
    const taken = sorted([...takenBy(source, root, calc), ...offTheWindow(source, all)]);
    const { sums, idle: own } = isPlace(file) ? { sums: [], idle: [] } : sumsLeft(source);
    idle.push(...own);
    put(file, { calc: taken, insides: isPlace(file) ? [] : sorted(takenBy(source, root, insides)), sums });
  }
  for (const kind of /** @type {const} */ (['sql', 'swift']))
    for (const file of globSync(kind === 'sql' ? 'database/{functions,tables}/*.sql' : 'ios/**/*.swift', {
      cwd: root,
    }).sort()) {
      if (/Tests\/|\.build\//.test(file)) continue;
      const text = edits[file] ?? readOnce(resolve(root, file));
      const { sums, idle: own } = unexcused(file, text, sumLines(text, kind));
      idle.push(...own);
      put(file, { calc: [], insides: [], sums });
    }
  return { left, idle, unread: unreadIn(live, root, edits) };
}

/** @param {string} [root] @returns {List} */
export const readList = (root = ROOT) => JSON.parse(readFileSync(resolve(root, LIST), 'utf8'));

/** @param {string[]} all @param {string[]} [less] each taken away once */
const without = (all, less = []) => {
  const rest = [...less];
  return all.filter(one => {
    const at = rest.indexOf(one);
    if (at >= 0) rest.splice(at, 1);
    return at < 0;
  });
};
/** @param {List} one @param {List} other what `one` has and `other` hasn't @returns {[string, typeof KINDS[number], string][]} */
const beyond = (one, other) =>
  Object.entries(one).flatMap(([file, left]) =>
    KINDS.flatMap(kind =>
      without(left[kind] ?? [], other[file]?.[kind]).map(each => /** @type {any} */ ([file, kind, each])),
    ),
  );

const SAID = {
  calc: (/** @type {string} */ name) =>
    `takes ${name} from shared/calc.ts, the old grade math. Take it from layer/grades/.`,
  insides: (/** @type {string} */ name) =>
    `takes ${name} out of the calculator to work a grade out itself. Ask layer/grades/ for the finished answer.`,
  sums: (/** @type {string} */ sum) => `works out a grade itself: ${sum}. Ask layer/grades/ for it, or add it there.`,
};

/** In plain words, what is wrong. [] when what is left is the list, no more and no less.
    @param {ReturnType<typeof whatIsLeft>} now @param {List} list */
export function placeProblems({ left, idle, unread }, list) {
  const added = beyond(left, list).map(([file, kind, each]) => `${file} ${SAID[kind](each)}`);
  const gone = beyond(list, left).map(([file, kind, each]) => `${file} (${kind}): ${each}`);
  return [
    ...(added.length ? ['If a sum here is not a grade, say so beside it: // Not a grade: why'] : []),
    ...added,
    ...(gone.length
      ? [`The list is not as the code is. Write it again: node scripts/one-grade-place/place.mjs --update`, ...gone]
      : []),
    ...unread.map(
      each => `${each}: this import can't be followed, so nothing in it is checked. Write its path out, to a file.`,
    ),
    ...idle.map(at => `${at} says "Not a grade", and nothing beside it looks like one. Take the note out.`),
  ];
}

/** @param {List} list */
const count = list =>
  Object.values(list).reduce((all, left) => all + KINDS.flatMap(kind => left[kind] ?? []).length, 0);

/** What a list has more of than it had: a name taken in a file that didn't take it, or more sums in all. A file that is no
    longer there may have passed its names on to a new one, which it became. @param {List} before @param {List} now
    @param {{ isThere: (file: string) => boolean, isNew: (file: string) => boolean }} files @returns {string[]} */
export function grown(before, now, { isThere, isNew }) {
  const passed = Object.entries(before).flatMap(([file, had]) =>
    isThere(file) ? [] : [...(had.calc ?? []), ...(had.insides ?? [])],
  );
  const names = beyond(now, before).filter(
    ([file, kind, each]) =>
      kind !== 'sums' && !(before[file]?.[kind] && each === WHOLE.loads) && !(isNew(file) && passed.includes(each)),
  );
  const sums = (/** @type {List} */ list) => Object.values(list).flatMap(had => had.sums ?? []).length;
  const more = sums(now) > sums(before) ? beyond(now, before).filter(([, kind]) => kind === 'sums') : [];
  return [...names, ...more].map(([file, kind, each]) => `${file} ${SAID[kind](each)}`);
}

/** A list from before with the sums this check finds in those files as they were: one it has only now learned to see is not
    a new one. @param {Record<string, string>} were @param {List} before @returns {List} */
export function seenIn(were, before) {
  const { left } = whatIsLeft(ROOT, were);
  const seen = Object.keys(were).map(file => [file, { ...before[file], sums: left[file]?.sums ?? [] }]);
  return { ...before, ...Object.fromEntries(seen) };
}

const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
/** @param {string} commit @returns {List | null} */
function listAt(commit) {
  return git('ls-tree', '--name-only', commit, LIST).trim() ? JSON.parse(git('show', `${commit}:${LIST}`)) : null;
}
/** @param {List} list */
async function save(list) {
  const as = await resolveConfig(resolve(ROOT, LIST));
  writeFileSync(resolve(ROOT, LIST), await format(JSON.stringify(list), { ...as, parser: 'json' }));
}
const isInRepo = (/** @type {string} */ file) => existsSync(resolve(ROOT, file));
/** What `now` has more of than `before` had, at that commit. @param {string} commit @param {List} before @param {List} now */
function moreSince(commit, before, now) {
  const isNew = (/** @type {string} */ file) => !git('ls-tree', '--name-only', commit, file).trim();
  const files = beyond(now, before).flatMap(([file, kind]) => (kind === 'sums' && !isNew(file) ? [file] : []));
  const were = Object.fromEntries(files.map(file => [file, git('show', `${commit}:${file}`)]));
  return grown(seenIn(were, before), now, { isThere: isInRepo, isNew });
}
/** Where this branch left main, which its pull request is compared with. */
function leftMain() {
  try {
    return git('merge-base', 'HEAD', 'origin/main').trim();
  } catch {
    return 'HEAD';
  }
}
/** @param {string[]} problems */
function stopFor(problems) {
  if (!problems.length) return;
  console.error(`Only layer/grades/ works out a grade, and its list only gets shorter.\n${problems.join('\n')}`);
  process.exit(1);
}

if (import.meta.main) {
  const [asked] = process.argv.slice(2);
  if (asked && asked !== '--update') {
    const [before, list] = [listAt(asked), readList()];
    console.log(
      `Grade math outside layer/grades/: ${count(list)}${before ? `, from ${count(before)}` : ', the first list'}`,
    );
    stopFor(before ? moreSince(asked, before, list) : []);
  } else {
    const now = whatIsLeft();
    if (asked) {
      stopFor(isInRepo(LIST) ? moreSince(leftMain(), readList(), now.left) : []);
      await save(now.left);
    }
    stopFor(placeProblems(now, readList()));
    console.log(`${count(now.left)} left in ${Object.keys(now.left).length} files.`);
  }
}
