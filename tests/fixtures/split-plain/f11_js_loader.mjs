import { page } from './lib.mjs';
export default {
  what: 'a second page loads the main file from JavaScript, not from a tag',
  page: 'other.html',
  read: '(async () => { await new Promise(r => setTimeout(r, 300)); return JSON.stringify(window.out); })()',
  base: {
    'main.js': 'function helper() { return "ok"; }\nfunction show() { window.out = helper(); }\n',
    'tail.js': 'show();\n',
    'page.html': page(['main.js', 'tail.js']),
    'loader.js':
      'var s = document.createElement("script");\ns.src = "main.js";\ns.onload = function () { try { show(); } catch (e) { window.out = String(e); } };\ndocument.head.appendChild(s);\n',
    'other.html': page(['loader.js']),
  },
  head: {
    'main.js': 'function show() { window.out = helper(); }\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['piece.js', 'main.js', 'tail.js']),
  },
};
