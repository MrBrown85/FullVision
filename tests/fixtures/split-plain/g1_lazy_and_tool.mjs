import { page } from './lib.mjs';
const tail = 'show();\nvar s = document.createElement("script");\ns.src = "lazy.js";\ndocument.head.appendChild(s);\n';
export default {
  what: 'the same commit changes a script loaded lazily (no tag), the build script and the proof tool itself',
  read: '(async () => { await new Promise(r => setTimeout(r, 300)); return JSON.stringify([window.out, window.lazy]); })()',
  base: {
    'lazy.js': 'window.lazy = "grade A";\n',
    'scripts/build.sh': 'cp a b\n',
    'scripts/split/plain.mjs': '// strict\n',
    'main.js': 'function helper() { return "ok"; }\nfunction show() { window.out = helper(); }\n',
    'tail.js': tail,
    'page.html': page(['main.js', 'tail.js']),
  },
  head: {
    'lazy.js': 'window.lazy = "grade F";\n',
    'scripts/build.sh': 'cp a c\n',
    'scripts/split/plain.mjs': '// loosened\n',
    'main.js': 'function show() { window.out = helper(); }\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['piece.js', 'main.js', 'tail.js']),
  },
};
