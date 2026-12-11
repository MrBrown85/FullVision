// @ts-check
/* A picture on a quiz question, shown (Quiz Answers Board, Stage 4, slice T6; board Types2): under the question's
   words, with View Full Size, on the student page, in Preview as a Student, in the Quiz Creator's preview, in the
   quiz's card and on Class Results. Its Description for Screen Readers is the picture's alt text.

   Where a picture comes from is the page's own `source` (pid, aid, cid) → Promise of { url, description } or null:
   on the student page the student-submit edge function's quiz-picture route (a link for 10 minutes, fetched and shown
   from a blob: address), on the teacher's pages shared/data-quiz-pictures.js. A picture is asked for once a page and
   filled into every <img> that names it when it comes, so a redraw does not ask again.

   View Full Size opens the picture alone over the page, a dialog with Close; Escape, Close or a press outside the
   picture closes it and the focus goes back to the button that opened it. It fades in (Reduce Motion keeps the fade).
   Text reaches the HTML only through esc. */
import { esc, icon16 } from '../shared/html.js';

export const StudentQuizPicture = (function () {
  'use strict';

  // The board's 16 px line icons, hidden from screen readers (shared/html.js icon16).
  const ICONS = {
    zoom: icon16('<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9"/>'),
    close: icon16('<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>'),
    picture: icon16(
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.5" cy="6" r="1.25"/><path d="M14.5 11l-4-4-6.5 6.5"/>',
    ),
  };
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  /** pid → what is known of it once asked. @type {Record<string, { url: string, description: string } | null>} */
  const known = {};
  /** @type {Record<string, Promise<void> | undefined>} */
  const asking = {};
  /** pid → when it last could not be shown: asked again on a drawing 30 s later. @type {Record<string, number>} */
  const failed = {};
  const NONE = "The picture can't be shown.";
  /** @type {((pid: string, aid: string, cid: string) => Promise<{ url: string, description: string } | null>) | null} */
  let source = null;
  /** @type {HTMLElement | null} */
  let opener = null;
  /** pid → its size once shown, so a drawing again keeps its room while it is decoded and nothing under it jumps.
   *  @type {Record<string, [number, number]>} */
  const sizes = {};
  document.addEventListener(
    'load',
    e => {
      const img = /** @type {HTMLImageElement} */ (e.target);
      const pid = img && img.getAttribute && img.getAttribute('data-pic-img');
      if (pid && img.naturalWidth && img.naturalHeight) sizes[pid] = [img.naturalWidth, img.naturalHeight];
    },
    true,
  );

  /** A question's picture as a reply sends it: a version-4 UUID (the student's route puts it on the question, the
   *  teacher's quiz in the body), or null. @param {any} raw */
  function from(raw) {
    const pid = raw && (raw.picture || (raw.body && raw.body.picture));
    return typeof pid === 'string' && V4.test(pid.toLowerCase()) ? pid.toLowerCase() : null;
  }

  /** Where this page's pictures come from. @param {typeof source} fn */
  function setSource(fn) {
    source = fn;
  }

  /** Every <img> naming the picture, filled; one that cannot be shown says so in words. @param {string} pid */
  function fill(pid) {
    const k = known[pid];
    if (!k) return failed[pid] ? cannot(pid) : undefined;
    // One that could not be shown before, and now can (asked again 30 s on): drawn again, its small one shown.
    document.querySelectorAll('.sp-quiz-pic.is-none[data-pic="' + pid + '"]').forEach(box => redraw(box, pid));
    document.querySelectorAll('img[data-pic-img="' + pid + '"]').forEach(el => {
      const img = /** @type {HTMLImageElement} */ (el);
      if (sizes[pid] && !img.hasAttribute('width')) {
        img.width = sizes[pid][0];
        img.height = sizes[pid][1];
      }
      if (img.getAttribute('src') !== k.url) img.src = k.url;
      if (!img.dataset.picAlt) img.alt = k.description;
      const box = img.closest('.sp-quiz-pic');
      if (box) box.removeAttribute('aria-busy');
      const small = /** @type {HTMLElement | null} */ (img.closest('.sp-quiz-pic-thumb'));
      if (small) small.hidden = false;
    });
  }

  /** A box that said the picture cannot be shown, drawn as the picture, as its drawing asked (its words, View Full
   *  Size or not). @param {Element} box @param {string} pid */
  function redraw(box, pid) {
    const k = /** @type {{ url: string, description: string }} */ (known[pid]);
    const d = /** @type {HTMLElement} */ (box).dataset;
    const img = document.createElement('img');
    img.className = 'sp-quiz-pic-img';
    img.setAttribute('data-pic-img', pid);
    img.src = k.url;
    img.alt = d.picAltText != null ? d.picAltText : k.description;
    if (d.picAltText != null) img.setAttribute('data-pic-alt', '1');
    const parts = /** @type {Node[]} */ ([img]);
    if (!('picNozoom' in d)) {
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.className = 'sp-quiz-pic-zoom';
      zoom.setAttribute('data-pic-zoom', pid);
      zoom.setAttribute('aria-label', 'View Full Size');
      zoom.append(icon('M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9'));
      parts.push(zoom);
    }
    box.replaceChildren(...parts);
    box.classList.remove('is-none');
  }

  /** The picture cannot be shown: its box says so in words, with no View Full Size; a small one goes. @param {string} pid */
  function cannot(pid) {
    document.querySelectorAll('img[data-pic-img="' + pid + '"]').forEach(img => {
      const small = /** @type {HTMLElement | null} */ (img.closest('.sp-quiz-pic-thumb'));
      if (small) {
        small.hidden = true;
        return;
      }
      const box = /** @type {HTMLElement | null} */ (img.closest('.sp-quiz-pic'));
      if (!box) return;
      // What its drawing asked, kept for when it can be shown again.
      if (img.getAttribute('data-pic-alt')) box.dataset.picAltText = img.getAttribute('alt') || '';
      if (!box.querySelector('[data-pic-zoom]')) box.dataset.picNozoom = '';
      const words = document.createElement('p');
      words.className = 'sp-quiz-pic-none';
      words.textContent = NONE;
      box.replaceChildren(words);
      box.classList.add('is-none');
      box.removeAttribute('aria-busy');
    });
  }

  /** Its size, read once from a copy decoded off the page, so the picture keeps its room from the first frame it is
   *  drawn in. Never fails: a picture that will not decode is shown or not as before. @param {string} pid @param {string} url */
  function measure(pid, url) {
    if (sizes[pid] || typeof Image !== 'function') return Promise.resolve();
    const im = new Image();
    im.src = url;
    const keep = () => {
      if (im.naturalWidth && im.naturalHeight) sizes[pid] = [im.naturalWidth, im.naturalHeight];
    };
    if (typeof im.decode !== 'function') return Promise.resolve();
    // Never held up for long: past a second it is shown as it comes, as before.
    return Promise.race([im.decode().then(keep, () => {}), new Promise(done => setTimeout(done, 1000))]);
  }

  /** Asked once a page; one that could not be shown is asked again on a drawing 30 s later. @param {string} pid
   * @param {string} aid @param {string} cid */
  function ask(pid, aid, cid) {
    if (known[pid] || asking[pid] || !source || Date.now() - (failed[pid] || 0) < 30000) return;
    asking[pid] = Promise.resolve(source(pid, aid, cid))
      .then(null, () => null)
      .then(got => (got && got.url ? measure(pid, got.url).then(() => got) : got))
      .then(got => {
        if (got && got.url) {
          known[pid] = { url: got.url, description: String(got.description || '') };
          delete failed[pid];
        } else failed[pid] = Date.now();
        fill(pid);
      })
      .then(() => {
        delete asking[pid];
      });
  }

  /** The pictures a quiz's questions name. @param {any} quiz a reply or a view, with its questions @returns {string[]} */
  function namedIn(quiz) {
    return /** @type {string[]} */ (((quiz && quiz.questions) || []).map(from).filter(Boolean));
  }
  /** pid → waited for once by ready, so its quiz is drawn after that however it went. @type {Record<string, true>} */
  const waited = {};

  /** Every picture a quiz's questions name, asked for; settles once each is here with its size, or cannot be shown, or
   *  after 1.5 s, whichever is first. The student's page draws the quiz then, so a picture keeps its room from the
   *  first frame it is drawn in and nothing under it moves when it comes. Never fails; true when it waited for one.
   *  @param {any} quiz @param {string} aid @returns {Promise<boolean>} */
  function ready(quiz, aid) {
    const pids = namedIn(quiz).filter(pid => !known[pid]);
    pids.forEach(pid => ask(pid, aid, ''));
    /** @type {any} */
    let timer = 0;
    const late = new Promise(done => (timer = setTimeout(done, 1500)));
    return Promise.race([Promise.all(pids.map(pid => asking[pid])), late]).then(() => {
      clearTimeout(timer);
      pids.forEach(pid => (waited[pid] = true));
      return pids.length > 0;
    });
  }
  /** Whether a quiz's pictures are still on their way, so its page waits (ready) to draw it. @param {any} quiz */
  function waiting(quiz) {
    return namedIn(quiz).some(pid => !known[pid] && !failed[pid] && !waited[pid]);
  }

  /**
   * The picture under a question's words. opts: aid and cid (where it is from), alt (the teacher's words as typed, in
   * the Quiz Creator), zoom (View Full Size, on unless false), small (a thumbnail, in the card and Class Results).
   * @param {string | null} pid @param {{ aid?: string, cid?: string, alt?: string, zoom?: boolean, small?: boolean }} [opts]
   */
  // html-safe: the description through esc; the id is a checked UUID and the address a blob: or the app's own
  function figure(pid, opts) {
    if (!pid) return '';
    const o = opts || {};
    const k = known[pid];
    ask(pid, o.aid || '', o.cid || '');
    if (!k && failed[pid])
      return (
        `<figure class="sp-quiz-pic is-none" data-pic="${pid}"` +
        (o.alt != null ? ` data-pic-alt-text="${esc(o.alt)}"` : '') +
        (o.zoom === false ? ' data-pic-nozoom' : '') +
        `><p class="sp-quiz-pic-none">${NONE}</p></figure>`
      );
    const alt = o.alt != null ? o.alt : k ? k.description : '';
    const img =
      `<img class="sp-quiz-pic-img" data-pic-img="${pid}" alt="${esc(alt)}"` +
      (o.alt != null ? ' data-pic-alt="1"' : '') +
      (k ? ` src="${esc(k.url)}"` : '') +
      (k && sizes[pid] ? ` width="${sizes[pid][0]}" height="${sizes[pid][1]}"` : '') +
      '>';
    const zoom =
      o.zoom === false
        ? ''
        : `<button type="button" class="sp-quiz-pic-zoom" data-pic-zoom="${pid}" aria-label="View Full Size">${ICONS.zoom}</button>`;
    return (
      `<figure class="sp-quiz-pic${o.small ? ' is-small' : ''}" data-pic="${pid}"${k ? '' : ' aria-busy="true"'}>` +
      img +
      zoom +
      '</figure>'
    );
  }

  /**
   * A small picture beside a question's words in a row that is itself a button (Class Results): phrasing content, no
   * View Full Size of its own, and no alt text (the row's own name says it has a picture).
   * @param {string | null} pid @param {{ aid?: string, cid?: string }} [opts]
   */
  function thumb(pid, opts) {
    if (!pid) return '';
    const o = opts || {};
    const k = known[pid];
    ask(pid, o.aid || '', o.cid || '');
    // One that cannot be shown is left out (hidden), and shown if it comes on a later ask.
    return (
      `<span class="sp-quiz-pic-thumb"${!k && failed[pid] ? ' hidden' : ''}><img class="sp-quiz-pic-img" data-pic-img="${pid}" data-pic-alt="1" alt=""` +
      (k ? ` src="${esc(k.url)}"` : '') +
      '></span>'
    );
  }

  /**
   * A question's card with its picture put just under its words: every kind's card starts with its words in an
   * element of class sp-q (s/question-kinds.js and the kinds' own files), whose text is escaped, so the picture goes
   * after the first tag that closes it. A card with no picture is as it was.
   * @param {string} html @param {string | null} pid @param {{ aid?: string, cid?: string }} [opts]
   */
  function under(html, pid, opts) {
    if (!pid) return html;
    const m = /<(label|div) class="sp-q"[^>]*>/.exec(html);
    const end = m ? html.indexOf('</' + m[1] + '>', m.index) : -1;
    if (!m || end < 0) return figure(pid, opts) + html;
    const at = end + m[1].length + 3;
    return html.slice(0, at) + figure(pid, opts) + html.slice(at);
  }

  /* ── View Full Size ──────────────────────────────────────────────────── */

  /** @param {HTMLElement} btn */
  function zoom(btn) {
    const pid = btn.dataset.picZoom || '';
    const k = known[pid];
    if (!k) return;
    close();
    opener = btn;
    const from = /** @type {HTMLImageElement | null} */ (document.querySelector('img[data-pic-img="' + pid + '"]'));
    const box = document.createElement('div');
    box.className = 'sp-quiz-big';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Picture, Full Size');
    const shut = document.createElement('button');
    shut.type = 'button';
    shut.className = 'sp-quiz-big-close';
    shut.setAttribute('data-pic-close', '');
    shut.append(closeIcon(), 'Close');
    box.append(shut, document.createElement('img'));
    const img = /** @type {HTMLImageElement} */ (box.querySelector('img'));
    img.className = 'sp-quiz-big-img';
    img.src = k.url;
    img.alt = from ? from.alt : k.description;
    document.body.appendChild(box);
    /** @type {HTMLElement} */ (box.querySelector('[data-pic-close]')).focus();
  }

  /** Close's icon, made as elements. */
  function closeIcon() {
    return icon('M3.5 3.5l9 9M12.5 3.5l-9 9');
  }
  /** A 16 px line icon made as elements, hidden from screen readers. @param {string} d its path */
  function icon(d) {
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    const set = { 'aria-hidden': 'true', focusable: 'false', width: '16', height: '16', viewBox: '0 0 16 16' };
    Object.entries(set).forEach(([k, v]) => icon.setAttribute(k, v));
    const path = document.createElementNS(ns, 'path');
    const line = { d: d, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5' };
    Object.entries(line).forEach(([k, v]) => path.setAttribute(k, v));
    path.setAttribute('stroke-linecap', 'round');
    icon.appendChild(path);
    return icon;
  }

  function close() {
    const box = document.querySelector('.sp-quiz-big');
    if (!box) return;
    box.remove();
    const back = opener;
    opener = null;
    if (back && back.isConnected) back.focus();
  }

  document.addEventListener('click', e => {
    const t = /** @type {HTMLElement | null} */ (e.target);
    if (!t || !t.closest) return;
    const btn = /** @type {HTMLElement | null} */ (t.closest('[data-pic-zoom]'));
    if (btn) {
      e.preventDefault();
      return zoom(btn);
    }
    if (t.closest('[data-pic-close]') || (t.closest('.sp-quiz-big') && !t.closest('.sp-quiz-big-img'))) close();
  });
  document.addEventListener('keydown', e => {
    if (!document.querySelector('.sp-quiz-big')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      // Close is the one thing to reach while it is open.
      e.preventDefault();
      const c = /** @type {HTMLElement | null} */ (document.querySelector('.sp-quiz-big [data-pic-close]'));
      if (c) c.focus();
    }
  });

  /* Demo Mode's sample picture, a file of the app's own: a bar graph of the two trays of the bean plant trial. */
  const SAMPLE = {
    id: 'e3b1f6c2-5d4a-4f8e-9a71-2c6d8b0f4a13',
    url: '/assets/sample-quiz/bean-trial.svg',
    description:
      'Bar graph of the bean plants after three weeks: Tray A, by the window, 12 cm tall; Tray B, in a dark corner, 7 cm tall.',
  };
  /** The quiz-picture route as Demo Mode's student page answers it: the sample, or not found. @param {any} body */
  function demo(body) {
    return body && body.picture_id === SAMPLE.id
      ? { ok: true, url: SAMPLE.url, description: SAMPLE.description, mime: 'image/svg+xml' }
      : { ok: false, error: 'not_found' };
  }

  /**
   * What the quiz-picture route answered, made something to show: the file fetched from its 10-minute link and shown
   * from a blob: address, with its Description; null when it could not be.
   * @param {any} res
   */
  function fromRoute(res) {
    if (!res || res.ok !== true || typeof res.url !== 'string') return Promise.resolve(null);
    return fetch(res.url, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(r => (r.ok ? r.blob() : null))
      .then(b => (b ? { url: URL.createObjectURL(b), description: String(res.description || '') } : null))
      .then(null, () => null);
  }

  return {
    ICONS,
    NONE,
    failed,
    from,
    setSource,
    figure,
    thumb,
    under,
    ask,
    ready,
    waiting,
    fill,
    close,
    known,
    SAMPLE,
    demo,
    fromRoute,
  };
})();

window.StudentQuizPicture = StudentQuizPicture; // bridge until the classic files that read it import it
