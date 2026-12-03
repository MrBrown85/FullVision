import { page } from './lib.mjs';
export default {
  what: 'load-time code reaches a moved function through window.self / document.defaultView',
  base: {
    'main.js':
      'window.out = "unset";\nwindow.out = window.self.helper() + document.defaultView.helper();\nfunction helper() { return "ok"; }\n',
    'page.html': page(['main.js']),
  },
  head: {
    'main.js': 'window.out = "unset";\nwindow.out = window.self.helper() + document.defaultView.helper();\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['main.js', 'piece.js']),
  },
};
