/** Finds where source works a grade out by hand and not through shared/calc.ts: tests/grade-format-guard.test.js. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { keptSource } from './kept-source.js';

const ROOT = new URL('../../', import.meta.url).pathname;
// Where grades are meant to be formatted, plus data files of sentences.
const EXEMPT = new Set(['shared/calc.ts', 'shared/constants.ts', 'shared/comment-bank.js', 'shared/seed-data.js']);
// Every file but calc.js (where grades are read) and the sample class.
const ROUND_EXEMPT = new Set(['shared/calc.ts', 'shared/seed-data.js']);
const isApp = file => /\.(js|ts|tsx)$/.test(file) && !/\.d\.ts$|(^|\/)tests?\//.test(file);

const filesIn = (folders, exempt) =>
  folders
    .flatMap(folder => readdirSync(join(ROOT, folder), { recursive: true }).map(file => `${folder}/${file}`))
    .filter(rel => isApp(rel) && !exempt.has(rel))
    .map(rel => ({ rel, src: keptSource(readFileSync(join(ROOT, rel), 'utf-8')) }));

/** The files of these folders that show a grade, as { rel, src }. */
export const sources = folders => filesIn(folders, EXEMPT);
/** The same for the roundings, with their comments blanked, so a comment can name Math.round. */
export const codeSources = folders => filesIn(folders, ROUND_EXEMPT).map(({ rel, src }) => ({ rel, src: code(src) }));

const count = (src, needle) => src.split(needle).length - 1;
/** Each file with more of `needle` than its cap: 'file: 3 > 2'. */
export const overCaps = (files, needle, caps) =>
  files
    .map(f => [f.rel, count(f.src, needle), caps[f.rel] || 0])
    .filter(([, n, cap]) => n > cap)
    .map(([rel, n, cap]) => rel + ': ' + n + ' > ' + cap);

const WORD = "'(?:Emerging|Developing|Proficient|Extending)'";
/** A list of the proficiency words. */
export const WORD_LIST = new RegExp(WORD + '\\s*,\\s*' + WORD + '|\\b[1-4]\\s*:\\s*' + WORD);

// An argument that looks like a level or a % by its names.
const LEVELISH =
  /level|lvl|prof|avg|overall|score|mean|median|pct|percent|grade|current|\bsp\b|\bgp\b|\bv\b|value|\bnow\b|\bstart\b|\bthen\b|\bval\b|\bR\b|\*\s*100\b/i;
// Rounding what a calc.js reader gave (tenths of a printed figure) is fine.
const READ_FIRST = /^(printedLevel|roundLevel|oneDecimal|wholePercent)\(/;

function code(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
}

function argAt(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

/* 'file kind argument' for each Math.round / floor / ceil of something
 that looks like a level or a %. */
export function roundings(files) {
  const out = [];
  files.forEach(({ rel, src }) => {
    const re = /Math\.(round|floor|ceil)\(/g;
    let m;
    while ((m = re.exec(src))) {
      const arg = argAt(src, m.index + m[0].length - 1)
        .replace(/\s+/g, ' ')
        .trim();
      if (!READ_FIRST.test(arg) && LEVELISH.test(arg)) out.push(rel + ' ' + m[1] + ' ' + arg);
    }
  });
  return out;
}

/** Each place a level is compared with a line (1.5, 2.45, …) by hand. */
export const comparisons = files =>
  files.flatMap(({ rel, src }) =>
    [...src.matchAll(/[<>]=?\s*[1-4]\.(5|45)\b/g)].map(
      m => rel + ': ' + src.slice(Math.max(0, m.index - 40), m.index + 8).trim(),
    ),
  );
/** Each one-decimal figure that is not calc.ts's oneDecimal(…).toFixed(1). */
export function figuresByHand(files) {
  const hits = [];
  files.forEach(({ rel, src }) => {
    let at = src.indexOf('.toFixed(1)');
    while (at >= 0) {
      const line = src.slice(src.lastIndexOf('\n', at) + 1, at);
      if (!/oneDecimal\([^;]*\)$/.test(line)) hits.push(rel + ': ' + line.trim());
      at = src.indexOf('.toFixed(1)', at + 1);
    }
  });
  return hits;
}
