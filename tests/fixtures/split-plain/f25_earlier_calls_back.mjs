import { page } from './lib.mjs';
export default {
  what: 'CONTROL: load-time code calls an earlier script that calls a moved function (should refuse)',
  base: {
    'lib.js': 'function runHook() { return helper(); }\n',
    'main.js': 'window.out = "unset";\nwindow.out = runHook();\nfunction helper() { return "ok"; }\n',
    'page.html': page(['lib.js', 'main.js']),
  },
  head: {
    'main.js': 'window.out = "unset";\nwindow.out = runHook();\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['lib.js', 'main.js', 'piece.js']),
  },
};
