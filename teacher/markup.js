// @ts-check
/* markup.js — Mark Up on the desktop (S9-F1), in the grader's work pane.
 *
 * The board "The Grader With Mark Up Built In" (Colin, Nov 29 2026): Mark Up
 * ▾ on the work pane's floating bar slides a second bar down under it, with
 * Pen, Highlight, Note, Tick, Cross and the Eraser, red, green or blue, Undo
 * and Redo, and who sees the marks. The teacher draws on the pages right
 * where they are, at the zoom and scroll they were reading at; nothing
 * jumps, and the rubric, comments and Return stay usable. A second press,
 * Escape or M puts the tools away. Each note's words sit on the page beside
 * its numbered pin.
 *
 * Marks are data over the photo; the stored photo never changes. Each change
 * saves that page's whole set as the teacher's working copy (saveMarkup in
 * shared/data.js, "Mark Up"). The copy the student was given is the data
 * layer's: Return gives the working marks (returnWork, through
 * Grader.returnGrades), so a mark erased before Return never reaches the
 * student. Drawing and hit-testing are shared/markup-draw.js's, which the
 * phone uses too.
 *
 * Behind the build switch and Send Work. Demo Mode keeps the marks on the
 * device; a signed-in class keeps them on the server (save_markup through the
 * outbox), and Mark Up reads the piece's marks again as its tools come down.
 *
 * window.MarkUp: sync(dialog, ctx) after each draw of the pane, toggle(),
 * open(), close(), isOpen(), onKey(e), drawSurface(surface, cid, fileId).
 */
/** @type {any} */ (window).MarkUp = (function () {
  'use strict';

  var D = /** @type {any} */ (window).MarkupDraw;
  /** @type {any} */ var _s = null; // the tools, while they are down
  /** @type {any} */ var _ctx = null; // the piece and student the pane shows: { cid, aid, sid, version }
  /** @type {any} */ var _dialog = null;

  var TOOL_NAMES = { pen: 'Pen', highlight: 'Highlight', note: 'Note', tick: 'Tick', cross: 'Cross', eraser: 'Eraser' };
  var COLOR_NAMES = { red: 'Red', green: 'Green', blue: 'Blue' };
  var NOTE_MAX = typeof MARKUP_NOTE_MAX === 'number' ? MARKUP_NOTE_MAX : 500;

  // The board's line icons, drawn in the button's own colour.
  var ICONS = {
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    highlight:
      '<path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    tick: '<path d="M20 6L9 17l-5-5"/>',
    cross: '<path d="M18 6L6 18M6 6l12 12"/>',
    eraser: '<path d="M20 20H8l-5-5a2 2 0 0 1 0-2.8l9-9a2 2 0 0 1 2.8 0l6 6a2 2 0 0 1 0 2.8L13 20"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  };
  function _icon(name, size) {
    return (
      '<svg viewBox="0 0 24 24" width="' +
      size +
      '" height="' +
      size +
      '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      ICONS[name] +
      '</svg>'
    );
  }

  function isOpen() {
    return !!_s;
  }

  function _student(cid, sid) {
    return (
      (getStudents(cid) || []).find(function (x) {
        return x.id === sid;
      }) || null
    );
  }

  // A key made once per save and sent again on a retry (saveMarkup).
  function _key() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'mk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function _same(a, b) {
    return !!a && !!b && a.cid === b.cid && a.aid === b.aid && a.sid === b.sid && a.version === b.version;
  }

  /* ── The pane tells Mark Up what it shows ───────────────────── */

  /* After each draw of the work pane: the piece and student on screen, or
     null where marks can't be made (no pages, the first version, the class
     not keeping the student page's rows). Another student keeps the tools
     down with fresh pages; nowhere to mark puts them away. */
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
    // A signed-in class: the piece's marks as the server has them now (another
    // device may have marked a page). Used only if nothing was drawn meanwhile.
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

  // html-safe: fixed words, icons and tool names
  function _trayHtml() {
    var tools = D.TOOLS.map(function (t) {
      return (
        '<button type="button" class="seg-btn markup-tool" data-mk-tool="' +
        t +
        '" title="' +
        TOOL_NAMES[t] +
        '" aria-label="' +
        TOOL_NAMES[t] +
        '" aria-pressed="false">' +
        _icon(t, 14) +
        '<span class="markup-tool-name">' +
        TOOL_NAMES[t] +
        '</span></button>'
      );
    }).join('');
    var colors = Object.keys(D.COLORS)
      .map(function (c) {
        return (
          '<button type="button" class="markup-color markup-color-' +
          c +
          '" data-mk-color="' +
          c +
          '" aria-label="' +
          COLOR_NAMES[c] +
          '" title="' +
          COLOR_NAMES[c] +
          '" aria-pressed="false"><i></i></button>'
        );
      })
      .join('');
    return (
      '<div class="seg markup-tools" role="group" aria-label="Tool">' +
      tools +
      '</div><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<span class="markup-colors" role="group" aria-label="Colour">' +
      colors +
      '</span><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<button type="button" class="grader-bar-btn" data-mk="undo" aria-label="Undo" title="Undo">' +
      _icon('undo', 16) +
      '</button><button type="button" class="grader-bar-btn" data-mk="redo" aria-label="Redo" title="Redo">' +
      _icon('redo', 16) +
      '</button><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<span class="grader-chip markup-sees">' +
      _icon('eye', 12) +
      '<span class="markup-sees-text"></span></span>' +
      '<span class="grader-chip markup-msg" role="status" hidden></span>'
    );
  }

  /* Who sees the marks, on a chip, and the whole sentence on hover: the
     piece's Students See Your Mark Up, and whether the class holds its grades
     for a Return, decide it. */
  function _sees(s) {
    var st = _student(s.cid, s.sid);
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
    // html-safe: built by _trayHtml from fixed words and icons
    if (!tray.firstChild) tray.innerHTML = _trayHtml();
    tray.hidden = false;
    _compact(work, tray);
    tray.querySelectorAll('[data-mk-tool]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mkTool === s.tool));
    });
    tray.querySelectorAll('[data-mk-color]').forEach(function (b) {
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
  function _compact(work, tray) {
    tray.classList.remove('is-compact');
    if (tray.scrollWidth > work.clientWidth - 24) tray.classList.add('is-compact');
  }

  /* ── The marks on the pages ──────────────────────────────── */

  // The marks a page shows: the tools' own while they are down, else the saved working copy.
  function _marksOf(cid, fileId) {
    if (_s && _s.cid === cid) return _hist(fileId).now();
    var row = typeof getPageMarkup === 'function' ? getPageMarkup(cid, fileId) : null;
    return row && row.marks ? row.marks : null;
  }

  /* One page's marks over its picture, with each note's words beside its
     pin; drawn again only when they change. `live` is a set being drawn. */
  function drawSurface(surface, cid, fileId, live) {
    var img = surface && surface.querySelector('.grader-work-img');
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
    var html = has || pending ? D.svgHtml(marks, D.aspect(img), { pending: pending }) + _calloutsHtml(marks) : '';
    var host = surface.querySelector('.markup-layer-host');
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
    _dialog.querySelectorAll('.grader-work-surface').forEach(function (el) {
      drawSurface(el, _ctx.cid, el.dataset.fileId);
      _drawNoteEdit(el);
    });
  }

  /* Each note's words on the page beside its pin (the board's callouts): the
     number sits on the pin and the words run toward the middle of the page.
     On a turned page they stay upright (teacher/grader.css). While the tools
     are down each has its × to take it off. */
  // html-safe: a note's words go through esc; places and numbers are ours
  function _calloutsHtml(marks) {
    var notes = D.notes(marks);
    if (!notes.length) return '';
    return (
      '<div class="markup-callouts">' +
      notes
        .map(function (n) {
          var x = Math.min(1, Math.max(0, Number(n.x) || 0));
          var y = Math.min(1, Math.max(0, Number(n.y) || 0));
          return (
            '<span class="markup-callout' +
            (x > 0.6 ? ' is-left' : '') +
            '" style="left:' +
            Math.round(x * 10000) / 100 +
            '%;top:' +
            Math.round(y * 10000) / 100 +
            '%"><span class="markup-callout-box"><span class="markup-callout-n">' +
            n.n +
            '</span><span class="markup-callout-text">' +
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

  /* A note being written: its box at the pin, Save Note and Cancel. */
  // html-safe: fixed words; numbers are ours
  function _drawNoteEdit(surface) {
    var s = _s;
    var p = s && s.pending && s.pending.fileId === surface.dataset.fileId ? s.pending : null;
    var box = surface.querySelector('.markup-note-edit');
    if (!p) return void (box && box.remove());
    if (box && box._at === p) return;
    if (box) box.remove();
    box = document.createElement('div');
    box.className = 'markup-note-edit' + (p.x > 0.6 ? ' is-left' : '');
    box.style.left = Math.round(p.x * 10000) / 100 + '%';
    box.style.top = Math.round(p.y * 10000) / 100 + '%';
    box._at = p;
    box.innerHTML =
      '<textarea class="markup-note-input" rows="3" aria-label="Note" placeholder="Write the note" maxlength="' +
      NOTE_MAX +
      '"></textarea><span class="markup-note-actions">' +
      '<button type="button" class="markup-note-btn" data-mk="note-cancel">Cancel</button>' +
      '<button type="button" class="markup-note-btn is-primary" data-mk="note-save">Save Note</button></span>';
    surface.appendChild(box);
    box.querySelector('textarea').focus({ preventScroll: true });
  }

  /* ── Changes, each saved as made ─────────────────────────── */

  function _commit(fileId, next) {
    _hist(fileId).push(next);
    _changed(fileId);
  }

  function _changed(fileId) {
    var s = _s;
    s.edited = true;
    s.msg = '';
    s.at = fileId;
    _drawSurfaces();
    _drawTray();
    _save(s, fileId, _hist(fileId).now());
  }

  function _answerLine(res) {
    if (res.result === 'not_available') return 'Mark Up is not on for this class.';
    if (res.result === 'not_found') return 'This page is no longer handed in, so its marks can’t be saved.';
    return 'These marks couldn’t be saved. Try again.';
  }

  /* One save at a time for each page, in order, each with the rev the last
     one answered. Another save that came first (changed) wins: its marks
     are shown, and saves queued behind on the old marks are dropped. The
     grader hears of each save (fv:markup-saved), so Return is up to date. */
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

  function _undo(redo) {
    var s = _s;
    if (!s || !s.at) return;
    var h = _hist(s.at);
    if (redo ? h.redo() : h.undo()) _changed(s.at);
  }

  function _saveNote() {
    var s = _s;
    var input = _dialog.querySelector('.markup-note-input');
    var text = input ? input.value.trim().slice(0, NOTE_MAX) : '';
    if (!s.pending || !text) return void (input && input.focus({ preventScroll: true }));
    var at = s.pending;
    s.pending = null;
    _commit(at.fileId, D.plus(_hist(at.fileId).now(), D.place('note', s.color, at, text)));
  }

  function _cancelNote() {
    _s.pending = null;
    _drawSurfaces();
  }

  /* ── Pointer on the pages ────────────────────────────────── */

  // Where on its page a pointer is, the page laid out before it turns.
  function _place(e, surface) {
    var r = surface.getBoundingClientRect();
    var sheet = surface.closest('.grader-work-sheet');
    var turn = Number((sheet && sheet.dataset.turn) || 0);
    var side = turn % 180 !== 0;
    var w = surface.offsetWidth || (side ? r.height : r.width);
    var h = surface.offsetHeight || (side ? r.width : r.height);
    return D.toPage(e.clientX, e.clientY, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: w, h: h }, turn);
  }

  function _aspect(surface) {
    return D.aspect(surface.querySelector('.grader-work-img'));
  }

  function _onDown(e) {
    var s = _s;
    var t = e.target;
    if (!s || (e.button != null && e.button !== 0) || t.closest('.markup-note-edit, .markup-note-remove')) return;
    var surface = t.closest('.grader-work-surface');
    if (!surface) return;
    var fileId = surface.dataset.fileId;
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
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      // A pointer the browser no longer knows: the drag still works.
    }
  }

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

  /* The pane and the tray are drawn once a dialog: their listeners too. */
  function _bind(dialog) {
    var work = dialog && dialog.querySelector('.grader-work');
    if (!work || work._markupBound) return;
    work._markupBound = true;
    var scroll = work.querySelector('.grader-work-scroll');
    scroll.addEventListener('pointerdown', _onDown);
    scroll.addEventListener('pointermove', _onMove);
    scroll.addEventListener('pointerup', _onUp);
    scroll.addEventListener('pointercancel', _onUp);
    work.addEventListener('click', _onClick);
  }

  /* ── Buttons and keys ────────────────────────────────────── */

  function _onClick(e) {
    var s = _s;
    var b = s && e.target.closest('button');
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

  function _typing(t) {
    return !!t && (t.isContentEditable || /^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName || ''));
  }

  /* The grader's keys hand Mark Up its own first: in a note, Enter saves it
     and Escape drops it; M puts the tools down or up; ⌘Z and ⌘⇧Z (or ⌘Y)
     undo and redo a mark while they are down. True when the key was used. */
  function onKey(e) {
    var t = e.target;
    var mod = e.metaKey || e.ctrlKey;
    if (_s && t && t.classList && t.classList.contains('markup-note-input')) {
      if (e.key === 'Escape') _cancelNote();
      else if (e.key === 'Enter' && !e.shiftKey) _saveNote();
      else return false;
      e.preventDefault();
      return true;
    }
    if (_typing(t)) return false;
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
  };
})();
