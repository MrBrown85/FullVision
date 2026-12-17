// After conversion: TypeScript's fix copies a JSDoc type into the code and leaves the JSDoc as it was, so each type
// is written twice. Take the type out of each tag whose code now carries it, and keep what the tag says in words:
//   @param {T} name words  ->  @param name words      (gone when there are no words)
//   @returns {T} words     ->  @returns words          (gone when there are no words)
//   @type {T}              ->  gone, on a declaration that now has its type
//   @template {C} T        ->  gone, on a function or type that now declares T
// A comment left with nothing in it goes, with its line.
// usage: node post-jsdoc.cjs <root> <file list>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const list = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n');
let tags = 0,
  comments = 0;
const hasType = n => !!(n && n.type);
for (const rel of list) {
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const edits = []; // { start, end, text }
  const docsDone = new Set();
  const visit = n => {
    const docs = (n.jsDoc || []).filter(d => !docsDone.has(d));
    for (const doc of docs) {
      docsDone.add(doc);
      const fn = ts.isFunctionLike(n)
        ? n
        : ts.isVariableStatement(n) && n.declarationList.declarations.length === 1
          ? (n.declarationList.declarations[0].initializer &&
              ts.isFunctionLike(n.declarationList.declarations[0].initializer) &&
              n.declarationList.declarations[0].initializer) ||
            null
          : ts.isPropertyAssignment(n) && n.initializer && ts.isFunctionLike(n.initializer)
            ? n.initializer
            : ts.isExpressionStatement(n) &&
                ts.isBinaryExpression(n.expression) &&
                n.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                ts.isFunctionLike(n.expression.right)
              ? n.expression.right // X.prototype.y = function (…) {…}
              : null;
      const decl = ts.isVariableStatement(n)
        ? n.declarationList.declarations[0]
        : ts.isVariableDeclaration(n) || ts.isPropertyDeclaration(n) || ts.isParameter(n)
          ? n
          : null;
      const removed = [];
      for (const tag of doc.tags || []) {
        const name = tag.tagName.text;
        let drop = false,
          stripType = false;
        if (name === 'param' && tag.typeExpression && fn) {
          const pname = tag.name && tag.name.getText(sf).replace(/^\[|\]$|=.*$/g, '');
          const p = fn.parameters.find(q => q.name.getText(sf) === pname);
          if (p && hasType(p)) stripType = true;
        } else if ((name === 'returns' || name === 'return') && tag.typeExpression && fn && hasType(fn))
          stripType = true;
        else if (name === 'type' && decl && hasType(decl)) drop = true;
        else if (name === 'type' && fn && fn.parameters.every(hasType)) drop = true;
        else if (name === 'template' && ((fn && fn.typeParameters) || n.typeParameters)) drop = true;
        if (!drop && !stripType) continue;
        const words = (
          typeof tag.comment === 'string' ? tag.comment : (tag.comment || []).map(c => c.text).join('')
        ).trim();
        if (drop || !words) {
          // the tag up to the next tag or the end of the comment
          edits.push({ start: tag.getStart(sf) - 1, end: tag.end, text: '' });
          removed.push(tag);
        } else {
          edits.push({ start: tag.typeExpression.getStart(sf), end: tag.typeExpression.end + 1, text: '' });
        }
        tags++;
      }
      // a comment that keeps no tag and no words goes with its line
      const all = doc.tags || [];
      const words = typeof doc.comment === 'string' ? doc.comment.trim() : (doc.comment || []).length;
      if (all.length && removed.length === all.length && !words) {
        for (const t of removed) edits.pop();
        const lineStart = text.lastIndexOf('\n', doc.getStart(sf) - 1) + 1;
        const onlyIndent = /^[ \t]*$/.test(text.slice(lineStart, doc.getStart(sf)));
        let end = doc.end;
        while (text[end] === ' ' || text[end] === '\t') end++;
        if (onlyIndent && text[end] === '\n') edits.push({ start: lineStart, end: end + 1, text: '' });
        else edits.push({ start: doc.getStart(sf), end, text: '' });
        comments++;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  edits.sort((a, b) => b.start - a.start);
  let last = Infinity;
  for (const e of edits) {
    if (e.start >= last) continue; // inside an edit already made
    if (e.end > last) e.end = last; // touching the next tag: stop where it starts
    text = text.slice(0, e.start) + e.text + text.slice(e.end);
    last = e.start;
  }
  fs.writeFileSync(file, text);
}
console.log('JSDoc types taken out', tags, 'empty comments removed', comments);
