// After conversion: a parameter TypeScript calls an implicit any (TS7006) had a type in JavaScript, from a label
// on the whole function (`@type {Step}`) or from where the function is passed. Write the type JavaScript gave it.
// The functions of each file are matched by order: the conversion changes no code, so the order is the same.
// usage: node post-params.cjs <converted root> <original root>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const orig = path.resolve(process.argv[3]);
const load = dir => {
  const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(dir, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, dir);
  return ts.createProgram({ rootNames: cfg.fileNames, options: cfg.options });
};
const FN = n =>
  ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isGetAccessorDeclaration(n) || ts.isSetAccessorDeclaration(n);
const functionsOf = sf => {
  const out = [];
  const visit = n => {
    if (FN(n)) out.push(n);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
const now = load(root);
const want = new Map(); // file -> Set of positions of untyped parameters
for (const d of ts.getPreEmitDiagnostics(now)) {
  if (d.code !== 7006 || !d.file) continue;
  const rel = path.relative(root, d.file.fileName);
  if (!want.has(rel)) want.set(rel, new Set());
  want.get(rel).add(d.start);
}
console.log('files with untyped parameters', want.size);
const before = load(orig);
const checker = before.getTypeChecker();
const FMT = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
let typed = 0,
  skipped = 0;
for (const [rel, starts] of want) {
  const jsSf = before.getSourceFile(path.join(orig, rel.replace(/\.ts$/, '.js')));
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const a = functionsOf(sf);
  const b = jsSf ? functionsOf(jsSf) : [];
  if (a.length !== b.length) {
    console.log('SKIP', rel, 'function count differs', a.length, b.length);
    skipped += starts.size;
    continue;
  }
  const edits = [];
  a.forEach((fn, i) => {
    fn.parameters.forEach((p, j) => {
      if (!starts.has(p.name.getStart(sf)) || p.type) return;
      const q = b[i].parameters[j];
      if (!q) return skipped++;
      let t = checker.typeToString(checker.getTypeAtLocation(q), q, FMT);
      if (/import\(/.test(t) || t === 'any') return skipped++;
      // `x?: T` where JavaScript let the caller leave it out
      edits.push([p.name.end + (p.questionToken ? 1 : 0), ': ' + t]);
      typed++;
    });
  });
  for (const [at, s] of edits.sort((x, y) => y[0] - x[0])) {
    // an arrow's lone parameter without brackets cannot take a type: the conversion bracketed them all
    text = text.slice(0, at) + s + text.slice(at);
  }
  fs.writeFileSync(file, text);
}
console.log('parameters typed', typed, 'left', skipped);
