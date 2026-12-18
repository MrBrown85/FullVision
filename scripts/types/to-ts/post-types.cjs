// After conversion: a JSDoc @typedef is visible across its whole file and exported from it, wherever it is written.
// A TypeScript type is scoped to where it is written. Move every type alias and interface written inside a function
// (the IIFE modules) to the top of the file, after the imports, and export every top-level one, as JavaScript had it.
// Also turn the old JSDoc forms the fixes left behind into TypeScript: Object<K, V> -> Record<K, V>, Array.<T> ->
// Array<T>, a bare `function` type -> Function.
// usage: node post-types.cjs <root> <file list>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const list = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n');
let moved = 0,
  exported = 0,
  forms = 0;
for (const rel of list) {
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const nested = [];
  const top = [];
  const visit = (n, depth) => {
    if (ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) {
      if (n.parent === sf) top.push(n);
      else nested.push(n);
      return;
    }
    ts.forEachChild(n, c => visit(c, depth + 1));
  };
  visit(sf, 0);
  const edits = [];
  for (const n of top) {
    if (!(n.modifiers || []).some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
      edits.push({ start: n.getStart(sf), end: n.getStart(sf), text: 'export ' });
      exported++;
    }
  }
  const hoisted = [];
  for (const n of nested) {
    // the declaration with its own JSDoc and the line it sits on
    const fullStart = n.getFullStart();
    const lineStart = text.lastIndexOf('\n', n.getStart(sf) - 1) + 1;
    const from = Math.max(lineStart, fullStart);
    let to = n.end;
    if (text[to] === '\n') to++;
    const body = text.slice(n.getStart(sf), n.end);
    const docs = ts.getJSDocCommentsAndTags ? '' : '';
    hoisted.push(body.startsWith('export ') ? body : 'export ' + body);
    edits.push({ start: from, end: to, text: '' });
    moved++;
  }
  if (hoisted.length) {
    // after the last top-level import, or at the start after leading comments
    const imports = sf.statements.filter(s => ts.isImportDeclaration(s));
    const at = imports.length ? imports[imports.length - 1].end : sf.statements.length ? sf.statements[0].getStart(sf) : 0;
    const block = (imports.length ? '\n\n' : '') + hoisted.join('\n') + (imports.length ? '' : '\n\n');
    edits.push({ start: at, end: at, text: block });
  }
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const e of edits) text = text.slice(0, e.start) + e.text + text.slice(e.end);
  const before = text;
  text = text
    .replace(/\bObject\.?<(?=[^<>]*,)/g, 'Record<')
    .replace(/\bArray\.</g, 'Array<')
    .replace(/:\s*function\b(?!\s*\()/g, ': Function')
    .replace(/\bas function\b(?!\s*\()/g, 'as Function');
  if (text !== before) forms++;
  fs.writeFileSync(file, text);
}
console.log('types moved to the top', moved, 'exported', exported, 'files with old forms fixed', forms);
