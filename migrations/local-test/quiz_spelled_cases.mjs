// Builds test strings and calc.js's quizSpelled for each rules combination.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { appSource } from '../../tests/helpers/app-source.js';
const root = process.argv[2];
const ctx = {};
ctx.window = ctx; // the modules' bridge lines write to window
vm.createContext(ctx);
vm.runInContext(appSource(root + '/shared/quiz-try-rules.js'), ctx);
const calc = readFileSync(root + '/shared/calc.js', 'utf8');
const m = calc.match(/function quizSpelled[\s\S]*?\n}\n/);
vm.runInContext(m[0] + ';globalThis.quizSpelled = quizSpelled;', ctx);
const pieces = [
  'a',
  'A',
  'É',
  'é',
  'é',
  'İ',
  'I',
  'ß',
  'ẞ',
  'Σ',
  'σ',
  'ς',
  ' ',
  '  ',
  '\t',
  '\n',
  ' ',
  ' ',
  ' ',
  '　',
  '﻿',
  '᠎',
  '​',
  'ǅ',
  'Ǆ',
  'ﬃ',
  'Å',
  'Å',
  'ı',
  'K',
  'Ω',
  'Ⅻ',
  'Ⓐ',
  '𐐀',
  'ᾈ',
  'ῼ',
  'Ⴀ',
  'ꭰ',
  'Ꭰ',
  'x',
  '1',
  '.',
  'ñ',
  'Ñ',
  'ç',
  'Ç',
  'ö',
  'ŉ',
  'İstanbul',
  'BIBLIOTHÈQUE',
  'la  bibliothèque ',
  'ͅ',
  'Ǳ',
  'ǰ',
  'ẞ',
  'Ⱥ',
  'ⱥ',
  'Ɐ',
  ' ',
  '\u0085',
  '̀',
  'ͯ',
  'Ͱ',
  'Ä',
  'ä',
  ' ',
  ' ',
  '\u000b',
  '\u000c',
  '\r',
  'ǈ',
  'Ḁ',
  'ﬀ',
  'Ⅰ',
  'Ｚ',
];
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const out = [];
for (let i = 0; i < 4000; i++) {
  let s = '';
  const n = 1 + Math.floor(rnd() * 6);
  for (let j = 0; j < n; j++) s += pieces[Math.floor(rnd() * pieces.length)];
  for (let r = 0; r < 8; r++) {
    const rules = { ignore_caps: !!(r & 1), ignore_spaces: !!(r & 2), ignore_accents: !!(r & 4) };
    out.push([s, rules, ctx.quizSpelled(s, rules)]);
  }
}
process.stdout.write(JSON.stringify(out));
