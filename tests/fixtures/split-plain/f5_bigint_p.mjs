import { page } from './lib.mjs';
export default {
  what: 'a "plain value" that throws (BigInt mixed with a number) no longer stops the other file',
  base: { 'main.js': 'var big = 1n + 1;\nwindow.out = "main ran";\n', 'page.html': page(['main.js']) },
  head: {
    'main.js': 'window.out = "main ran";\n',
    'piece.js': 'var big = 1n + 1;\n',
    'page.html': page(['piece.js', 'main.js']),
  },
};
