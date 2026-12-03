import { page } from './lib.mjs';
export default {
  what: "load-time code reaches a moved function through a sloppy function's this",
  base: {
    'main.js':
      'function boot() { return this.helper(); }\nwindow.out = "unset";\nwindow.out = boot();\nfunction helper() { return "ok"; }\n',
    'page.html': page(['main.js']),
  },
  head: {
    'main.js': 'function boot() { return this.helper(); }\nwindow.out = "unset";\nwindow.out = boot();\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['main.js', 'piece.js']),
  },
};
