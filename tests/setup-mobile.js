/**
 * Mobile test setup — extends base setup with mobile module loading.
 * Loads teacher-mobile/components.js, tab-students.js, tab-observe.js and
 * tab-grade.js so their window.MComponents / MStudents / MObserve / MGrade are available.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { runInThisContext } from 'vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');

function load(file) {
  const code = readFileSync(resolve(root, file), 'utf-8');
  runInThisContext(code, { filename: file });
}

// Shim navigator.vibrate for haptic calls
if (!globalThis.navigator.vibrate) {
  globalThis.navigator.vibrate = () => true;
}

// Fix document.createElement to support textContent → innerHTML for _esc()
const _origCreateElement = globalThis.document.createElement;
globalThis.document.createElement = tag => {
  const el = _origCreateElement(tag);
  let _text = '';
  Object.defineProperty(el, 'textContent', {
    get() {
      return _text;
    },
    set(v) {
      _text = v;
      el.innerHTML = v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
  });
  return el;
};

// Shim missing DOM functions that mobile modules use
const _origGetElementById = globalThis.document.getElementById;
const _elements = {};
globalThis.document.getElementById = id => {
  if (_elements[id]) return _elements[id];
  return _origGetElementById(id);
};

// Create a richer stub element factory
function _mobileStubElement(id) {
  return {
    id: id || '',
    innerHTML: '',
    textContent: '',
    style: { display: '' },
    classList: {
      _classes: new Set(),
      add(...c) {
        c.forEach(x => this._classes.add(x));
      },
      remove(...c) {
        c.forEach(x => this._classes.delete(x));
      },
      toggle(c, force) {
        if (force === undefined) {
          if (this._classes.has(c)) this._classes.delete(c);
          else this._classes.add(c);
        } else if (force) this._classes.add(c);
        else this._classes.delete(c);
        return this._classes.has(c);
      },
      contains(c) {
        return this._classes.has(c);
      },
    },
    setAttribute(k, v) {
      this['_attr_' + k] = v;
    },
    getAttribute(k) {
      return this['_attr_' + k] ?? null;
    },
    removeAttribute(k) {
      delete this['_attr_' + k];
    },
    appendChild(child) {},
    querySelector(sel) {
      // Return a nested stub for common selectors
      if (sel === '.m-sheet') return _mobileStubElement();
      if (sel === '[data-action="m-toast-undo"]') return _mobileStubElement();
      return null;
    },
    querySelectorAll(sel) {
      return [];
    },
    addEventListener() {},
    scrollIntoView() {},
    scrollTo() {},
    remove() {},
    onclick: null,
  };
}

// Provide stub elements that mobile shell expects
[
  'm-sheet-backdrop',
  'm-sheet-container',
  'm-toast',
  'm-nav-stack',
  'm-tab-bar',
  'm-offline-banner',
  'm-swiper',
  'm-grade-progress',
  'm-student-card-stack',
  'm-quick-bar',
].forEach(id => {
  _elements[id] = _mobileStubElement(id);
});

// Load mobile modules in dependency order
// Photos: shrinking and the queue that keeps them (Add Work).
await loadModule('shared/photo-shrink.js');
await loadModule('shared/photo-queue.js');
// The PDF reader (pdf.js is fetched only when a PDF is opened).
await loadModule('shared/photo-readers.js');
await loadModule('teacher-mobile/components.js');
await loadModule('teacher-mobile/card-stack.js');
await loadModule('teacher-mobile/student-card.js');
await loadModule('teacher-mobile/students-list.js');
await loadModule('teacher-mobile/student-detail.js');
await loadModule('teacher-mobile/tab-students.js');
await loadModule('teacher-mobile/tab-observe.js');
await loadModule('shared/rubric-comments.js');
await loadModule('teacher/writing-marks.js');
await loadModule('teacher-mobile/grade-kept.js');
await loadModule('teacher-mobile/grade-writing.js');
await loadModule('teacher-mobile/grade-writing-comments.js');
await loadModule('teacher-mobile/grade-audio-model.js');
await loadModule('teacher-mobile/grade-audio-player.js');
await loadModule('teacher-mobile/grade-audio-wave.js');
await loadModule('teacher-mobile/grade-audio-moments.js');
await loadModule('teacher-mobile/grade-audio-comment.js');
await loadModule('teacher-mobile/grade-audio.js');
await loadModule('teacher-mobile/grade-photos.js');
await loadModule('teacher-mobile/grade-quiz.js');
await loadModule('teacher-mobile/add-work.js');
await loadModule('teacher-mobile/markup.js');
await loadModule('teacher-mobile/crit-own.js');
await loadModule('teacher-mobile/grade-group-rows.js');
await loadModule('teacher-mobile/grade-group-row-back.js');
await loadModule('teacher-mobile/grade-group-moves.js');
await loadModule('teacher-mobile/revision-sheet.js');
await loadModule('teacher-mobile/settings-sheet.js');
await loadModule('teacher-mobile/grade-look.js');
await loadModule('teacher-mobile/grade-reader.js');
await loadModule('teacher-mobile/grade-reader-bar.js');
await loadModule('teacher/team-teacher-model.js');
await loadModule('teacher-mobile/team-phone.js');
await loadModule('teacher-mobile/team-phone-change.js');
await loadModule('teacher-mobile/tab-grade.js');
await loadModule('teacher-mobile/level-sheet.js');
// Bulletins (B1f): the fourth tab, shown only with the build flag on.
await loadModule('teacher-mobile/bulletins-model.js');
await loadModule('s/bulletins-tabs.js');
await loadModule('s/bulletins-view.js');
await loadModule('teacher-mobile/bulletins-pin-done.js');
await loadModule('teacher-mobile/bulletins-edit.js');
await loadModule('teacher-mobile/bulletins-bubbles.js');
await loadModule('teacher-mobile/bulletins-seen.js');
await loadModule('teacher-mobile/bulletins-write.js');
await loadModule('teacher-mobile/tab-bulletins.js');
// NOTE: shell.js auto-boots — we test its logic through the modules instead
