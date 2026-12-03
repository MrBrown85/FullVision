import { page } from './lib.mjs';
const earlyA = 'function report() { window.out = typeof helper + "/" + typeof mainFn; }\n';
const earlyX = 'setTimeout(function () { report(); }, 250);\n';
export default {
  what: 'CONTROL: an earlier timer calls a function of an earlier declaration-only script that reads names in both files',
  base: {
    'early_x.js': earlyX,
    'early_a.js': earlyA,
    'main.js': 'function helper() {}\nfunction mainFn() {}\n',
    'page.html': page(['early_x.js', 'early_a.js', 'main.js']),
  },
  head: {
    'main.js': 'function mainFn() {}\n',
    'piece.js': 'function helper() {}\n',
    'page.html': page(['early_x.js', 'early_a.js', 'piece.js', 'main.js']),
  },
};
