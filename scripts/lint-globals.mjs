// scripts/lint-globals.mjs (proposed): the globals each page defines, read from
// its <script src> tags plus the files it lazy-loads. Used by eslint.config.mjs.
import fs from 'node:fs';
import path from 'node:path';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { sourceTypeOf } from './source-type.mjs';
import { readCode } from './source-code.mjs';
import { entryImports, isEntryTag } from './modules/entry-list.mjs';

let root;

// Files a page fetches later with document.createElement('script').
// Found with: rg -n "createElement\(['\"]script" shared teacher teacher-mobile s
const LAZY = {
  desktop: [
    'shared/bank-core-competencies.js', // teacher/page-assignments.ts:2298
    'shared/bank-proficiency.js', // teacher/rubric-print.ts:225, shared/competency-wording.ts:77
    'shared/bank-comment.js', // shared/competency-wording.ts:80
    'shared/bank-sets.js', // shared/comment-bank-engine.ts:1224
    'shared/comment-bank.js', // shared/comment-bank-engine.ts:8244
    'curriculum_data.js', // shared/data-curriculum-index.ts:23
    'shared/seed-data.js', // shared/data-demo.ts:12
    // Reports' own scripts, loaded the first time Reports opens (teacher/router.ts _onDemand).
    'shared/report-sheets.ts',
    'shared/report-issues.ts',
    'shared/report-qn-browse-cases.ts',
    'teacher/report-qn-voice-observations.ts',
    'teacher/report-qn-motion.ts',
    'teacher/report-wc-parts.ts',
    'teacher/report-wc-look.ts',
    'teacher/report-wc-boxes-more.ts',
    'teacher/report-wc-boxes.ts',
    'teacher/report-wc-habits.ts',
    'teacher/report-wc-draw.ts',
    'teacher/report-wc-comment.ts',
    'teacher/report-wc-class.ts',
    'teacher/report-wc-card.ts',
    'teacher/report-wc-host.ts',
    'teacher/report-wc-env.ts',
    'teacher/report-wc-act.ts',
    'teacher/report-wc.ts',
    'teacher/report-questionnaire.ts',
    'shared/grade-report.ts',
    'teacher/report-preview.ts',
    'teacher/report-feedback.ts',
    'teacher/report-feedback-cards.ts',
    'teacher/report-feedback-recording.ts',
    'shared/report-one.ts',
    'teacher/report-one-panel.ts',
    'teacher/report-one-page.ts',
    'teacher/report-one-comment.ts',
    'teacher/report-one-word-ops.ts',
    'teacher/report-one-words.ts',
    'teacher/report-one-copy.ts',
    'teacher/report-one-undo.ts',
    'teacher/report-one-zoom.ts',
    'teacher/report-one-head.ts',
    'teacher/report-one-opts.ts',
    'teacher/report-print-paper.ts',
    'teacher/report-print-box.ts',
    'teacher/report-toolbar.ts',
    'teacher/page-reports.ts',
    // Assignments' rubric scripts, loaded before Assignments first draws (teacher/router.ts _onDemand).
    'teacher/rubric-library.ts',
    'teacher/rubric-bank.ts',
    // Loaded the first time a button uses them (teacher/router.ts withScripts).
    'teacher/grades-print.ts',
    'teacher/grading-setup-copy.ts',
    'teacher/grading-setup-copy-dialog.ts',
    'vendor/qrcode.js',
  ],
  phone: ['shared/bank-proficiency.js', 'shared/bank-comment.js', 'curriculum_data.js', 'shared/seed-data.js'],
  student: [
    'shared/constants.ts', // s/app.ts:2072 (GRADE_FILES)
    'shared/calc.ts', // s/app.ts:2078
    'shared/photo-shrink.ts', // s/send.ts
    'shared/photo-readers.ts', // s/send.ts
    'shared/photo-queue.ts', // s/send.ts:813
    'shared/questionnaire-templates.ts', // s/student.ts:635
  ],
  login: [],
};
const PAGES = {
  desktop: 'teacher/app.html',
  phone: 'teacher-mobile/index.html',
  student: 's/index.html',
  login: 'login.html',
};
const VENDOR_GLOBALS = {
  'vendor/supabase.min.js': ['supabase'],
  'vendor/qrcode.js': ['qrcode', 'QRCode'],
};

function scriptsOf(htmlRel) {
  const html = fs.readFileSync(path.join(root, htmlRel), 'utf8');
  const dir = path.posix.dirname(htmlRel);
  const out = [];
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)) {
    let src = m[1].split('?')[0];
    if (/^https?:/.test(src)) continue;
    src = src.startsWith('/') ? src.slice(1) : path.posix.normalize(path.posix.join(dir, src));
    // A page's entry module (scripts/modules/entry.mjs) stands for the files it imports, in its order.
    if (isEntryTag(m[0])) out.push(...entryImports(fs.readFileSync(path.join(root, src), 'utf8'), src));
    else out.push(src);
  }
  return out;
}

const asts = new Map();
function parse(rel) {
  if (asts.has(rel)) return asts.get(rel);
  const file = path.join(root, rel);
  let ast = null;
  if (fs.existsSync(file)) {
    try {
      const src = readCode(file);
      ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: sourceTypeOf(src), allowHashBang: true });
    } catch (e) {
      // A vendored library may be a module (the transcript engine's glue uses import.meta): not ours to check.
      if (!rel.startsWith('vendor/')) console.error('parse failed', rel, e.message);
    }
  }
  asts.set(rel, ast);
  return ast;
}

// The scripts a page adds while it runs, read from the code rather than LAZY:
// every string in a loaded script that names a .js file in the repo (such as
// '/shared/bank-sets.js' or the paths in teacher/router.ts's _onDemand)
// and is not one of the page's <script> tags, and the same for those files.
// A relative path is read from the page's folder, as a script's src is, but an
// import()'s from the folder of the file that holds it, as the browser reads it
// (import('./seed-data.js') in shared/data-demo.ts is shared/seed-data.js).
// Used by scripts/lint-ratchet.mjs; LAZY stays for the report-only lint.
function runtimeScriptsOf(htmlRel, tagged) {
  const dir = path.posix.dirname(htmlRel);
  const seen = new Set(tagged);
  const found = [];
  const queue = [...tagged];
  while (queue.length) {
    const from = queue.shift();
    const ast = parse(from);
    if (!ast) continue;
    const strings = [];
    const imported = new Set();
    walk.simple(ast, {
      Literal(n) {
        if (typeof n.value === 'string') strings.push([n.value, n]);
      },
      TemplateLiteral(n) {
        if (!n.expressions.length) strings.push([n.quasis[0].value.cooked, n]);
      },
      ImportExpression(n) {
        imported.add(n.source);
      },
    });
    for (const [str, node] of strings) {
      const m = /^([\w./-]+\.(?:js|ts))(\?.*)?$/.exec(str);
      if (!m) continue;
      const base = imported.has(node) ? path.posix.dirname(from) : dir;
      const rel = m[1].startsWith('/') ? m[1].slice(1) : path.posix.normalize(path.posix.join(base, m[1]));
      if (seen.has(rel) || !fs.existsSync(path.join(root, rel))) continue;
      // A worker (shared/transcribe-worker.js) runs in its own scope with its own modules, not in the page's.
      if (/-worker\.(js|ts)$/.test(rel) || rel.startsWith('vendor/transformers/')) continue;
      seen.add(rel);
      found.push(rel);
      queue.push(rel);
    }
  }
  return found;
}

export function definedBy(rel) {
  if (VENDOR_GLOBALS[rel]) return VENDOR_GLOBALS[rel];
  const ast = parse(rel);
  return ast ? definedIn(ast) : [];
}

/** The globals a parsed file offers: a classic file's top-level names, and whatever any file puts on window. */
export function definedIn(ast) {
  const names = new Set();
  // A module's own top-level names are not the page's: only what it puts on window is.
  for (const node of ast.sourceType === 'module' ? [] : ast.body) {
    if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) if (d.id.type === 'Identifier') names.add(d.id.name);
    } else if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) {
      names.add(node.id.name);
    }
  }
  walk.simple(ast, {
    AssignmentExpression(n) {
      const l = n.left;
      if (
        l.type === 'MemberExpression' &&
        !l.computed &&
        l.object.type === 'Identifier' &&
        ['window', 'globalThis', 'self'].includes(l.object.name) &&
        l.property.type === 'Identifier'
      ) {
        names.add(l.property.name);
      }
    },
    // A module's bridge for plain functions, Object.assign(window, { esc, icon16 }), and its getter-and-setter bridge,
    // Object.defineProperties(window, { X: { get, set } }) (docs/plans/es-modules-plan.md; scripts/modules/rules.mjs).
    CallExpression(n) {
      const [target, obj] = n.arguments;
      if (
        n.callee.type === 'MemberExpression' &&
        n.callee.object.type === 'Identifier' &&
        n.callee.object.name === 'Object' &&
        n.callee.property.type === 'Identifier' &&
        ['assign', 'defineProperties'].includes(n.callee.property.name) &&
        target &&
        target.type === 'Identifier' &&
        ['window', 'globalThis', 'self'].includes(target.name) &&
        obj &&
        obj.type === 'ObjectExpression'
      ) {
        for (const p of obj.properties) if (p.type === 'Property' && p.key.type === 'Identifier') names.add(p.key.name);
      }
    },
  });
  return [...names];
}

export function pageGlobals(rootDir) {
  root = path.resolve(rootDir);
  const result = { pages: {}, fileToPages: {} };
  for (const [page, html] of Object.entries(PAGES)) {
    const tagged = scriptsOf(html);
    const lazy = LAZY[page];
    const globals = {};
    const definedIn = {};
    for (const rel of [...tagged, ...lazy]) {
      for (const g of definedBy(rel)) {
        globals[g] = 'writable';
        (definedIn[g] ||= []).push(rel);
      }
      (result.fileToPages[rel] ||= []).includes(page) || result.fileToPages[rel].push(page);
    }
    const runtime = runtimeScriptsOf(html, tagged);
    const tagGlobals = {};
    for (const rel of tagged) for (const g of definedBy(rel)) tagGlobals[g] = 'writable';
    const runtimeDefinedIn = {};
    for (const rel of runtime) for (const g of definedBy(rel)) (runtimeDefinedIn[g] ||= []).push(rel);
    result.pages[page] = {
      html,
      scripts: tagged,
      lazy,
      runtime,
      count: Object.keys(globals).length,
      globals,
      tagGlobals,
      runtimeDefinedIn,
      definedIn,
    };
  }
  return { pages: result.pages, byFile: result.fileToPages };
}
