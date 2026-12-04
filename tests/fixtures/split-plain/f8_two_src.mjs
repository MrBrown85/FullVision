import { page } from './lib.mjs';
export default {
  what: 'a tag with two src attributes: the browser takes the first, the tool the last',
  base: {
    'main.js': 'function helper() { return "ok"; }\nfunction show() { window.out = helper(); }\n',
    'tail.js': 'show();\n',
    'page.html': page(['main.js', 'tail.js']),
  },
  head: {
    'main.js': 'function show() { window.out = helper(); }\n',
    'piece.js': 'function helper() { return "ok"; }\n',
    'page.html': page(['<script src="gone.js" src="piece.js"></script>', 'main.js', 'tail.js']),
  },
};
