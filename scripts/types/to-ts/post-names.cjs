// After conversion: a file name the app's code holds as text (the router's on-demand lists and their import() table,
// the student page's grade files) follows the file to .ts, whole ('/teacher/ui.js') or built ('/teacher/x-' + n +
// '.js'). A name whose .js is still there (a vendor file, a worker) stays. prove-ts.mjs fails on one left behind.
// usage: node post-names.cjs <root> <file list>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const list = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n');
const APP = /^\/(shared|teacher|teacher-mobile|s)\//;
const has = p => fs.existsSync(path.join(root, p));
let names = 0;
for (const rel of list) {
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const ends = [];
  const visit = n => {
    if (ts.isStringLiteral(n) && n.text.endsWith('.js')) {
      const at = APP.test(n.text) ? n.text : /^\.\.?\//.test(n.text) ? path.join(path.dirname(rel), n.text) : null;
      let first = n.parent;
      while (ts.isBinaryExpression(first)) first = first.left;
      const built = n.text === '.js' && ts.isStringLiteral(first) && APP.test(first.text);
      if (built || (at && !has(at) && has(at.replace(/\.js$/, '.ts')))) ends.push(n.end - 1);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  for (const end of ends.reverse()) text = text.slice(0, end - 2) + 'ts' + text.slice(end);
  if (ends.length) fs.writeFileSync(file, text);
  names += ends.length;
}
console.log('file names in code moved to .ts', names);
