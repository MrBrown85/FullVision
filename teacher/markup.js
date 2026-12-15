// @ts-check
/* markup.js — Mark Up on the desktop (S9-F1), in the grader's work pane.
 *
 * The board "The Grader With Mark Up Built In" (Colin, Nov 29 2026): Mark Up ▾ slides a second bar
 * down under the work's bar: the Hand (teacher/grader-pan.js), Pen, Highlight, Note, Tick, Cross and
 * the Eraser, red, green or blue, Undo, Redo, and who sees the marks. The teacher draws on the pages
 * where they are, at the zoom and scroll they were reading at; the rubric, comments and Return stay
 * usable. A second press, Escape or M puts the tools away. A note's words sit beside its numbered pin.
 *
 * Marks are data over the photo, which never changes. Each change saves the page's whole set as the
 * working copy (saveMarkup); Return gives it (returnWork, through Grader.returnGrades), so a mark erased
 * before Return never reaches the student. Drawing is shared/markup-draw.js's. Behind the build switch
 * and Send Work; signed in, the marks are on the server (save_markup through the outbox).
 * window.MarkUp: sync(dialog, ctx), toggle(), open(), close(), isOpen(), onKey(e), drawSurface(…).
 */
import { esc } from '../shared/html.js';

export const MarkUp = (function () {
  'use strict';

  var D = /** @type {any} */ (window).MarkupDraw;
  /** @type {any} */ var _s = null; // the tools, while they are down
  /** @type {MuCtx | null} */ var _ctx = null; // the piece and student the pane shows: { cid, aid, sid, version }
  /** @type {any} */ var _dialog = null;

  var NOTE_MAX = typeof MARKUP_NOTE_MAX === 'number' ? MARKUP_NOTE_MAX : 500;

  function isOpen() {
    return !!_s;
  }

  // A key made once per save and sent again on a retry (saveMarkup).
  function _key() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'mk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  /**
   * @param {MuCtx | null} a
   * @param {MuCtx | null} b
   * @returns {boolean}
   */
  function _same(a, b) {
    return !!a && !!b && a.cid === b.cid && a.aid === b.aid && a.sid === b.sid && a.version === b.version;
  }

  /* ── The pane tells Mark Up what it shows ───────────────────── */

  /* After each draw of the work pane: the piece and student on screen, or null where marks can't be
     made (no pages, the first version, the class not keeping the student page's rows). Another
     student keeps the tools down with fresh pages; nowhere to mark puts them away. */
  /**
   * @param {HTMLElement | null} dialog
   * @param {MuCtx | null} ctx
   * @returns {void}
   */
  function sync(dialog, ctx) {
    _dialog = dialog;
    var was = _ctx;
    _ctx = ctx;
    _bind(dialog);
    if (!_s) return _drawTray();
    if (!ctx) return close();
    if (!_same(was, ctx)) _s = _state(ctx, _s.tool, _s.color);
    _drawTray();
  }

  /**
   * @param {MuCtx} ctx
   * @param {string} [tool]
   * @param {string} [color]
   * @returns {MuState}
   */
  function _state(ctx, tool, color) {
    return {
      cid: ctx.cid,
      aid: ctx.aid,
      sid: ctx.sid,
      version: ctx.version,
      tool: tool || 'pen',
      color: color || 'red',
      hists: {},
      revs: {},
      gens: {},
      chain: {},
      at: null, // the page last marked, which Undo and Redo act on
      pending: null, // a note being written: { fileId, x, y }
      drag: null,
      msg: '',
      edited: false,
    };
  }

  // The page's marks as Undo and Redo know them, read once from the data layer.
  /**
   * @param {string} fileId
   * @returns {MuHist}
   */
  function _hist(fileId) {
    var s = _s;
    if (!s.hists[fileId]) {
      var row = getPageMarkup(s.cid, fileId);
      s.revs[fileId] = row ? row.rev : 0;
      s.hists[fileId] = D.history(row ? row.marks : D.empty());
    }
    return s.hists[fileId];
  }

  /* ── Down and up ─────────────────────────────────────────── */

  function toggle() {
    if (_s) close();
    else open();
  }

  /* The tools come down where the teacher is: nothing on the page moves. */
  function open() {
    if (!D || !_ctx || !_dialog || !_dialog.isConnected) return false;
    var s = (_s = _state(_ctx));
    _drawTray();
    _drawSurfaces();
    // Signed in: the marks as the server has them now (another device may have marked), if none drawn meanwhile.
    if (typeof studentWorkLive === 'function' && studentWorkLive(s.cid) && typeof loadAssessmentMarkup === 'function') {
      loadAssessmentMarkup(s.cid, s.aid).then(function (read) {
        if (!read || _s !== s || s.edited) return;
        s.hists = {};
        _drawSurfaces();
      });
    }
    var pen = _dialog.querySelector('[data-mk-tool="' + s.tool + '"]');
    if (pen) pen.focus({ preventScroll: true });
    return true;
  }

  /* The tools go up. The marks are already saved, each change as it was made. */
  function close() {
    if (!_s) return;
    _s = null;
    _drawTray();
    _drawSurfaces();
    var btn = _dialog && _dialog.querySelector('[data-grader="work-markup"]');
    if (btn && _dialog.contains(document.activeElement)) btn.focus({ preventScroll: true });
  }

  /* ── The tray ────────────────────────────────────────────── */

  /**
   * @param {MuState} s
   * @returns {FvStudent | null}
   */
  function _workStudentOf(s) {
    return (
      /** @type {FvStudent[]} */ (getStudents(s.cid) || []).find(function (x) {
        return x.id === s.sid;
      }) || null
    );
  }

  /* Who sees the marks, on a chip, and the whole sentence on hover: the
     piece's Students See Your Mark Up, and whether the class holds its grades
     for a Return, decide it. */
  /**
   * @param {MuState} s
   * @returns {MuSees}
   */
  function _sees(s) {
    var st = _workStudentOf(s);
    var first = st ? displayNameFirst(st) : 'The student';
    var work = typeof getAssessmentStudentWork === 'function' ? getAssessmentStudentWork(s.cid, s.aid) : null;
    if (work && work.students_see_markup === false)
      return {
        chip: 'Not Shown',
        line: first + ' won’t see these marks. Students See Your Mark Up is off for this piece.',
      };
    var held = typeof GradeState !== 'undefined' && GradeState.holds(getReturnSettings(s.cid));
    return held
      ? { chip: 'Shown on Return', line: first + ' sees these marks and notes when you return the work.' }
      : { chip: 'Shown Right Away', line: first + ' sees these marks and notes as soon as you make them.' };
  }

  /* The tray down or up, and its buttons' states. The work pane's class
     slides it (teacher/grader.css); Mark Up's own button fills blue. */
  function _drawTray() {
    var d = _dialog;
    var work = d && d.querySelector('.grader-work');
    if (!work) return;
    var tray = work.querySelector('.grader-markup-tray');
    var s = _s;
    work.classList.toggle('is-marking', !!s);
    var scroll = work.querySelector('.grader-work-scroll');
    if (scroll) scroll.dataset.tool = s ? s.tool : '';
    var btn = d.querySelector('[data-grader="work-markup"]');
    if (btn) {
      btn.classList.toggle('is-on', !!s);
      btn.setAttribute('aria-expanded', String(!!s));
    }
    if (!s) return;
    // html-safe: built by GraderTools.trayHtml from fixed words and icons
    if (!tray.firstChild) tray.innerHTML = GraderTools.trayHtml(D);
    tray.hidden = false;
    _compact(work);
    /** @type {NodeListOf<HTMLElement>} */ (tray.querySelectorAll('[data-mk-tool]')).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mkTool === s.tool));
    });
    /** @type {NodeListOf<HTMLElement>} */ (tray.querySelectorAll('[data-mk-color]')).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mkColor === s.color));
    });
    var h = s.at ? _hist(s.at) : null;
    tray.querySelector('[data-mk="undo"]').disabled = !(h && h.canUndo());
    tray.querySelector('[data-mk="redo"]').disabled = !(h && h.canRedo());
    var sees = _sees(s);
    tray.querySelector('.markup-sees-text').textContent = sees.chip;
    tray.querySelector('.markup-sees').title = sees.line;
    var msg = tray.querySelector('.markup-msg');
    msg.textContent = s.msg || '';
    msg.hidden = !s.msg;
  }

  /* The tools' names go when the bar would not fit the pane: icons only. */
  /**
   * @param {HTMLElement} work
   * @returns {void}
   */
  function _compact(work) {
    GraderTools.fitBars(work); // and again once the frame is laid out: as the tools come down the first can read short
    if (typeof requestAnimationFrame === 'function')
      requestAnimationFrame(function () {
        GraderTools.fitBars(work);
      });
  }

  /* ── The marks on the pages ──────────────────────────────── */

  // The marks a page shows: the tools' own while they are down, else the saved working copy.
  /**
   * @param {string} cid
   * @param {string} fileId
   * @returns {MuMarks | null}
   */
  function _marksOf(cid, fileId) {
    if (_s && _s.cid === cid) return _hist(fileId).now();
    var row = typeof getPageMarkup === 'function' ? getPageMarkup(cid, fileId) : null;
    return row && row.marks ? row.marks : null;
  }

  /* One page's marks over its picture, with each note's words beside its
     pin; drawn again only when they change. `live` is a set being drawn. */
  /**
   * @param {HTMLElement} surface
   * @param {string} cid
   * @param {string} fileId
   * @param {MuMarks} [live]
   * @returns {void}
   */
  function drawSurface(surface, cid, fileId, live) {
    var img = /** @type {HTMLImageElement & MuFlagged} */ (surface && surface.querySelector('.grader-work-img'));
    if (!img || !D) return;
    if (!img._markupLoad) {
      img._markupLoad = true;
      img.addEventListener('load', function () {
        if (img.isConnected && _dialog && _dialog.contains(img)) drawSurface(surface, cid, fileId);
      });
    }
    var marks = live || _marksOf(cid, fileId);
    var s = _s;
    var pending = s && s.pending && s.pending.fileId === fileId ? s.pending : null;
    if (s && s.drag && s.drag.fileId === fileId && s.drag.erased) marks = D.without(marks, s.drag.erased);
    var has = marks && marks.marks && marks.marks.length;
    // html-safe: built by MarkupDraw.svgHtml, which escapes a note's words, and _calloutsHtml, which escapes them through esc
    var turn = _turnOf(surface);
    var html = has || pending ? D.svgHtml(marks, D.aspect(img), { pending: pending }) + _calloutsHtml(marks, turn) : '';
    var host = /** @type {MuFlagged | null} */ (surface.querySelector('.markup-layer-host'));
    if (host && host._html === html) return;
    if (host) host.remove();
    if (!html) return;
    host = document.createElement('div');
    host.className = 'markup-layer-host';
    // html-safe: see above
    host.innerHTML = html;
    host._html = html;
    img.insertAdjacentElement('afterend', host);
  }

  function _drawSurfaces() {
    if (!_dialog || !_ctx) return;
    /** @type {NodeListOf<HTMLElement>} */ (_dialog.querySelectorAll('.grader-work-surface')).forEach(function (el) {
      drawSurface(el, /** @type {MuCtx} */ (_ctx).cid, /** @type {string} */ (el.dataset.fileId));
      _drawNoteEdit(el);
    });
  }

  /* Each note's words on the page beside its pin (the board's callouts): the
     number sits on the pin and the words run toward the middle of the page.
     On a turned page they stay upright (teacher/grader.css). While the tools
     are down each has its × to take it off. */
  // html-safe: a note's words go through esc; places and numbers are ours
  /**
   * @param {MuMarks | null} marks
   * @param {number} turn
   * @returns {string}
   */
  function _calloutsHtml(marks, turn) {
    var notes = /** @type {MuNote[]} */ (D.notes(marks));
    if (!notes.length) return '';
    return (
      '<div class="markup-callouts">' +
      notes
        .map(function (n) {
          var x = Math.min(1, Math.max(0, Number(n.x) || 0));
          var y = Math.min(1, Math.max(0, Number(n.y) || 0));
          return (
            '<span class="markup-callout' +
            (_across(x, y, turn) > 0.6 ? ' is-left' : '') +
            '" style="left:' +
            Math.round(x * 10000) / 100 +
            '%;top:' +
            Math.round(y * 10000) / 100 +
            '%"><span class="markup-callout-n">' +
            n.n +
            '</span><span class="markup-callout-box"><span class="markup-callout-text">' +
            esc(n.text) +
            '</span><button type="button" class="markup-note-remove" data-mk="remove-note" data-id="' +
            esc(n.id) +
            '" aria-label="' +
            esc('Remove Note ' + n.n) +
            '" title="Remove">×</button></span></span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  // The page's turn on screen, and where a place on it falls across the screen once turned.
  /**
   * @param {HTMLElement} surface
   * @returns {number}
   */
  function _turnOf(surface) {
    var sheet = /** @type {HTMLElement | null} */ (surface.closest('.grader-work-sheet'));
    return (((Number(sheet && sheet.dataset.turn) || 0) % 360) + 360) % 360;
  }
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} t
   * @returns {number}
   */
  function _across(x, y, t) {
    return t === 90 ? 1 - y : t === 180 ? 1 - x : t === 270 ? y : x;
  }

  /* A note being written: its box at the pin, Save Note and Cancel, on the side toward the page's middle. */
  /**
   * @param {HTMLElement} surface
   * @returns {void}
   */
  function _drawNoteEdit(surface) {
    var s = _s;
    var p = s && s.pending && s.pending.fileId === surface.dataset.fileId ? s.pending : null;
    var box = /** @type {MuFlagged | null} */ (surface.querySelector('.markup-note-edit'));
    if (!p) return void (box && box.remove());
    if (box && box._at === p) return;
    if (box) box.remove();
    box = document.createElement('div');
    box.className = 'markup-note-edit' + (_across(p.x, p.y, _turnOf(surface)) > 0.6 ? ' is-left' : '');
    box.style.left = Math.round(p.x * 10000) / 100 + '%';
    box.style.top = Math.round(p.y * 10000) / 100 + '%';
    box._at = p;
    // html-safe: fixed words; NOTE_MAX is a number
    box.innerHTML =
      '<textarea class="markup-note-input" rows="3" aria-label="Note" placeholder="Write the note" maxlength="' +
      NOTE_MAX +
      '"></textarea><span class="markup-note-actions">' +
      '<button type="button" class="markup-note-btn" data-mk="note-cancel">Cancel</button>' +
      '<button type="button" class="markup-note-btn is-primary" data-mk="note-save">Save Note</button></span>';
    surface.appendChild(box);
    /** @type {HTMLElement} */ (box.querySelector('textarea')).focus({ preventScroll: true });
  }

  /* ── Changes, each saved as made ─────────────────────────── */

  /**
   * @param {string} fileId
   * @param {MuMarks} next
   * @returns {void}
   */
  function _commit(fileId, next) {
    _hist(fileId).push(next);
    _changed(fileId);
  }

  /**
   * @param {string} fileId
   * @returns {void}
   */
  function _changed(fileId) {
    var s = _s;
    s.edited = true;
    s.msg = '';
    s.at = fileId;
    _drawSurfaces();
    _drawTray();
    _save(s, fileId, _hist(fileId).now());
  }

  /**
   * @param {{ result: string }} res
   * @returns {string}
   */
  function _answerLine(res) {
    if (res.result === 'not_available') return 'Mark Up is not on for this class.';
    if (res.result === 'not_found') return 'This page is no longer handed in, so its marks can’t be saved.';
    return 'These marks couldn’t be saved. Try again.';
  }

  /* One save at a time for each page, in order, each with the rev the last
     one answered. Another save that came first (changed) wins: its marks
     are shown, and saves queued behind on the old marks are dropped. The
     grader hears of each save (fv:markup-saved), so Return is up to date. */
  /**
   * @param {MuState} s
   * @param {string} id
   * @param {MuMarks} marks
   * @returns {void}
   */
  function _save(s, id, marks) {
    var gen = s.gens[id] || 0;
    s.chain[id] = (s.chain[id] || Promise.resolve()).then(function () {
      if ((s.gens[id] || 0) !== gen) return;
      return saveMarkup(s.cid, id, marks, s.revs[id] == null ? 0 : s.revs[id], _key()).then(function (res) {
        if (!res) return;
        document.dispatchEvent(new (document.defaultView || window).Event('fv:markup-saved'));
        if (res.result === 'saved') return void (s.revs[id] = res.rev);
        if (res.result === 'changed') {
          s.revs[id] = res.rev;
          s.gens[id] = gen + 1;
        }
        // Said, and drawn again, only while these tools are the ones down.
        if (_s !== s) return;
        if (res.result === 'changed') {
          _hist(id).reset(res.marks);
          s.pending = null;
          s.msg = 'These marks were changed somewhere else. The newest are shown.';
        } else s.msg = _answerLine(res);
        _drawSurfaces();
        _drawTray();
      });
    });
  }

  /**
   * @param {boolean} [redo]
   * @returns {void}
   */
  function _undo(redo) {
    var s = _s;
    if (!s || !s.at) return;
    var h = _hist(s.at);
    if (redo ? h.redo() : h.undo()) _changed(s.at);
  }

  /** @returns {void} */
  function _saveNote() {
    var s = _s;
    var input = _dialog.querySelector('.markup-note-input');
    var text = input ? input.value.trim().slice(0, NOTE_MAX) : '';
    if (!s.pending || !text) return void (input && input.focus({ preventScroll: true }));
    var at = s.pending;
    s.pending = null;
    _commit(at.fileId, D.plus(_hist(at.fileId).now(), D.place('note', s.color, at, text)));
  }

  /** @returns {void} */
  function _cancelNote() {
    _s.pending = null;
    _drawSurfaces();
  }

  /* ── Pointer on the pages ────────────────────────────────── */

  // Where on its page a pointer is, the page laid out before it turns.
  /**
   * @param {PointerEvent} e
   * @param {HTMLElement} surface
   * @returns {MkPoint}
   */
  function _place(e, surface) {
    var r = surface.getBoundingClientRect();
    var sheet = /** @type {HTMLElement | null} */ (surface.closest('.grader-work-sheet'));
    var turn = Number((sheet && sheet.dataset.turn) || 0);
    var side = turn % 180 !== 0;
    var w = surface.offsetWidth || (side ? r.height : r.width);
    var h = surface.offsetHeight || (side ? r.width : r.height);
    return D.toPage(e.clientX, e.clientY, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: w, h: h }, turn);
  }

  /**
   * @param {HTMLElement} surface
   * @returns {number}
   */
  function _aspect(surface) {
    return D.aspect(surface.querySelector('.grader-work-img'));
  }

  /** @param {PointerEvent} e */
  function _onDown(e) {
    var s = _s;
    var t = /** @type {Element} */ (e.target);
    if (!s || (e.button != null && e.button !== 0) || t.closest('.markup-note-edit, .markup-note-remove')) return;
    var surface = /** @type {HTMLElement | null} */ (t.closest('.grader-work-surface'));
    if (!surface) return;
    var fileId = /** @type {string} */ (surface.dataset.fileId);
    var p = _place(e, surface);
    var now = _hist(fileId).now();
    e.preventDefault();
    if (s.tool === 'pen' || s.tool === 'highlight') {
      s.drag = { fileId: fileId, surface: surface, line: D.stroke(s.tool, s.color, p) };
    } else if (s.tool === 'eraser') {
      var hit = D.hitTest(now, p, _aspect(surface));
      s.drag = { fileId: fileId, surface: surface, erased: hit ? [hit] : [] };
      drawSurface(surface, s.cid, fileId);
    } else if (s.tool === 'note') {
      s.pending = { fileId: fileId, x: p.x, y: p.y };
      return _drawSurfaces();
    } else return _commit(fileId, D.plus(now, D.place(s.tool, s.color, p)));
    try {
      /** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
    } catch (err) {
      // A pointer the browser no longer knows: the drag still works.
    }
  }

  /** @param {PointerEvent} e */
  function _onMove(e) {
    var s = _s;
    var d = s && s.drag;
    if (!d) return;
    var p = _place(e, d.surface);
    var now = _hist(d.fileId).now();
    if (d.line) {
      if (D.extend(d.line, p)) drawSurface(d.surface, s.cid, d.fileId, D.plus(now, d.line));
    } else if (d.erased) {
      var hit = D.hitTest(D.without(now, d.erased), p, _aspect(d.surface));
      if (hit) {
        d.erased.push(hit);
        drawSurface(d.surface, s.cid, d.fileId);
      }
    }
  }

  function _onUp() {
    var s = _s;
    var d = s && s.drag;
    if (!d) return;
    s.drag = null;
    var now = _hist(d.fileId).now();
    if (d.line) _commit(d.fileId, D.plus(now, d.line));
    else if (d.erased && d.erased.length) _commit(d.fileId, D.without(now, d.erased));
    else drawSurface(d.surface, s.cid, d.fileId);
  }

  // A pointer the browser takes back, or a second finger landing (GraderPan): the stroke is dropped.
  function _onCancel() {
    var s = _s;
    var d = s && s.drag;
    if (!d) return;
    s.drag = null;
    drawSurface(d.surface, s.cid, d.fileId);
  }

  /* The pane and the tray are drawn once a dialog: their listeners too. */
  /**
   * @param {HTMLElement | null} dialog
   * @returns {void}
   */
  function _bind(dialog) {
    var work = /** @type {MuFlagged | null} */ (dialog && dialog.querySelector('.grader-work'));
    if (!work || work._markupBound) return;
    work._markupBound = true;
    var scroll = /** @type {HTMLElement} */ (work.querySelector('.grader-work-scroll'));
    scroll.addEventListener('pointerdown', _onDown);
    scroll.addEventListener('pointermove', _onMove);
    scroll.addEventListener('pointerup', _onUp);
    scroll.addEventListener('pointercancel', _onCancel);
    work.addEventListener('click', _onClick);
  }

  /* ── Buttons and keys ────────────────────────────────────── */

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var s = _s;
    var b = s && /** @type {Element} */ (e.target).closest('button');
    if (!b || b.disabled || !b.closest('.grader-markup-tray, .grader-work-scroll')) return;
    if (b.dataset.mkTool) {
      s.tool = b.dataset.mkTool;
      if (s.tool !== 'note') s.pending = null;
      _drawSurfaces();
      return _drawTray();
    }
    if (b.dataset.mkColor) {
      s.color = b.dataset.mkColor;
      return _drawTray();
    }
    var what = b.dataset.mk;
    if (what === 'undo' || what === 'redo') _undo(what === 'redo');
    else if (what === 'note-save') _saveNote();
    else if (what === 'note-cancel') _cancelNote();
    else if (what === 'remove-note') {
      var surface = b.closest('.grader-work-surface');
      if (surface) _commit(surface.dataset.fileId, D.without(_hist(surface.dataset.fileId).now(), [b.dataset.id]));
    }
  }

  /* The grader's keys hand Mark Up its own first: in a note, Enter saves it
     and Escape drops it; M puts the tools down or up; ⌘Z and ⌘⇧Z (or ⌘Y)
     undo and redo a mark while they are down. True when the key was used. */
  /**
   * @param {KeyboardEvent} e
   * @returns {boolean}
   */
  function onKey(e) {
    var t = /** @type {HTMLElement | null} */ (e.target);
    var mod = e.metaKey || e.ctrlKey;
    if (_s && t && t.classList && t.classList.contains('markup-note-input')) {
      if (e.key === 'Escape') _cancelNote();
      else if (e.key === 'Enter' && !e.shiftKey) _saveNote();
      else return false;
      e.preventDefault();
      return true;
    }
    if (GraderTools.typing(t)) return false;
    if ((e.key === 'm' || e.key === 'M') && !mod && !e.altKey) {
      if (!_dialog || !_dialog.isConnected || !_dialog.querySelector('[data-grader="work-markup"]')) return false;
      e.preventDefault();
      toggle();
      return true;
    }
    if (!_s || !mod) return false;
    var k = String(e.key).toLowerCase();
    if (k !== 'z' && k !== 'y') return false;
    e.preventDefault();
    _undo(k === 'y' || e.shiftKey);
    return true;
  }

  return {
    sync: sync,
    toggle: toggle,
    open: open,
    close: close,
    isOpen: isOpen,
    onKey: onKey,
    drawSurface: drawSurface,
    refit: _drawTray, // the pane resized: the tools' names fit again, or drop to icons
  };
})();

window.MarkUp = MarkUp; // bridge until the classic files that read it import it
