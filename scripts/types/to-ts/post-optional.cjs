// After conversion: a call that passes fewer arguments than a function lists ("Expected 3 arguments, but got 2")
// worked in JavaScript, where a parameter may be left out. Mark the parameters such calls leave out as optional.
// usage: node post-optional.cjs <root>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const cfg = ts.parseJsonConfigFileContent(
  ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config,
  ts.sys,
  root,
);
const program = ts.createProgram({ rootNames: cfg.fileNames, options: cfg.options });
const checker = program.getTypeChecker();
const diags = ts.getPreEmitDiagnostics(program).filter(d => d.code === 2554 && d.file);
const edits = new Map(); // file -> Map(pos -> text)
let marked = 0,
  skipped = 0;
const findCall = (sf, pos) => {
  let found;
  const visit = n => {
    if (pos >= n.getStart(sf) && pos < n.end) {
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) found = n;
      ts.forEachChild(n, visit);
    }
  };
  visit(sf);
  return found;
};
for (const d of diags) {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, ' ');
  const m = /Expected (\d+)(?:-\d+)? arguments?, but got (\d+)/.exec(msg);
  if (!m || +m[2] >= +m[1]) {
    skipped++;
    continue;
  }
  const got = +m[2];
  const call = findCall(d.file, d.start);
  const sig = call && checker.getResolvedSignature(call);
  const decl = sig && sig.declaration;
  if (!decl || !decl.parameters || decl.getSourceFile().isDeclarationFile) {
    skipped++;
    continue;
  }
  const sf = decl.getSourceFile();
  if (!sf.fileName.startsWith(root) || sf.fileName.includes('/types/')) {
    skipped++;
    continue;
  }
  for (const p of decl.parameters.slice(got)) {
    if (p.questionToken || p.initializer || p.dotDotDotToken) continue;
    const at = p.name.end;
    const byFile = edits.get(sf.fileName) || new Map();
    if (!byFile.has(at)) {
      byFile.set(at, '?');
      marked++;
    }
    edits.set(sf.fileName, byFile);
  }
}
for (const [file, byPos] of edits) {
  let text = fs.readFileSync(file, 'utf8');
  for (const at of [...byPos.keys()].sort((a, b) => b - a)) text = text.slice(0, at) + '?' + text.slice(at);
  fs.writeFileSync(file, text);
}
console.log('calls with too few arguments', diags.length, 'parameters made optional', marked, 'skipped', skipped);
