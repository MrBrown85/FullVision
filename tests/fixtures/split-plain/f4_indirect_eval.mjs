import { page } from './lib.mjs';
export default {
  what: 'load-time code reaches a moved function through an indirect eval and the Function constructor',
  base: {
    'main.js':
      'window.out = "unset";\nwindow.out = (0, eval)("hel" + "per()") + (function () {}).constructor("return hel" + "per()")();\nfunction helper() { return "ok"; }\n',
    'page.html': page(['main.js']),
  },
  head: {
    'main.js':
      'window.out = "unset";\nwindow.out = (0, eval)("hel" + "per()") + (function () {}).constructor("return hel" + "per()")();\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['main.js', 'piece.js']),
  },
};
