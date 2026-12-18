// @ts-check
/* A picture on a question, in the Quiz Creator (Quiz Answers Board, Stage 4, slice T6; board Types2): Add Picture on
   every open question, Paste, Drop or Choose a Picture, the picture with its Description for Screen Readers
   (required: "Description Needed" until it is written, and the save waits), Replace and Remove, and the picture in
   Preview as a Student with View Full Size. Behind the quizTypes build switch; a picture saved while it was on is
   kept by every save either way.

   The question's model holds `picture` (its id, saved in its body) and `alt` (its Description as typed; null while
   this device has not read it). A chosen picture is made ready here (shared/quiz-picture-shrink.js: 1600 px, WebP,
   2 MB at most) and held on the page (shared/data-quiz-pictures.js) until the assessment is saved. Text reaches the
   HTML only through esc. */
import { BuildFlags } from '../shared/build-flags.ts';
import { QuizPictureShrink } from '../shared/quiz-picture-shrink.ts';
import { esc } from '../shared/html.ts';

export const QuizCreatorPicture = (() => {
  'use strict';

  let api: QzReaders = null!; // the builder's readers
  let I: QzIcons = {}; // the board's icons
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';
  const PIC = StudentQuizPicture.ICONS.picture;
  const X = StudentQuizPicture.ICONS.close;

  function bind(o: { api: QzReaders; I: QzIcons }) {
    api = o.api;
    I = o.I;
    wire();
  }
  const on = () => BuildFlags.on('quizTypes');
  const store = () => window.QuizPictures as NonNullable<Window['QuizPictures']>;
  const qOf = (k: string) => (api ? api.state().qs.find(x => x.k === k) : null);

  /* ── The model ───────────────────────────────────────────────────────── */

  /**
   * A saved question's picture into the card's model.
   **/
  function fromSaved(q: QzQuestion, r: QzSavedQuestion, cid: string) {
    q.picture = StudentQuizPicture.from(r);
    q.alt = q.picture && window.QuizPictures ? store().description(cid, q.picture) : null;
  }
  /**
   * The picture into p_quiz's question, beside the kind's own body.
   **/
  function toSave(q: QzQuestion, out: QzOut) {
    if (q.picture) out.body = Object.assign({}, out.body || {}, { picture: q.picture });
  }
  /** What a change to the picture is compared by.*/
  function stateOf(q: QzQuestion) {
    return [q.picture || null, q.alt == null ? null : quizTrim(q.alt)];
  }
  /**
   * A picture with no Description waits: the save is held until it is written.
   **/
  function problems(q: QzQuestion, out: QzProblem[]) {
    if (q.picture && q.alt != null && !quizTrim(q.alt)) {
      out.push({ field: 'alt', text: 'Write a Description for Screen Readers.' });
    }
  }
  /** Before the assessment's save: each picture's Description as it stands, for the save to send.*/
  function beforeSave(S: QzForm) {
    S.qs.forEach(q => {
      if (q.picture && q.alt != null && window.QuizPictures) store().describe(S.cid, q.picture, q.alt);
    });
  }
  /**
   * After a quiz is read: the Descriptions this device did not have, read from the server, filled in. The form is
   * still as it opened when it was before.
   *@param now what the form holds, as its Cancel compares it
   */
  function read(S: QzForm, draw: () => void, now: () => string) {
    const missing = S.qs.some(q => q.picture && q.alt == null);
    if (!missing || !S.aid || !window.QuizPictures) return;
    store()
      .read(S.cid, S.aid)
      .then(() => {
        if (api.state() !== S) return;
        const clean = S.base === now();
        S.qs.forEach(q => {
          if (q.picture && q.alt == null) q.alt = store().description(S.cid, q.picture);
        });
        if (clean) S.base = now();
        draw();
      });
  }

  /* ── Drawing ─────────────────────────────────────────────────────────── */

  /** Add Picture, on the open question's bar while it has none.*/
  function addButton(q: QzQuestion) {
    if (!on() || q.picture || q.picOpen) return '';
    return `<button type="button" class="qz-quiet qz-pic-add" data-qpic="add" data-k="${q.k}">${PIC}Add Picture</button>`;
  }

  const fileInput = (q: QzQuestion) =>
    `<input type="file" class="qz-pic-file" data-qpic-file data-k="${q.k}" accept="${ACCEPT}" hidden tabindex="-1">`;
  const errLine = (q: QzQuestion) =>
    q.picErr ? `<p class="quiz-err" id="quiz-err-${q.k}-picture" role="alert">${esc(q.picErr)}</p>` : '';

  /** Paste, Drop or Choose a Picture.*/
  // html-safe: fixed words; the refusal through esc
  function dropZone(q: QzQuestion) {
    return (
      `<div class="qz-pic-drop" data-qpic-drop data-k="${q.k}"${q.picBusy ? ' aria-busy="true"' : ''}>` +
      `<span class="qz-pic-drop-ic">${PIC}</span><span class="qz-pic-drop-t">Paste, Drop or Choose a Picture</span>` +
      `<button type="button" class="qz-btn" data-qpic="choose" data-k="${q.k}"${q.picBusy ? ' disabled' : ''}>` +
      `${PIC}Choose Picture</button>` +
      `<button type="button" class="qz-icon" data-qpic="cancel" data-k="${q.k}" aria-label="Cancel Picture">${X}</button>` +
      fileInput(q) +
      '</div>' +
      errLine(q)
    );
  }

  /** The picture, its Description, Replace and Remove.*/
  // html-safe: the Description through esc; the picture through StudentQuizPicture.figure
  function panel(q: QzQuestion) {
    const S = api.state();
    const alt = q.alt == null ? '' : q.alt;
    const need = q.alt != null && !quizTrim(alt);
    return (
      '<div class="qz-pic">' +
      StudentQuizPicture.figure(q.picture, { aid: S.aid || '', cid: S.cid, alt: alt }) +
      '<div class="qz-pic-side"><label class="qz-fld"><span class="qz-label">Description for Screen Readers</span>' +
      `<textarea class="qz-field qz-alt" rows="2" maxlength="${store().DESCRIPTION_MAX}" data-qpic-alt data-k="${q.k}"` +
      (need ? ` aria-invalid="true" aria-describedby="qz-pic-need-${q.k}"` : '') +
      `>${esc(alt)}</textarea></label>` +
      `<span class="qz-chip is-warn qz-pic-need" id="qz-pic-need-${q.k}"${need ? '' : ' hidden'}>${I.warn}Description Needed</span>` +
      '<div class="qz-pic-btns">' +
      // Named for the picture, so a screen reader tells them from a choice's Remove.
      `<button type="button" class="qz-quiet" data-qpic="choose" data-k="${q.k}" aria-label="Replace Picture"` +
      `${q.picBusy ? ' disabled' : ''}>${PIC}Replace</button>` +
      `<button type="button" class="qz-quiet is-danger" data-qpic="remove" data-k="${q.k}" aria-label="Remove Picture">` +
      `${I.trash}Remove</button>` +
      fileInput(q) +
      '</div></div></div>' +
      errLine(q)
    );
  }

  /** Under the question's words in the open editor.*/
  function block(q: QzQuestion) {
    if (!q.picture) return on() && q.picOpen ? dropZone(q) : '';
    return window.QuizPictures ? panel(q) : '';
  }

  /** In Preview as a Student: the picture, with View Full Size.*/
  function preview(q: QzQuestion) {
    const S = api.state();
    return q.picture ? StudentQuizPicture.figure(q.picture, { aid: S.aid || '', cid: S.cid, alt: q.alt || '' }) : '';
  }

  /* ── What the teacher does ───────────────────────────────────────────── */

  const draw = (sel: string) => api.draw(sel);

  /**
   * A file chosen, pasted or dropped: made ready, held, and shown with its Description to write.
   **/
  async function take(q: QzQuestion, file: File) {
    q.picBusy = true;
    q.picErr = '';
    draw(`[data-qpic-drop][data-k="${q.k}"]`);
    const out = await QuizPictureShrink.prepare(file);
    q.picBusy = false;
    if (!out.ok) {
      q.picErr = QuizPictureShrink.WORDS[out.reason] || QuizPictureShrink.WORDS.unreadable;
      return draw(`[data-qpic="choose"][data-k="${q.k}"]`);
    }
    // A new picture needs its own words.
    q.picture = store().hold(out.blob, out.mime);
    q.alt = '';
    q.picOpen = false;
    draw(`[data-qpic-alt][data-k="${q.k}"]`);
  }

  function onClick(e: Event) {
    const t = e.target as HTMLElement | null;
    const btn = t && t.closest ? (t.closest('[data-qpic]') as HTMLButtonElement | null) : null;
    const q = btn && !btn.disabled ? qOf(btn.dataset.k || '') : null;
    if (!btn || !q) return;
    const act = btn.dataset.qpic;
    if (act === 'add') {
      q.picOpen = true;
      return draw(`[data-qpic="choose"][data-k="${q.k}"]`);
    }
    if (act === 'choose') {
      const input = document.querySelector(`[data-qpic-file][data-k="${q.k}"]`) as HTMLInputElement | null;
      return void (input && input.click());
    }
    if (act === 'cancel' || act === 'remove') {
      Object.assign(q, { picture: null, alt: null, picOpen: false, picErr: '' });
      return draw(`[data-qpic="add"][data-k="${q.k}"]`);
    }
  }

  /** The image in a paste or a drop, or null.*/
  function imageIn(dt: DataTransfer | null) {
    const files = dt ? Array.from(dt.files || []) : [];
    return files.find(f => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name)) || files[0] || null;
  }

  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    document.addEventListener('click', onClick);
    document.addEventListener('change', e => {
      const t = e.target as HTMLInputElement;
      const q = t && t.dataset && 'qpicFile' in t.dataset ? qOf(t.dataset.k || '') : null;
      const file = q && t.files && t.files[0];
      if (q && file) take(q, file);
    });
    document.addEventListener('input', e => {
      const t = e.target as HTMLTextAreaElement;
      const q = t && t.dataset && 'qpicAlt' in t.dataset ? qOf(t.dataset.k || '') : null;
      if (!q) return;
      q.alt = t.value;
      const need = !quizTrim(t.value);
      const chip = document.getElementById('qz-pic-need-' + q.k);
      if (chip) chip.hidden = !need;
      if (need) t.setAttribute('aria-invalid', 'true');
      else t.removeAttribute('aria-invalid');
    });
    // Paste a picture while the open question shows Paste, Drop or Choose a Picture.
    document.addEventListener('paste', e => {
      const S = api && api.state();
      const q = S && S.open ? qOf(S.open) : null;
      const file = q && q.picOpen && !q.picture && !q.picBusy ? imageIn(e.clipboardData) : null;
      if (!q || !file) return;
      e.preventDefault();
      take(q, file);
    });
    document.addEventListener('dragover', e => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('[data-qpic-drop]')) e.preventDefault();
    });
    document.addEventListener('drop', e => {
      const t = e.target as HTMLElement | null;
      const zone = t && t.closest ? (t.closest('[data-qpic-drop]') as HTMLElement | null) : null;
      const q = zone ? qOf(zone.dataset.k || '') : null;
      const file = q && !q.picBusy ? imageIn(e.dataTransfer) : null;
      if (!zone) return;
      e.preventDefault();
      if (q && file) take(q, file);
    });
  }

  /** Every picture on the quiz asked for as the card is drawn, so each is known, with its size, before its question
   *  opens and nothing under it jumps when it comes (s/quiz-picture.js asks for each once).*/
  function askAll(S: QzForm) {
    if (!on() || !S || !S.qs) return;
    S.qs.forEach(q => q.picture && StudentQuizPicture.ask(q.picture, S.aid || '', S.cid));
  }

  return { bind, fromSaved, toSave, stateOf, problems, beforeSave, read, addButton, block, preview, take, askAll, PIC };
})();
window.QuizCreatorPicture = QuizCreatorPicture;
