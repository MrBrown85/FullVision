/**
 * What can be checked in a Help page without opening the app: tests/help-labels.test.js runs these on every pull
 * request, and scripts/help-walk.mjs before it plays the page. The rules are in docs/help-authoring.md.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { numberedSteps } from './build-help.mjs';
import { isStep, lastAction, parseStep } from './help-steps.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ── The app's own words ───────────────────────────────────── */

const isCode = f => /\.(js|ts|tsx)$/.test(f) && !/\.d\.ts$|\.test\.tsx?$|\.stories\.tsx$|(^|\/)tests\//.test(f);

// Labels sit in JS strings and HTML: undo the escapes one can carry there. An article may type an apostrophe straight
// where the app has a curly one.
const plain = text =>
  String(text)
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(['"`])/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#x27;|&rsquo;|[’‘]/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ');

const isStudentPage = a => a.section === 'Student Page and Student Voice' || a.open.startsWith('/s/');
const isPhone = a => a.section === 'Phone App' || [a.open, a.demo].some(at => at.startsWith('/teacher-mobile'));

const read = new Map();
function sourceIn(dir) {
  if (!read.has(dir)) {
    const files = readdirSync(join(ROOT, dir), { recursive: true }).filter(f => isCode(f) || f.endsWith('index.html'));
    read.set(dir, files.map(f => plain(readFileSync(join(ROOT, dir, f), 'utf-8'))).join('\n'));
  }
  return read.get(dir);
}

const signInPage = plain(readFileSync(join(ROOT, 'login.html'), 'utf-8'));

/** The code of the app a page is about: the web app, and the phone's or the student page's when it is about that. */
export const appSource = a =>
  ['app', 'features', 'ui', 'data-api', 'shared', isPhone(a) && 'teacher-mobile', isStudentPage(a) && 's']
    .filter(Boolean)
    .map(sourceIn)
    .concat(signInPage)
    .join('\n');

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A label is a whole string or a whole piece of text, so "Save" is not found inside "Save Categories". It may go on with
    a name: {…}, or "for {…}" as in "Add an overall comment for {…}". */
export const isLabel = (label, source) =>
  new RegExp(
    '(^|[>\'"`}]\\s*)' +
      reEsc(plain(label)) +
      '(\\s*[<\'"`:…▾›]|(\\s+(for|to|from|of|in|on|with|by))?\\s*\\$?\\{|\\s*$)',
    'm',
  ).test(source);

/* ── Names ─────────────────────────────────────────────────── */

const SAMPLE = readFileSync(join(ROOT, 'data-api/sampleClass.json'), 'utf-8');
/** @type {{ first: string, last: string, preferred: string }[]} */
const STUDENTS = JSON.parse(SAMPLE)
  .things.filter(({ thing }) => thing === 'person')
  .map(({ fields: { firstName: first, lastName: last, preferred } }) => ({ first, last, preferred }));
const FULL_NAMES = STUDENTS.flatMap(s => [`${s.first} ${s.last}`, `${s.preferred} ${s.last}`]);
const NAME_PARTS = new Set(STUDENTS.flatMap(s => [s.first, s.last, s.preferred]));

/** Pairs of capitalised words that look like a person and are no one in Demo Mode's class. A guess: a word that is
    also written small somewhere in the app, or a pair the app says, is not a person. */
function strangers(text, source) {
  const pairs = [...text.matchAll(/(?=\b(\p{Lu}[\p{Ll}]+) (\p{Lu}[\p{L}-]+))/gu)].map(m => [m[1], m[2]]);
  const isWord = w => !NAME_PARTS.has(w) && new RegExp(`\\b${reEsc(w.toLowerCase())}\\b`).test(source);
  return pairs
    .filter(([a, b]) => !isWord(a) && !isWord(b))
    .map(pair => pair.join(' '))
    .filter(name => !FULL_NAMES.includes(name) && !source.includes(name));
}

/** Every piece of text in Demo Mode's class: its assessments, rubrics and folders among them. */
const SAMPLE_WORDS = [];
JSON.parse(SAMPLE, (_, value) => {
  if (typeof value === 'string') SAMPLE_WORDS.push(value);
  return value;
});

/** What a page may also quote in bold: what is in Demo Mode's class, and the curriculum's courses, folders and competencies. */
const COURSES = Object.values(JSON.parse(readFileSync(join(ROOT, 'curriculum_by_course.json'), 'utf-8')));
const DEMO_WORDS = new Set(
  [
    ...FULL_NAMES,
    ...SAMPLE_WORDS,
    ...COURSES.flatMap(({ course_name: name, categories }) => [
      name,
      ...categories.flatMap(folder => [folder.name, ...folder.competencies.map(c => c.short_label)]),
    ]),
  ]
    .filter(Boolean)
    .map(plain),
);

/* ── The checks ────────────────────────────────────────────── */

export const boldIn = text => [...text.matchAll(/\*\*([^*]+)\*\*/g)].map(m => plain(m[1].replace(/:$/, '').trim()));

const QUOTED = /"(?<double>(?:[^"\\]|\\.)*)"|'(?<single>(?:[^'\\]|\\.)*)'|\/(?<pattern>(?:[^/\\]|\\.)*)\//.source;
/** The name of a role (an input's own name="…" is no name on screen), text in any spelling, or a box's hint. */
const NAME = new RegExp(
  String.raw`(?:(?<=\brole=[^>]*\[)name=|\btext=|:(?:has-)?text(?:-is)?\(|(?<hint>\b(?:placeholder|aria-label)[*^$~|]?=))(?:${QUOTED})` +
    String.raw`|^text=(?<bare>[^"'/].*)$`,
  'g',
);

/** The names a selector looks for. A pattern or a hint may hold more than the page prints, such as a student's name. */
const namesIn = sel =>
  sel.split(' >> ').flatMap(part =>
    [...part.trim().matchAll(NAME)].map(({ groups: { hint, double, single, pattern, bare } }) => {
      const name = plain((double ?? single ?? pattern ?? bare).replace(/\\(.)/g, '$1'));
      return hint || pattern !== undefined ? { pattern: name } : { name };
    }),
  );

export const DOES = /^(click|fill|select|upload|press)\b/;

/** A label less what the page draws round its words: a + before them, a number after them, or nothing but a number.
    A comment's own line for a class says so after it (features/reporting/model/composed.ts). */
const wordsOf = label => label.replace(/^\+ /, '').replace(/ (\d+|for the Class)$/, '');
const isNumber = label => /^[\d.]+×?$/.test(label);

/** @returns {string[]} each label of the page, or bold phrase in it, that isn't one */
export function labelFaults(a, source = appSource(a)) {
  const labels = a.labels.map(plain);
  return [
    ...a.labels
      .filter(l => !DEMO_WORDS.has(plain(l)) && !isNumber(l) && !isLabel(l, source) && !isLabel(wordsOf(l), source))
      .map(l => `label "${l}" is not in the app's code`),
    ...[...new Set(boldIn(a.body))].filter(b => !labels.includes(b)).map(b => `bold "${b}" is not under labels`),
  ];
}

/** For each numbered step, what its `##` section says before it. */
function saidBefore(body) {
  return body.split(/^(?=## )/m).flatMap(section => {
    const before = [];
    let said = '';
    for (const line of section.split('\n')) {
      if (/^\d+\.\s/.test(line)) before.push(said);
      said += line + '\n';
    }
    return before;
  });
}

/** Whether what is on screen has a bold phrase, as whole words. */
export const isIn = (screen, bold) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${reEsc(bold)}(?![\\p{L}\\p{N}])`, 'u').test(plain(screen));

const peopleIn = text => FULL_NAMES.filter(name => plain(text).includes(name));

/** Whether a text says a selector's name: in bold, or a student's in any way. */
function says(text, { name, pattern }) {
  const said = [...boldIn(text), ...peopleIn(text)];
  if (name === undefined) return said.some(s => pattern.includes(s));
  return said.includes(name) || peopleIn(text).some(person => name.includes(person));
}

const unknownKeys = (map, known) =>
  Object.keys(map)
    .filter(key => !known.includes(key))
    .map(key => `unknown key "${key}"`);

const finishedFaults = done => [
  ...[!done.see && 'done: no see', !done.alt && 'done: no alt'].filter(Boolean),
  ...unknownKeys(done, ['see', 'alt', 'crop']).map(fault => `done: ${fault}`),
];

function stepFaults(text, before, entry, k) {
  const { do: raws = [], alt, done } = entry;
  const faults = raws.filter(raw => !isStep(raw)).map(raw => `not understood (${raw})`);
  if (!raws.length) faults.push('no do: in its walk entry');
  if (!alt) faults.push('no alt');
  faults.push(...unknownKeys(entry, ['do', 'alt', 'crop', 'ring', 'fresh', 'done']));
  if (done) faults.push(...finishedFaults(done));
  const steps = raws.filter(isStep).map(parseStep);
  const last = lastAction(steps);
  for (const [i, { raw, sel, targets }] of steps.entries()) {
    if (!targets) continue;
    // What the last action presses is named in the step. Where it is, and what came before, may be named above it.
    const parts = sel.split(' >> ');
    const pressed = i === last ? namesIn(parts.at(-1)) : [];
    const others = namesIn(i === last ? parts.slice(0, -1).join(' >> ') : sel);
    for (const name of pressed)
      if (!says(text, name)) faults.push(`"${name.name ?? name.pattern}" is not in bold in the step (${raw})`);
    for (const name of others)
      if (!says(before + text, name))
        faults.push(`"${name.name ?? name.pattern}" is not in bold in the step or above it in its section (${raw})`);
    if (pressed.length || others.length) continue;
    if (/nth|:first|:last/.test(sel)) faults.push(`depends on order alone (${raw})`);
  }
  const isNamed = !steps[last]?.targets || namesIn(steps[last].sel.split(' >> ').at(-1)).length;
  if (!isNamed && !boldIn(text).length && !peopleIn(text).length)
    faults.push(`what it presses has no name, so the step needs a bold label or a student's name (${steps[last].raw})`);
  return faults.map(fault => `step ${k}: ${fault}`);
}

function sceneFaults(a) {
  const walked = a.walk.flatMap(entry => entry.do || []);
  let from = 0;
  const faults = [];
  for (const [i, scene] of a.scenes.entries())
    for (const raw of scene.steps || []) {
      const step = raw.replace(/\s+@\S+$/, '');
      if (!DOES.test(step)) continue;
      const at = walked.indexOf(step, from);
      if (at >= 0) from = at + 1;
      else faults.push(`scene ${i + 1}: ${walked.includes(step) ? 'out of order' : 'not in walk'} (${step})`);
    }
  return faults;
}

/** The articles' slugs, old ones too. @param {string} dir */
export function slugsIn(dir = join(ROOT, 'help', 'articles')) {
  const files = readdirSync(dir).filter(f => f.endsWith('.md'));
  const old = files.flatMap(f => {
    const block = readFileSync(join(dir, f), 'utf-8').match(/^aliases:.*\n((?:\s*- .*\n)*)/m);
    return block ? [...block[1].matchAll(/- ([\w-]+)/g)].map(m => m[1]) : [];
  });
  return new Set([...files.map(f => f.slice(0, -3)), ...old]);
}

/**
 * Every fault in one converted page.
 * @param {ReturnType<typeof import('./build-help.mjs').readArticle>} a
 */
export function pageFaults(a, { source = appSource(a), slugs = slugsIn() } = {}) {
  const faults = [...a.unknown.map(key => `unknown key "${key}"`), ...labelFaults(a, source)];
  const links = [...a.body.matchAll(/\]\(([a-z0-9-]+)(#[\w-]*)?\)/g)].map(m => m[1]);
  for (const slug of new Set([...links, ...a.next]))
    if (!slugs.has(slug)) faults.push(`links to "${slug}", which has no page`);
  const alts = [...a.walk, ...a.walk.map(({ done }) => done), a.done].map(part => part?.alt);
  const words = [a.summary, a.body, ...alts, ...a.scenes.map(s => s.say)].filter(Boolean).join('\n');
  for (const name of new Set(strangers(plain(words), source)))
    faults.push(`"${name}" looks like a person who is not in Demo Mode's class`);
  if (a.kind === 'reference') return faults;

  const steps = numberedSteps(a.body);
  if (steps.length !== a.walk.length)
    faults.push(`${steps.length} numbered steps in the body, ${a.walk.length} entries in walk`);
  if (/^!\[/m.test(a.body)) faults.push('a picture line in the body: the build puts the pictures in');
  const before = saidBefore(a.body);
  a.walk.forEach((entry, i) => faults.push(...stepFaults(steps[i] ?? '', before[i] ?? '', entry, i + 1)));
  if (a.done) faults.push(...finishedFaults(a.done));
  else if (!a.walk.some(({ done }) => done)) faults.push('no finished picture: it needs a done');
  return [...faults, ...sceneFaults(a)];
}
