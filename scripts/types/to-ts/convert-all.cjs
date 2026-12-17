// Trial: rename every app file that may become .ts, point imports at the new names, then move JSDoc types into
// TypeScript syntax with TypeScript 5.9's own fixes plus a cast pass. Run in a scratch copy only.
// usage: node convert-all.cjs <root>
const fs = require('fs');
const path = require('path');
const ts = require(process.env.FV_TS5);
const root = path.resolve(process.argv[2]);
const DIRS = ['shared', 'teacher', 'teacher-mobile', 's'];
const STAY = [
  /^shared\/audio-squeeze-(worker|opus|pcm|read|resample|stream|webm)\.js$/,
  /^shared\/scan-label-(worker|look)\.js$/,
  /^shared\/transcribe-worker\.js$/,
  /^shared\/(sentry-init|motion-safety|device|entry-guard|link-nav)\.js$/,
  /^shared\/bank-[^/]*\.js$/,
  /^shared\/comment-bank\.js$/,
  /^shared\/seed-data\.js$/,
  /(^|\/)entry(-early)?\.js$/,
  /\.min\.js$/,
];
const walk = d =>
  fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => {
    const rel = d + '/' + e.name;
    return e.isDirectory() ? walk(rel) : rel.endsWith('.js') ? [rel] : [];
  });
const all = DIRS.flatMap(walk);
const move = all.filter(f => !STAY.some(re => re.test(f)));
const moving = new Set(move);
console.log('app files', all.length, 'to rename', move.length, 'stay', all.length - move.length);

// 1. rename and rewrite specifiers (static, dynamic, side-effect imports, export-from) in every app file
for (const f of move) fs.renameSync(path.join(root, f), path.join(root, f.replace(/\.js$/, '.ts')));
const now = f => (moving.has(f) ? f.replace(/\.js$/, '.ts') : f);
const SPEC = /((?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"])(\.{1,2}\/[^'"]+\.js)(['"])/g;
let specs = 0;
for (const f of all) {
  const file = path.join(root, now(f));
  const text = fs.readFileSync(file, 'utf8');
  const out = text.replace(SPEC, (m, a, spec, b) => {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
    if (!moving.has(target)) return m;
    specs++;
    return a + spec.replace(/\.js$/, '.ts') + b;
  });
  if (out !== text) fs.writeFileSync(file, out);
}
console.log('import specifiers rewritten', specs);

// 2. tsconfig: .ts may be imported by name (noEmit is on)
const cfgFile = path.join(root, 'tsconfig.json');
const cfgJson = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
cfgJson.compilerOptions.allowImportingTsExtensions = true;
cfgJson.include = [...new Set([...cfgJson.include, ...DIRS.map(d => d + '/**/*.ts')])];
fs.writeFileSync(cfgFile, JSON.stringify(cfgJson, null, 2));

// 2a. a typedef with a description after its name (`@typedef {T} Name - what it is`): TypeScript's fix skips it,
//     so the description moves to a comment line of its own above
let described = 0;
for (const f of move) {
  const file = path.join(root, f.replace(/\.js$/, '.ts'));
  const text = fs.readFileSync(file, 'utf8');
  const out = text.replace(/^([ \t]*)\/\*\*\s*(@typedef\s+\{.*\}\s+[A-Za-z_$][\w$]*)\s+-?\s*([^@\n]*?)\s*\*\/[ \t]*$/gm, (m, ind, def, desc) => {
    if (!desc) return m;
    described++;
    return ind + '// ' + desc + '\n' + ind + '/** ' + def + ' */';
  });
  if (out !== text) fs.writeFileSync(file, out);
}
console.log('typedef descriptions moved', described);

// 2b. a one-line /** @param … @returns … */ holding several tags goes onto one line per tag, which the fixes read right
let split = 0;
for (const f of move) {
  const file = path.join(root, f.replace(/\.js$/, '.ts'));
  const text = fs.readFileSync(file, 'utf8');
  const out = text.replace(/^([ \t]*)\/\*\*((?:(?!\*\/)[^\n])*?@\w+(?:(?!\*\/)[^\n])*?\s@\w+(?:(?!\*\/)[^\n])*)\*\/$/gm, (m, ind, body) => {
    const parts = body.trim().split(/\s(?=@(?:param|returns?|type|template|this)\b)/);
    if (parts.length < 2) return m;
    split++;
    return ind + '/**\n' + parts.map(p => ind + ' * ' + p.trim()).join('\n') + '\n' + ind + ' */';
  });
  if (out !== text) fs.writeFileSync(file, out);
}
console.log('one-line labels split', split);

// 2c. an arrow's lone bare parameter gets brackets (c => … becomes (c) => …): TypeScript's fix misplaces types on one
let bracketed = 0;
for (const f of move) {
  const file = path.join(root, f.replace(/\.js$/, '.ts'));
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const at = [];
  const visit = n => {
    if (ts.isArrowFunction(n) && n.parameters.length === 1) {
      const p = n.parameters[0];
      const start = p.getStart(sf);
      if (!text.slice(n.getStart(sf), start).includes('(')) at.push([start, p.end]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!at.length) continue;
  at.sort((a, b) => b[0] - a[0]);
  let out = text;
  for (const [a, b] of at) out = out.slice(0, a) + '(' + out.slice(a, b) + ')' + out.slice(b);
  fs.writeFileSync(file, out);
  bracketed += at.length;
}
console.log('arrow parameters bracketed', bracketed);

// 3. one language service over the project
const cfg = ts.parseJsonConfigFileContent(cfgJson, ts.sys, root);
const files = new Map();
const host = {
  getScriptFileNames: () => cfg.fileNames,
  getScriptVersion: f => String((files.get(f) || { v: 0 }).v),
  getScriptSnapshot: f => {
    const t = files.has(f) ? files.get(f).text : ts.sys.fileExists(f) ? ts.sys.readFile(f) : undefined;
    return t === undefined ? undefined : ts.ScriptSnapshot.fromString(t);
  },
  getCurrentDirectory: () => root,
  getCompilationSettings: () => cfg.options,
  getDefaultLibFileName: o => ts.getDefaultLibFilePath(o),
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
};
const ls = ts.createLanguageService(host, ts.createDocumentRegistry());
const get = f => (files.has(f) ? files.get(f).text : fs.readFileSync(f, 'utf8'));
const set = (f, text) => files.set(f, { text, v: ((files.get(f) || { v: 0 }).v || 0) + 1 });
const apply = (f, changes) => {
  let text = get(f);
  const edits = changes.filter(c => c.fileName === f).flatMap(c => c.textChanges);
  edits.sort((a, b) => b.span.start - a.span.start);
  for (const e of edits) text = text.slice(0, e.span.start) + e.newText + text.slice(e.span.start + e.span.length);
  set(f, text);
};

// Casts: /** @type {T} */ (expr) -> (expr as T). Innermost first, repeated until none are left.
function castPass(f) {
  let total = 0;
  for (let round = 0; round < 6; round++) {
    const text = get(f);
    const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const edits = [];
    const visit = n => {
      let inner = false;
      ts.forEachChild(n, c => {
        const before = edits.length;
        visit(c);
        if (edits.length > before) inner = true;
      });
      if (inner) return;
      if (ts.isParenthesizedExpression(n)) {
        const tag = ts.getJSDocTags(n).find(t => ts.isJSDocTypeTag(t));
        if (tag && tag.parent && tag.parent.parent === n) {
          let typeText = text.slice(tag.typeExpression.type.pos, tag.typeExpression.type.end).trim();
          // JSDoc's own forms, in TypeScript: * and ? mean any, ?T may be null, !T may not
          if (typeText === '*' || typeText === '?') typeText = 'any';
          else if (/^\?[^?]/.test(typeText)) typeText = typeText.slice(1) + ' | null';
          else if (/^![^=]/.test(typeText)) typeText = typeText.slice(1);
          typeText = typeText.replace(/\bObject\.?<(?=[^<>]*,)/g, 'Record<').replace(/\bArray\.</g, 'Array<');
          const docStart = tag.parent.pos;
          let innerText = text.slice(n.expression.getStart(sf), n.expression.end);
          // `as` binds tighter than most operators: keep the cast on the whole expression.
          const e = n.expression;
          const simple = ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) ||
            ts.isCallExpression(e) || ts.isNewExpression(e) || ts.isParenthesizedExpression(e) || ts.isLiteralExpression(e) ||
            ts.isArrayLiteralExpression(e) || ts.isObjectLiteralExpression(e) || ts.isTemplateExpression(e) ||
            ts.isNoSubstitutionTemplateLiteral(e) || ts.isNonNullExpression(e) || e.kind === ts.SyntaxKind.ThisKeyword ||
            e.kind === ts.SyntaxKind.NullKeyword || e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword;
          if (!simple) innerText = '(' + innerText + ')';
          edits.push({ start: docStart, end: n.end, newText: '(' + innerText + ' as ' + typeText + ')' });
        }
      }
    };
    visit(sf);
    if (!edits.length) break;
    edits.sort((a, b) => b.start - a.start);
    let out = text;
    for (const e of edits) out = out.slice(0, e.start) + e.newText + out.slice(e.end);
    set(f, out);
    total += edits.length;
  }
  return total;
}

let ann = 0,
  defs = 0,
  casts = 0,
  i = 0;
const t0 = Date.now();
for (const rel of move) {
  const f = path.join(root, rel.replace(/\.js$/, '.ts'));
  try {
    if (ls.getSuggestionDiagnostics(f).some(d => d.code === 80009)) {
      apply(f, ls.getCombinedCodeFix({ type: 'file', fileName: f }, 'convertTypedefToType', {}, {}).changes);
      defs++;
    }
    if (ls.getSuggestionDiagnostics(f).some(d => d.code === 80004)) {
      apply(f, ls.getCombinedCodeFix({ type: 'file', fileName: f }, 'annotateWithTypeFromJSDoc', {}, {}).changes);
      ann++;
    }
    casts += castPass(f);
  } catch (e) {
    console.log('FAILED', rel, e.message.slice(0, 120));
  }
  if (++i % 50 === 0) console.log(i, 'files', Math.round((Date.now() - t0) / 1000) + 's');
}
for (const [f, { text }] of files) fs.writeFileSync(f, text);
console.log('files with typedefs converted', defs, 'with labels moved', ann, 'casts', casts);
