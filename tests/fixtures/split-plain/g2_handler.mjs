import { page } from './lib.mjs';
const earlyA = 'var onmessage = function () { window.out = typeof helper + "/" + typeof mainFn; };\n';
const earlyX = 'setTimeout(function () { postMessage(1, "*"); }, 250);\n';
export default {
  what: 'an earlier script sets onmessage with a plain var; the message can arrive between the two files (main.js late)',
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
