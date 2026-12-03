import { page } from './lib.mjs';
export default {
  what: 'another script on the page changes in the same commit',
  base: {
    'lib.js': 'var RATE = 1;\n',
    'main.js': 'function helper() { return RATE * 10; }\nfunction show() { window.out = helper(); }\n',
    'tail.js': 'show();\n',
    'page.html': page(['lib.js', 'main.js', 'tail.js']),
  },
  head: {
    'lib.js': 'var RATE = 2;\n',
    'main.js': 'function show() { window.out = helper(); }\n',
    'piece.js': 'function helper() { return RATE * 10; }\n',
    'page.html': page(['lib.js', 'piece.js', 'main.js', 'tail.js']),
  },
};
