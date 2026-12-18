// scripts/modules/entry-page.mjs: the text half of the entry generator (entry.mjs). It reads a page's script tags
// and the entry module it may already have, and writes both back: the page with one module tag, and the entry that
// imports the page's module files in the page's order (docs/plans/es-modules-plan.md, "Slice 10, As It Runs").
//
// A page's module tags all run after the page has been read, one after the other in page order, and a module runs
// once however many tags or imports name it. An entry that imports the same files in the same order runs them in
// the same order: the browser walks the entry's imports in turn, exactly as it took the tags in turn. So the
// rewrite moves no file, and the only tags that may differ in when they run are the classic ones in the same queue
// (a `defer` tag between two modules), which entry-checks.mjs judges.
import path from 'node:path';
import * as acorn from 'acorn';
import { scriptTags, srcPath } from '../split/plain.mjs';
import { importPath, isAppFile } from './repo.mjs';
import { ENTRY_ATTR, GENERATED_MARK } from './entry-list.mjs';

/** The five pages, in the order slice 10 takes them (the phone first). */
export const ENTRY_PAGES = [
  'teacher-mobile/index.html',
  's/index.html',
  'teacher/app.html',
  'login.html',
  'health.html',
];

/** The classic file that shows "FullVision Could Not Open" when the entry fails (it cannot be in the entry). */
export const GUARD = 'shared/entry-guard.js';
/** The pages whose guard speaks to someone other than a teacher: its tag carries data-fv-words, and the guard picks
    its words by it (shared/entry-guard.js). */
export const GUARD_WORDS = { 's/index.html': 'student' };
/** Each page's last early file: the page's files up to and including it start the moment the guard runs, from their
    own short list (earlyRelOf), instead of after every file has arrived (docs/plans/es-modules-plan.md, "Early
    files"). The desktop's and the phone's: the loading line (loading-screen.js), the outbox's IndexedDB
    (outbox-store.js) and the session's restore (supabase.js). A page not named has none: the student page starts
    nothing early (its first frame is the page's own HTML, its loading line starts when s/student.ts draws, and it has
    no outbox or session); the sign-in and health pages load five files and two, and draw nothing until the last. */
export const EARLY = { 'teacher-mobile/index.html': 'shared/supabase.ts', 'teacher/app.html': 'shared/supabase.ts' };
/** The early list beside a page's entry: teacher-mobile/entry-early.js. */
export const earlyRelOf = entryRel => entryRel.replace(/\.js$/, '-early.js');
/** The guard's tag for `page`, written from the site's root with `prefix`. */
export const guardTag = (page, prefix) =>
  `<script src="${prefix}${GUARD}"${GUARD_WORDS[page] ? ` data-fv-words="${GUARD_WORDS[page]}"` : ''}` +
  `${EARLY[page] ? ` data-fv-early="${prefix}${earlyRelOf(entryRelOf(page))}"` : ''}></script>`;
/** The stylesheet the guard's screen needs, and the mark on the link the generator writes for it into the head of a
    page that has no loading screen of its own (the sign-in and health pages): fetched with the page, so a connection
    that drops later still shows a styled screen. */
export const GUARD_STYLES = 'shared/loading-screen.css';
export const STYLES_ATTR = 'data-fv-guard-styles';
const STYLES_NOTE =
  "<!-- The guard's screen (Could Not Open), styled even when the connection drops after the page arrives. -->";
const STYLES_LINK = new RegExp(`<link\\b[^>]*\\s${STYLES_ATTR}[^>]*>`);
/** The entry tag's own mark, which the guard listens for (entry-list.mjs). */
export { ENTRY_ATTR };
/** What the entry sets on <html> as its last statement: every file it imports has run. */
export const RAN_ATTR = 'data-fv-entry-ran';
/** The one HTML comment the generator writes above its two tags. */
export const BLOCK_NOTE =
  "<!-- The page's files run from one module, in this order (scripts/modules/entry.mjs writes it; add a file there). " +
  'entry-guard.js says so if it cannot open. -->';

/** A page's entry: `entry.js` in the page's own folder, which is an app folder for the three app pages. A page at
    the root (login.html, health.html) is not in one, so its entry goes in shared/ under the page's name (a .ts file;
    the three app pages' entries stay .js, on the rename's KEEP list). */
export function entryRelOf(page) {
  const dir = path.posix.dirname(page);
  return isAppFile(dir + '/entry.js')
    ? dir + '/entry.js'
    : 'shared/' + path.posix.basename(page, '.html') + '-entry.ts';
}

const CLASSIC_TYPES = new Set(['', 'text/javascript', 'application/javascript']);
const MODULE_ATTRS = new Set(['type', 'src']);

/** Each <script> tag of `html` with what it is to the generator:
      module    a module tag for an app file (rel)
      entry     the page's entry tag (rel)
      guard     the guard's classic tag
      parse     a classic tag that runs while the page is read (inline, or src with no defer): before every module
      deferred  a classic `defer` tag: in the same queue as the modules
      unknown   anything else (async, an inline module, another site's module, a type it does not know); `why` says */
export function pageTags(page, html) {
  const entryRel = entryRelOf(page);
  return scriptTags(html).map(t => {
    const a = t.attrs;
    const rel = a.src === undefined ? null : srcPath(page, a.src);
    const type = (a.type || '').toLowerCase();
    const tag = { ...t, rel };
    if (t.repeated.length) return { ...tag, kind: 'unknown', why: 'it repeats ' + t.repeated.join(', ') };
    if (type === 'module') {
      const extra = Object.keys(a).filter(k => !MODULE_ATTRS.has(k) && k !== ENTRY_ATTR);
      if (rel === null) return { ...tag, kind: 'unknown', why: 'it is an inline module' };
      if (extra.length) return { ...tag, kind: 'unknown', why: 'a module tag with ' + extra.join(', ') };
      if (rel === entryRel) return { ...tag, kind: 'entry' };
      if (ENTRY_ATTR in a) return { ...tag, kind: 'unknown', why: `it is marked ${ENTRY_ATTR} but is not ${entryRel}` };
      if (rel === 'external' || !isAppFile(rel))
        return { ...tag, kind: 'unknown', why: 'a module that is not an app file' };
      return { ...tag, kind: 'module' };
    }
    if (!CLASSIC_TYPES.has(type)) return { ...tag, kind: 'unknown', why: `type "${a.type}"` };
    if ('async' in a) return { ...tag, kind: 'unknown', why: 'an async script runs whenever it arrives' };
    if (rel === GUARD) return { ...tag, kind: 'guard' };
    if (rel !== null && 'defer' in a) return { ...tag, kind: 'deferred' };
    return { ...tag, kind: 'parse' };
  });
}

/* The whole lines a tag stands on (its indent to its line break), or null when something else shares its line. */
function ownLines(html, start, end) {
  const from = html.lastIndexOf('\n', start - 1) + 1;
  const nl = html.indexOf('\n', end);
  const to = nl < 0 ? html.length : nl + 1;
  return html.slice(from, start).trim() || html.slice(end, to).trim() ? null : { from, to };
}

/* The HTML comments on the lines right above `from`, with no blank line between: [{ from, to, text }], top first. */
function commentsAbove(html, from) {
  const out = [];
  let at = from;
  for (;;) {
    const lineStart = html.lastIndexOf('\n', at - 2) + 1;
    const before = html.slice(lineStart, at);
    if (!before.trim().endsWith('-->')) break;
    const open = html.lastIndexOf('<!--', at);
    if (open < 0) break;
    const s = html.lastIndexOf('\n', open - 1) + 1;
    if (html.slice(s, open).trim()) break;
    out.unshift({ from: s, to: at, text: html.slice(open + 4, html.lastIndexOf('-->', at)).trim() });
    at = s;
  }
  return out;
}

/* A comment's text as the entry's `//` lines, one per line of the comment. */
const asLines = text =>
  text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

/** What the page runs, read from its tags: `run` the app files in run order, each with the comment lines above its
    tag (an entry's tag is read back into the files it imports); `cut` the ranges of text the rewrite takes out;
    `at` where the new tags go (the last module tag's line); `problems` what it could not read. */
export function readPage(page, html, readEntryText) {
  const tags = pageTags(page, html);
  const run = [];
  const cut = [];
  const problems = [];
  let at = -1;
  let indent = '    ';
  const entryAt = tags.findIndex(t => t.kind === 'entry');
  for (const [i, t] of tags.entries()) {
    if (t.kind === 'unknown') problems.push({ code: 'UNKNOWN_TAG', text: `${tagText(html, t)}: ${t.why}` });
    /* Above the entry's tag a module runs before every file the entry imports. A merge puts a new tag wherever the
       text merged, so one there is a question for the person merging, not a place to keep. */
    if (t.kind === 'module' && i < entryAt)
      problems.push({ code: 'MODULE_ABOVE_ENTRY', text: `${t.rel}'s module tag is above the entry's tag` });
    if (!['module', 'entry', 'guard'].includes(t.kind)) continue;
    const lines = ownLines(html, t.start, t.end);
    if (!lines) {
      problems.push({ code: 'UNKNOWN_TAG', text: `${tagText(html, t)}: something else shares its line` });
      continue;
    }
    /* A module tag's comments go into the entry with it; above the generator's own tags only its note is taken
       out (a comment someone wrote there stays on the page). */
    const above = commentsAbove(html, lines.from);
    const own = t.kind === 'module' ? above : above.filter(c => '<!-- ' + c.text + ' -->' === BLOCK_NOTE);
    cut.push(...own.map(c => ({ from: c.from, to: c.to })), lines);
    if (t.kind !== 'guard') {
      at = lines.from;
      indent = html.slice(lines.from, t.start);
    }
    if (t.kind === 'module') run.push({ rel: t.rel, notes: own.flatMap(c => asLines(c.text)) });
    if (t.kind === 'entry') {
      const text = readEntryText(t.rel);
      const read = text === null ? { problems: [`${t.rel} is not there`] } : readEntry(text, t.rel);
      for (const p of read.problems) problems.push({ code: 'ENTRY_UNREADABLE', text: p });
      t.items = read.items || [];
      run.push(...t.items);
    }
  }
  const styles = STYLES_LINK.exec(html);
  if (styles) {
    const lines = ownLines(html, styles.index, styles.index + styles[0].length);
    if (lines) {
      const note = commentsAbove(html, lines.from).filter(c => '<!-- ' + c.text + ' -->' === STYLES_NOTE);
      cut.push(...note.map(c => ({ from: c.from, to: c.to })), lines);
    } else problems.push({ code: 'UNKNOWN_TAG', text: `${styles[0]}: something else shares its line` });
  }
  return { tags, run, cut: merged(cut), at, indent, problems };
}

/** The page's tags (readPage's) with its entry's tag read back into the module tags it stands for. */
export function expanded(read) {
  return read.tags.flatMap(t =>
    t.kind === 'entry' ? t.items.map(item => ({ kind: 'module', rel: item.rel, attrs: {} })) : [t],
  );
}

const tagText = (html, t) => html.slice(t.start, Math.min(t.end, t.start + 90)).replace(/\s+/g, ' ');

/* Ranges sorted and joined where they touch, so each is cut once. */
function merged(ranges) {
  const out = [];
  for (const r of [...ranges].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && r.from <= last.to) last.to = Math.max(last.to, r.to);
    else out.push({ ...r });
  }
  return out;
}

/** The entry's text for `run` (from readPage). */
export function entryText(page, entryRel, run) {
  const lines = [
    '// @ts-check',
    GENERATED_MARK,
    `// The one module ${page} loads. It imports the page's files in the order the page runs them,`,
    "// and the browser runs each once, in that order. scripts/modules/entry.mjs wrote it from the page's script tags;",
    '// add a new file\'s import where it should run (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"). Unit tests',
    '// never import it, since it starts the app: tests/setup*.js read its list instead.',
    '',
  ];
  for (const item of run) {
    for (const n of item.notes) lines.push('// ' + n);
    lines.push(`import '${importPath(entryRel, item.rel)}';`);
  }
  lines.push('', TRAILER_NOTE, `document.documentElement.setAttribute('${RAN_ATTR}', '');`, '');
  return lines.join('\n');
}

/** The early list's text: the first files of `run`, in order. The guard starts it with import() as soon as it runs;
    the entry imports the same files first, and a module runs once, so each runs once and in the same order. */
export function earlyText(page, earlyRel, run) {
  const lines = [
    '// @ts-check',
    GENERATED_MARK,
    `// ${page}'s early files: the first ${run.length} its entry imports, in the same order. shared/entry-guard.js starts`,
    "// this list with import() the moment it runs, so these files run as soon as they arrive, before the page's other",
    '// files have; the entry imports them first too, and the browser runs each file once (docs/plans/es-modules-plan.md,',
    '// "Early files"). scripts/modules/entry.mjs writes it from entry-page.mjs EARLY; never edit it by hand.',
    '',
    ...run.map(item => `import '${importPath(earlyRel, item.rel)}';`),
    '',
  ];
  return lines.join('\n');
}

/** The entry's second line. An entry with it is the generator's to write again: on a page with no tag for it (main's
    page, taken whole after a merge that conflicted), entry.mjs writes it afresh from the page's module tags. */
export { GENERATED_MARK };

/** Whether `text` is an entry the generator wrote (its mark, and nothing in it but imports and its last line). */
export function isGenerated(text, entryRel) {
  return text.split('\n', 3)[1] === GENERATED_MARK && !readEntry(text, entryRel).problems.length;
}

const TRAILER_NOTE = '// Every file above has run: shared/entry-guard.js finds this and stays out of the way.';

/** An entry's imports in order, each with the `//` lines right above it: { items, problems }. Anything in the
    file but its header, its imports and its last statement is a problem: the entry holds no code of its own. */
export function readEntry(text, entryRel) {
  const problems = [];
  let ast;
  try {
    ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch (e) {
    return { items: [], problems: [`${entryRel} does not parse: ${e.message}`] };
  }
  const lines = text.split('\n');
  const items = [];
  const body = ast.body;
  const last = body[body.length - 1];
  const trailer = `document.documentElement.setAttribute('${RAN_ATTR}', '');`;
  if (!last || text.slice(last.start, last.end) !== trailer) problems.push(`${entryRel} does not end with ${trailer}`);
  let prevLine = 0;
  for (const st of body.slice(0, -1)) {
    if (st.type !== 'ImportDeclaration' || st.specifiers.length) {
      problems.push(`${entryRel} line ${st.loc.start.line}: only \`import '…';\` lines, and nothing else`);
      continue;
    }
    const notes = [];
    for (let l = st.loc.start.line - 2; l >= prevLine && /^\/\/ ?/.test(lines[l]); l--)
      notes.unshift(lines[l].replace(/^\/\/ ?/, ''));
    const rel = path.posix.normalize(path.posix.join(path.posix.dirname(entryRel), st.source.value));
    if (!isAppFile(rel)) problems.push(`${entryRel} imports ${st.source.value}, which is not an app file`);
    items.push({ rel, notes });
    prevLine = st.loc.end.line;
  }
  return { items, problems };
}

/** Each page's entry that imports `mainRel`, with an import line for `pieceRel` put right before that file's (above
    its `//` notes, which stay with it): [{ entryRel, text }]. A split's new module goes there (scripts/split/cut.mjs),
    where its tag went before the entries: run before the file it was cut from, which imports it anyway. An entry
    that does not import `mainRel`, or imports `pieceRel` already, is left out. `read` gives a file's text or null. */
export function entriesWithPiece(read, mainRel, pieceRel) {
  const out = [];
  for (const entryRel of ENTRY_PAGES.map(entryRelOf)) {
    const text = read(entryRel);
    if (text === null) continue;
    const lines = text.split('\n');
    const piece = `import '${importPath(entryRel, pieceRel)}';`;
    let at = lines.indexOf(`import '${importPath(entryRel, mainRel)}';`);
    if (at < 0 || lines.includes(piece)) continue;
    while (at > 0 && lines[at - 1].startsWith('//')) at--;
    lines.splice(at, 0, piece);
    out.push({ entryRel, text: lines.join('\n') });
  }
  return out;
}

/** `html` with every cut range out and the guard and entry tags where the last module tag was. */
export function pageText(page, html, read) {
  const entryRel = entryRelOf(page);
  const prefix = srcPrefix(page, read.tags);
  const block =
    `${read.indent}${BLOCK_NOTE}\n` +
    `${read.indent}${guardTag(page, prefix)}\n` +
    `${read.indent}<script type="module" src="${prefix}${entryRel}" ${ENTRY_ATTR}></script>\n`;
  let out = '';
  let pos = 0;
  for (const r of read.cut) {
    out += html.slice(pos, r.from);
    if (r.from <= read.at && read.at < r.to) out += block;
    pos = r.to;
  }
  return withGuardStyles(out + html.slice(pos), prefix);
}

/* The page with a link to the guard's stylesheet before </head>, when nothing else on it links that file. */
function withGuardStyles(html, prefix) {
  if (html.includes(GUARD_STYLES)) return html;
  const close = /^([ \t]*)<\/head>/m.exec(html);
  if (!close) return html;
  const indent = close[1] + '  ';
  const link =
    `${indent}${STYLES_NOTE}\n` + `${indent}<link rel="stylesheet" href="${prefix}${GUARD_STYLES}" ${STYLES_ATTR} />\n`;
  return html.slice(0, close.index) + link + html.slice(close.index);
}

/* How the page writes a path from the site's root in a src: '/' (teacher/app.html) or '../' (the phone and the
   student page, which work from /teacher-mobile and /teacher-mobile/ alike). Read from its own module tags. */
function srcPrefix(page, tags) {
  const t = tags.find(x => (x.kind === 'module' || x.kind === 'entry') && x.attrs.src);
  if (!t) return '/';
  const src = t.attrs.src.replace(/[?#].*$/, '');
  return src.endsWith(t.rel) ? src.slice(0, src.length - t.rel.length) : '/';
}
