import { page } from './lib.mjs';
export default {
  what: 'a "plain value" given to var name runs its toString in the window\'s setter',
  read: '(() => JSON.stringify([window.name, window.out]))()',
  base: {
    'main.js':
      'var name = { toString: function () { return helper(); } };\nfunction helper() { return "from helper"; }\nwindow.out = "main ran";\n',
    'page.html': page(['main.js']),
  },
  head: {
    'main.js': 'function helper() { return "from helper"; }\nwindow.out = "main ran";\n',
    'piece.js': 'var name = { toString: function () { return helper(); } };\n',
    'page.html': page(['piece.js', 'main.js']),
  },
};
