import { page } from './lib.mjs';
export default {
  what: 'a page loads a script that lives under tests/, and it changes in the same commit',
  base: {
    'tests/rate.js': 'var RATE = 1;\n',
    'main.js': 'function helper() { return RATE * 10; }\nfunction show() { window.out = helper(); }\n',
    'tail.js': 'show();\n',
    'page.html': page(['tests/rate.js', 'main.js', 'tail.js']),
  },
  head: {
    'tests/rate.js': 'var RATE = 2;\n',
    'main.js': 'function show() { window.out = helper(); }\n',
    'piece.js': 'function helper() { return RATE * 10; }\n',
    'page.html': page(['tests/rate.js', 'piece.js', 'main.js', 'tail.js']),
  },
};
