// After conversion: a class whose methods set this.x without declaring x worked in JavaScript, where the checker
// works out each field from its assignments. TypeScript wants the field declared. Read each field's type from the
// original JavaScript program and declare it at the top of the class, with the type JavaScript gave it.
// usage: node post-fields.cjs <converted root> <original root>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const orig = path.resolve(process.argv[3]);
const load = dir => {
  const cfg = ts.parseJsonConfigFileContent(
    ts.readConfigFile(path.join(dir, 'tsconfig.json'), ts.sys.readFile).config,
    ts.sys,
    dir,
  );
  return ts.createProgram({ rootNames: cfg.fileNames, options: cfg.options });
};
const now = load(root);
const files = new Set(
  ts
    .getPreEmitDiagnostics(now)
    .filter(d => d.code === 2339 && d.file && /this\./.test(d.file.text.slice(d.start - 5, d.start)))
    .map(d => path.relative(root, d.file.fileName)),
);
console.log('files with undeclared fields', files.size);
const before = load(orig);
const checker = before.getTypeChecker();
const fmt = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType | ts.TypeFormatFlags.InTypeAlias;
let declared = 0;
for (const rel of files) {
  const jsFile = path.join(orig, rel.replace(/\.ts$/, '.js'));
  const jsSf = before.getSourceFile(jsFile);
  if (!jsSf) continue;
  // classes in the original, in order, with their fields as JavaScript typed them
  const want = [];
  const visit = n => {
    if (ts.isClassDeclaration(n) || ts.isClassExpression(n)) {
      const sym = n.name ? checker.getSymbolAtLocation(n.name) : checker.getTypeAtLocation(n).getSymbol();
      const type = sym && checker.getDeclaredTypeOfSymbol(sym);
      const fields = [];
      const declaredHere = new Set(
        n.members.filter(m => m.name && (ts.isPropertyDeclaration(m) || ts.isMethodDeclaration(m) || ts.isGetAccessor(m) || ts.isSetAccessor(m))).map(m => m.name.getText(jsSf)),
      );
      const inCtor = new Set();
      const ctor = n.members.find(ts.isConstructorDeclaration);
      const scan = (node, set) => {
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && node.left.expression.kind === ts.SyntaxKind.ThisKeyword) set.add(node.left.name.text);
        ts.forEachChild(node, c => scan(c, set));
      };
      if (ctor && ctor.body) scan(ctor.body, inCtor);
      const all = new Set();
      scan(n, all);
      if (type)
        for (const name of all) {
          if (declaredHere.has(name)) continue;
          const p = type.getProperty(name);
          if (!p) continue;
          let t = checker.typeToString(checker.getTypeOfSymbolAtLocation(p, n), n, fmt);
          const optional = !inCtor.has(name) && !/\bundefined\b/.test(t);
          fields.push(`declare ${name}${optional ? '?' : ''}: ${t};`);
        }
      want.push(fields);
    }
    ts.forEachChild(n, visit);
  };
  visit(jsSf);
  // the same classes in the converted file, same order: insert after each class's opening brace
  const tsFile = path.join(root, rel);
  let text = fs.readFileSync(tsFile, 'utf8');
  const sf = ts.createSourceFile(tsFile, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const classes = [];
  const find = n => {
    if (ts.isClassDeclaration(n) || ts.isClassExpression(n)) classes.push(n);
    ts.forEachChild(n, find);
  };
  find(sf);
  if (classes.length !== want.length) {
    console.log('SKIP', rel, 'class count differs');
    continue;
  }
  const inserts = [];
  classes.forEach((c, i) => {
    if (!want[i].length) return;
    const brace = text.indexOf('{', c.name ? c.name.end : c.getStart(sf) + 5);
    const indent = (/\n([ \t]*)[^\n]*$/.exec(text.slice(0, c.getStart(sf))) || ['', ''])[1] + '  ';
    inserts.push([brace + 1, want[i].map(f => '\n' + indent + f).join('')]);
    declared += want[i].length;
  });
  for (const [at, s] of inserts.sort((a, b) => b[0] - a[0])) text = text.slice(0, at) + s + text.slice(at);
  fs.writeFileSync(tsFile, text);
}
console.log('fields declared', declared);
