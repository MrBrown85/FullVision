import { page } from './lib.mjs';
export default {
  what: 'a listener the main file sets and fires at load reaches a moved function through this (window)',
  base: {
    'main.js':
      'window.out = "unset";\nwindow.addEventListener("fv-ready", function () { window.out = this.helper(); });\nwindow.dispatchEvent(new Event("fv-ready"));\nfunction helper() { return "ok"; }\n',
    'page.html': page(['main.js']),
  },
  head: {
    'main.js':
      'window.out = "unset";\nwindow.addEventListener("fv-ready", function () { window.out = this.helper(); });\nwindow.dispatchEvent(new Event("fv-ready"));\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['main.js', 'piece.js']),
  },
};
