// @ts-check
/* Text into HTML: the one escape helper every page loads first (desktop,
   phone, the student page and sign-in). Safe in element content and in a
   quoted attribute value; not for a URL, a script or a style. Nothing
   (null, undefined, false, NaN) prints as ''; any other value, 0 included,
   prints as its text.
   A module (docs/plans/es-modules-plan.md, slice 2): a module imports these; the classic files still read them
   as globals, which the bridge below sets. */
/** @param {unknown} value */
export function esc(value) {
  if (value == null || value === false || (typeof value === 'number' && isNaN(value))) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A 16 px icon, hidden from screen readers and drawn in the text's colour: a line drawing from fixed SVG markup
   (never typed text), as the quiz screens' arrows, chevrons, book and eye are. @param {string} body */
export function icon16(body) {
  return (
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    body +
    '</svg>'
  );
}

/* The grip on an item that moves (an Ordering's items): six dots, 16 px, hidden from screen readers. */
export const ICON16_GRIP =
  '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">' +
  [4, 8, 12]
    .map(y => '<circle cx="6" cy="' + y + '" r="1.1"></circle><circle cx="10" cy="' + y + '" r="1.1"></circle>')
    .join('') +
  '</svg>';

/* ── html`…`: a screen's HTML from a template, every value escaped (docs/screens.md) ──

   html`<p class="name">${student.name}</p>` escapes each ${…} as esc does, so a value can never become markup.
   What a ${…} may hold:
   - text or a number: escaped (null, undefined, false and NaN print nothing, as with esc; true prints "true");
   - another html`…`: put in as it is, so screen pieces nest;
   - raw(markup): put in as it is. Only for fixed markup (an icon) or HTML that another escaping function built,
     never for anything a person typed;
   - an array of any of these: each in turn, with nothing between them.
   Where a ${…} may go: in text, or inside a quoted attribute value. It throws where escaping cannot make text safe:
   an unquoted attribute value, an on… attribute or srcdoc, a tag's name, inside <script> or <style>. Between a tag's
   attributes it takes only raw(…), html`…` or bare attribute names (disabled, hidden). A link (href, src, action,
   formaction, poster, xlink:href) whose value starts with javascript:, vbscript: or data: (a picture's data: aside)
   becomes about:invalid. */

/** Markup safe to put in a page as it is: what html`…` builds and what raw() marks. String(it) is the markup. */
export class SafeHtml {
  /** @param {string} markup */
  constructor(markup) {
    /** @readonly */
    this.markup = markup;
  }
  toString() {
    return this.markup;
  }
}

// Where a ${…} sits, read from the template's fixed text.
const TEXT = 0;
const TAG = 1; // inside a tag, between attributes
const ATTR_NAME = 2;
const AFTER_NAME = 3; // after an attribute's name, before `=` or the next one
const BEFORE_VALUE = 4; // after `=`
const VALUE_DQ = 5;
const VALUE_SQ = 6;
const VALUE_UNQ = 7;
const COMMENT = 8;
const RAW_TEXT = 9; // inside <script> or <style>
const TAG_OPEN = 10; // right after `<`: the tag's own name

/** @typedef {{ mode: number, tag: string, closing: boolean, attr: string, start: boolean }} Where */
/** @typedef {(w: Where, s: string, i: number) => number} Step */

/** @param {Where} w @param {number} i */
function endTag(w, i) {
  w.mode = !w.closing && (w.tag === 'script' || w.tag === 'style') ? RAW_TEXT : TEXT;
  return i + 1;
}

/** @type {Step} */
function inText(w, s, i) {
  const lt = s.indexOf('<', i);
  if (lt < 0) return s.length;
  if (s.startsWith('<!--', lt)) {
    w.mode = COMMENT;
    return lt + 4;
  }
  const m = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(s.slice(lt));
  if (m) {
    Object.assign(w, { mode: TAG, closing: m[1] === '/', tag: m[2].toLowerCase() });
    return lt + m[0].length;
  }
  if (lt === s.length - 1 || s.slice(lt) === '</') w.mode = TAG_OPEN;
  return lt + 1;
}

/** In a tag: TAG, ATTR_NAME and AFTER_NAME. @type {Step} */
function inTag(w, s, i) {
  const c = s[i];
  if (c === '>') return endTag(w, i);
  if (c === '=' && w.mode !== TAG) {
    w.mode = BEFORE_VALUE;
    return i + 1;
  }
  if (/[\s/]/.test(c)) {
    if (w.mode === ATTR_NAME) w.mode = c === '/' ? TAG : AFTER_NAME;
    return i + 1;
  }
  if (w.mode !== ATTR_NAME) Object.assign(w, { mode: ATTR_NAME, attr: '' });
  w.attr += c.toLowerCase();
  return i + 1;
}

/** @type {Step} */
function beforeValue(w, s, i) {
  const c = s[i];
  if (/\s/.test(c)) return i + 1;
  if (c === '>') return endTag(w, i);
  if (c !== '"' && c !== "'") {
    w.mode = VALUE_UNQ;
    return i;
  }
  Object.assign(w, { mode: c === '"' ? VALUE_DQ : VALUE_SQ, start: true });
  return i + 1;
}

/** @type {Step} */
function inValue(w, s, i) {
  const end = s.indexOf(w.mode === VALUE_DQ ? '"' : "'", i);
  if (end < 0) {
    w.start = false;
    return s.length;
  }
  w.mode = TAG;
  return end + 1;
}

/** @type {Step} */
function inUnquoted(w, s, i) {
  const m = /[\s>]/.exec(s.slice(i));
  if (!m) return s.length;
  const j = i + m.index;
  if (s[j] === '>') return endTag(w, j);
  w.mode = TAG;
  return j + 1;
}

/** @type {Step} */
function inComment(w, s, i) {
  const end = s.indexOf('-->', i);
  if (end < 0) return s.length;
  w.mode = TEXT;
  return end + 3;
}

/** @type {Step} */
function inRawText(w, s, i) {
  const end = s.toLowerCase().indexOf('</' + w.tag, i);
  if (end < 0) return s.length;
  Object.assign(w, { mode: TAG, closing: true });
  return end + 2 + w.tag.length;
}

/** @type {Step[]} */
const STEP = [inText, inTag, inTag, inTag, beforeValue, inValue, inValue, inUnquoted, inComment, inRawText, inText];

/** Where each ${…} of a template sits, worked out once per template.
 * @type {WeakMap<TemplateStringsArray, Where[]>} */
const PLANS = new WeakMap();

/** @param {TemplateStringsArray} strings */
function planOf(strings) {
  let plan = PLANS.get(strings);
  if (plan) return plan;
  plan = [];
  /** @type {Where} */
  const w = { mode: TEXT, tag: '', closing: false, attr: '', start: false };
  for (let k = 0; k < strings.length; k++) {
    const s = strings[k] || '';
    if (k > 0 && w.mode === TAG_OPEN) w.mode = TEXT;
    for (let i = 0; i < s.length;) i = STEP[w.mode](w, s, i);
    if (k === strings.length - 1) break;
    plan.push({ ...w });
    // A value between attributes may become part of a name: a value in that attribute is then refused.
    if (w.mode === TAG || w.mode === AFTER_NAME) Object.assign(w, { mode: ATTR_NAME, attr: '\0' });
    else if (w.mode === ATTR_NAME) w.attr += '\0';
    else if (w.mode === VALUE_DQ || w.mode === VALUE_SQ) w.start = false;
  }
  PLANS.set(strings, plan);
  return plan;
}

/** A value as markup: SafeHtml as it is, an array each in turn, anything else escaped. @param {unknown} value
 * @returns {string} */
function put(value) {
  if (value instanceof SafeHtml) return value.markup;
  if (Array.isArray(value)) return value.map(put).join('');
  return esc(value);
}

const LINK_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'poster', 'xlink:href']);

/** @param {string} where */
function refuse(where) {
  return new Error('html`…`: a value cannot go ' + where + ' (docs/screens.md)');
}

/** A value inside a quoted attribute. @param {Where} w @param {unknown} value */
function inAttr(w, value) {
  const name = w.attr;
  if (name.startsWith('on') || name === 'srcdoc') throw refuse('in the ' + name + ' attribute');
  if (name.includes('\0') && !name.startsWith('data-')) throw refuse('in an attribute whose name is a value');
  const text = put(value);
  if (!w.start || !LINK_ATTRS.has(name) || value instanceof SafeHtml) return text;
  // Browsers skip spaces and control characters in a scheme ("java\tscript:").
  const bare = text.replace(/[\u0000- ]/g, '').toLowerCase();
  const bad = /^(javascript|vbscript|data):/.test(bare) && !/^data:image\/(png|gif|jpeg|webp);/.test(bare);
  return bad ? 'about:invalid' : text;
}

/** One ${…}'s markup. @param {Where} w @param {unknown} value */
function hole(w, value) {
  switch (w.mode) {
    case TEXT:
    case COMMENT:
      return put(value);
    case VALUE_DQ:
    case VALUE_SQ:
      return inAttr(w, value);
    case TAG:
    case ATTR_NAME:
    case AFTER_NAME:
      if (value instanceof SafeHtml || Array.isArray(value)) return put(value);
      if (value == null || value === false || /^[\w\s:-]*$/.test(String(value))) return put(value);
      throw refuse('between attributes unless it is raw(…) or attribute names');
    case BEFORE_VALUE:
    case VALUE_UNQ:
      throw refuse('in an attribute value without quotes');
    case RAW_TEXT:
      throw refuse('inside <' + w.tag + '>');
    default:
      throw refuse("in a tag's name");
  }
}

/** HTML from a template, each ${…} escaped for where it sits (above).
 * @param {TemplateStringsArray} strings @param {...unknown} values @returns {SafeHtml} */
export function html(strings, ...values) {
  const plan = planOf(strings);
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += hole(plan[i], values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Markup put in as it is: fixed markup (an icon), or HTML another escaping function built. Never typed text.
 * Nothing (null, undefined, false) is ''. @param {unknown} markup @returns {SafeHtml} */
export function raw(markup) {
  if (markup instanceof SafeHtml) return markup;
  return new SafeHtml(markup == null || markup === false ? '' : String(markup));
}

/** Puts what html`…` built inside el, in place of what was there. Plain text is refused, so nothing unescaped
 * reaches the page this way. @param {Element} el @param {SafeHtml} view */
export function setHtml(el, view) {
  if (!(view instanceof SafeHtml)) throw new TypeError('setHtml takes what html`…` or raw() builds');
  // html-safe: a SafeHtml is built by html`…`, which escapes every value, or marked by raw()
  el.innerHTML = view.markup;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { esc, icon16, ICON16_GRIP, html, raw, setHtml });

/* A picture that cannot load (a link that ran out, a photo still on its
   way, no connection) shows a light grey box with a small picture icon,
   not the browser's broken-picture mark (Colin, 2026-11-14). Every page
   loads this file first, so one listener covers them all: an image's
   error marks it fv-img-broken, and teacher/styles.css and s/student.css
   draw the box in the image's own size. Its source and alt text are not
   touched. A later load takes the mark off. Errors do not bubble, so it
   listens on the way down. */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener(
    'error',
    function (e) {
      var t = /** @type {any} */ (e.target);
      if (t && t.tagName === 'IMG' && t.classList) t.classList.add('fv-img-broken');
    },
    true,
  );
  document.addEventListener(
    'load',
    function (e) {
      var t = /** @type {any} */ (e.target);
      if (t && t.tagName === 'IMG' && t.classList) t.classList.remove('fv-img-broken');
    },
    true,
  );
}
