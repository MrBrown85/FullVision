// After conversion: any @typedef the project-wide run left (it skips some), converted file by file. The fix reads
// only the file's own text, so a one-file language service is enough.
// usage: node post-typedefs.cjs <root> <file list>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const list = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n');
let files = 0;
for (const rel of list) {
  const f = path.join(root, rel);
  let text = fs.readFileSync(f, 'utf8');
  if (!/@typedef|@callback/.test(text)) continue;
  for (const [code, fixId] of [
    [80009, 'convertTypedefToType'],
    [80004, 'annotateWithTypeFromJSDoc'],
  ]) {
    const host = {
      getScriptFileNames: () => [f],
      getScriptVersion: () => '1',
      getScriptSnapshot: n => (n === f ? ts.ScriptSnapshot.fromString(text) : ts.sys.fileExists(n) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(n)) : undefined),
      getCurrentDirectory: () => root,
      getCompilationSettings: () => ({ allowJs: true, strict: true, noEmit: true, noResolve: true }),
      getDefaultLibFileName: o => ts.getDefaultLibFilePath(o),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
    };
    const ls = ts.createLanguageService(host);
    if (!ls.getSuggestionDiagnostics(f).some(d => d.code === code)) continue;
    const edits = ls.getCombinedCodeFix({ type: 'file', fileName: f }, fixId, {}, {}).changes.flatMap(c => c.textChanges);
    edits.sort((a, b) => b.span.start - a.span.start);
    for (const e of edits) text = text.slice(0, e.span.start) + e.newText + text.slice(e.span.start + e.span.length);
  }
  fs.writeFileSync(f, text);
  files++;
}
console.log('files swept for leftover typedefs', files);
