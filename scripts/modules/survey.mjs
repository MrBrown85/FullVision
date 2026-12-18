// scripts/modules/survey.mjs: convert.mjs --survey, the converter's ledger. It plans every classic app file in the
// folders named as one batch (what a batch pull request would convert), and writes each file's refusal codes to
// scripts/modules/refusals.json, with how many files each code blocks. The code that blocks the most is the next
// rule to teach the converter (rules.mjs); a file with no refusal is READY. The ledger is written on the Mac that
// runs the survey and is not committed (.gitignore): every batch rewrote it, and two batches always conflicted on
// it. A survey keeps the folders it was not asked for from the copy already on disk, if there is one.
//
//   node scripts/modules/convert.mjs --survey [dir…] [--types]
//
// --types also runs the two type checks with each READY file converted (types-check.mjs), and marks the ones that
// raise errors CALLER_TYPES.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { planFiles, studyAll, editsFor } from './convert.mjs';
import { proveFiles } from './prove.mjs';
import { overlay } from './repo.mjs';
import { testWords } from './readers.mjs';
import { typeRises } from './types-check.mjs';

export const LEDGER = 'scripts/modules/refusals.json';
const DETAIL = 240;

/* The files docs/plans/es-modules-plan.md converts in a later slice than the one surveyed: grade math (slice 5), the
   data layer (slice 6), and the two entries that boot a page, teacher-mobile/shell.ts and teacher/router.ts (slice
   10). The survey leaves them classic, so no batch imports from them. Naming one on the command line (convert.mjs
   FILE) still converts it. The ledger keeps each folder's entries when another is surveyed, and counts each folder (byDir). */
export const LATER_SLICES = [
  /* teacher/calc-scale.ts became a module on its own; shared/calc.ts waits for the student page to load a module on
     demand (s/app.ts GRADE_FILES, slice 8) and for a getter and setter bridge (The Bridge, rule 2). */
  [/^shared\/calc\.(?:js|ts)$/, 'slice 5 of the plan, grade math (Colin reviews it)'],
  [/^shared\/(?:data[^/]*|offline-queue|supabase)\.(?:js|ts)$/, 'slice 6 of the plan, the data layer'],
  [/^teacher-mobile\/shell\.(?:js|ts)$/, "slice 10 of the plan, the entry points: it boots the phone's page"],
  [/^teacher\/router\.(?:js|ts)$/, "slice 10 of the plan, the entry points: it boots the desktop's page"],
];
const laterSlice = rel => (LATER_SLICES.find(([re]) => re.test(rel)) || [])[1];

/** Each classic file in `dirs` → { codes, detail }, codes ['READY'] for a file the converter converts and proves. */
export function survey(repo, dirs, { types = false } = {}) {
  const S = studyAll(repo);
  const words = testWords(repo);
  const classic = [...S.files.keys()].filter(f => !S.files.get(f).module && dirs.some(d => f.startsWith(d + '/')));
  const files = {};
  for (const rel of classic.filter(laterSlice)) files[rel] = entry([{ code: 'LATER_SLICE', text: laterSlice(rel) }]);
  const plans = planFiles(S, words, classic.filter(f => !laterSlice(f)).sort());
  for (const p of plans) files[p.rel] = entry(p.refusals);

  /* What the planning passes must still prove: the whole batch, as a batch pull request would convert it. */
  const ready = plans.filter(p => !p.refusals.length);
  const rels = ready.map(p => p.rel);
  const proof = proveFiles(repo, overlay(repo, editsFor(repo, S, ready, rels)), rels);
  for (const [rel, text] of notProved(proof.lines)) if (files[rel]) files[rel] = entry([{ code: 'NOT_PROVED', text }]);

  if (types) {
    const tries = rels
      .filter(rel => files[rel].codes[0] === 'READY')
      .map(rel => ({ rel, plans: planFiles(S, words, [rel]) }))
      .filter(t => !t.plans[0].refusals.length)
      .map(t => ({ rel: t.rel, edits: editsFor(repo, S, t.plans, [t.rel]) }));
    for (const [rel, rose] of typeRises(repo.root, tries))
      if (rose.length) files[rel] = entry([{ code: 'CALLER_TYPES', text: `raises type errors in ${rose.join(', ')}` }]);
  }
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The files a proof's lines say it did not prove → why. */
export function notProved(lines) {
  return new Map(
    lines
      .map(l => /^NOT PROVED (\S+): (.*)$/.exec(l))
      .filter(Boolean)
      .map(m => [m[1], m[2]]),
  );
}

function entry(refusals) {
  const codes = [...new Set(refusals.map(r => r.code))];
  if (!codes.length) return { codes: ['READY'] };
  const detail = refusals[0].text;
  return { codes, detail: detail.length > DETAIL ? detail.slice(0, DETAIL - 1) + '…' : detail };
}

/** Per code: how many files it blocks, and how many it alone blocks (those a rule for it would free). */
export function countCodes(files) {
  const out = {};
  for (const { codes } of Object.values(files))
    for (const c of codes) {
      out[c] ||= { files: 0, alone: 0 };
      out[c].files++;
      if (codes.length === 1) out[c].alone++;
    }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].files - a[1].files || (a[0] < b[0] ? -1 : 1)));
}

/** The ledger with the surveyed folders replaced and every other folder's entries kept. */
export function ledgerText(old, dirs, files) {
  const kept = Object.fromEntries(
    Object.entries((old && old.files) || {}).filter(([f]) => !dirs.some(d => f.startsWith(d + '/'))),
  );
  const all = Object.fromEntries(Object.entries({ ...kept, ...files }).sort(([a], [b]) => (a < b ? -1 : 1)));
  const surveyed = [...new Set([...((old && old.dirs) || []), ...dirs])].sort();
  const ledger = {
    about:
      'Written by node scripts/modules/convert.mjs --survey: why the converter refuses each classic app file, by ' +
      'code (CODES in convert.mjs). READY files convert as they are. Each round teaches the converter the code that ' +
      'blocks the most files (rules.mjs) and converts the files it frees.',
    dirs: surveyed,
    counts: countCodes(all),
    byDir: Object.fromEntries(
      surveyed.map(d => [
        d,
        countCodes(Object.fromEntries(Object.entries(all).filter(([f]) => f.startsWith(d + '/')))),
      ]),
    ),
    files: all,
  };
  return JSON.stringify(ledger, null, 2) + '\n';
}

/** The command: survey, write the ledger, print the counts. */
export function runSurvey(repo, dirs, opts) {
  const files = survey(repo, dirs, opts);
  const file = path.join(repo.root, LEDGER);
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  const text = ledgerText(old, dirs, files);
  fs.writeFileSync(file, text);
  execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', LEDGER], { cwd: repo.root, stdio: 'inherit' });
  const counts = countCodes(files);
  const lines = [`${Object.keys(files).length} classic files in ${dirs.join(', ')}:`];
  for (const [code, n] of Object.entries(counts))
    lines.push(
      `  ${code.padEnd(26)} ${String(n.files).padStart(4)} files${code === 'READY' ? '' : `, ${n.alone} by it alone`}`,
    );
  const ready = Object.entries(files).filter(([, e]) => e.codes[0] === 'READY');
  if (ready.length) lines.push('', 'READY: ' + ready.map(([f]) => f).join(' '));
  lines.push('', `Written: ${LEDGER}`);
  return lines.join('\n');
}
