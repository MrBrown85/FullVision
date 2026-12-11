// @ts-check
/* grader-transcript.js — the Transcript panel in the recording's work card (A10b; boards 38, 39, 40, 15).
   Behind the build flag `recordings`, like the grader it sits in. It hooks into A5's grader with three
   one-line calls: `mount` when the pane is painted (grader-audio-play.js paintAll), `time` when the playhead
   moves (paintTime), `pins` when the comments are painted (grader-audio-comments.js paint). The panel adds
   its own section under the comments, closed until the teacher opens it (kept on this device).

   Which transcript shows: the students' when they sent one, else the teacher's own; with both, the teacher
   picks. Making one runs on this device only (teacher/grader-transcript-run.js); the finished text is the one
   thing saved, for the teacher. The line being spoken is lit by class so the panel's markup is not redrawn
   as it plays; the panel scrolls inside itself, never the page. Clicking a line plays from it; Comment on
   These Words moves the playhead to the line and opens A5's own comment. The language follows what the
   class records (nothing yet, so English) and the teacher's choice per class, kept on this device. */
export const GraderTranscript = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderTranscriptModel;
  var H = window.GraderTranscriptHtml;
  var R = window.GraderTranscriptRun;
  var RM = window.RecordingModel;
  var OPEN = 'fv-rec-transcript-open';
  var LANG = 'fv-rec-lang-';
  var USER_SCROLL_MS = 3000;
  /** The teacher's own made this session, by submission: the live store may answer the students' first. @type {Record<string, any>} */
  var mineNow = {};
  /** The one transcript being made on this device: { key, p, mb, error }. @type {any} */
  var making = null;

  /** @param {any} s */
  function baseKey(s) {
    return [s.cid, s.aid, s.sid].join('|');
  }

  /** The teacher's transcript from Demo Mode's store, which keeps both. @param {any} s */
  function storedMine(s) {
    try {
      if (typeof _isDemoSession !== 'function' || !_isDemoSession()) return null;
      var v = JSON.parse(G.read('gb-student-recordings-' + s.cid) || 'null');
      var it = ((v && v.items) || []).filter((/** @type {any} */ i) => i.aid === s.aid && i.sid === s.sid)[0];
      return (it && it.transcript) || null;
    } catch (e) {
      return null;
    }
  }

  /** Both transcripts as they stand. @param {any} s */
  function load(s) {
    var any = window.RecordingData.transcript(s.cid, s.aid, s.sid);
    var students = (s.rec && s.rec.transcript) || (any && any.by === 'students' ? any : null);
    var mine = (any && any.by === 'teacher' ? any : null) || storedMine(s) || mineNow[baseKey(s)] || null;
    return { students: students, mine: mine };
  }

  /** @param {any} s */
  function init(s) {
    var saved = G.read(LANG + s.cid);
    var open = G.read(OPEN) === '1';
    return Object.assign(load(s), {
      open: open,
      pick: null,
      lang: M.cleanLang(saved || 'en'),
      flat: [],
      lit: -1,
      picked: -1,
      scrolledAt: 0,
      sig: '',
    });
  }

  /** Who spoke a part: their names. @param {any} s @param {any} part */
  function whoOf(s, part) {
    var ids = part.speakers && part.speakers.length ? part.speakers : [part.by];
    return ids
      .map((/** @type {string} */ id) => {
        var m = s.members.filter((/** @type {any} */ x) => x.id === id)[0];
        return m ? m.name : '';
      })
      .filter(Boolean)
      .join(' and ');
  }

  /** What the panel shows, from the open recording. @param {any} s */
  function viewOf(s) {
    var tr = s.tr;
    var shows = M.whichShows(tr.students, tr.mine, tr.pick);
    var t = shows === 'students' ? tr.students : shows === 'mine' ? tr.mine : null;
    var lines = (t && t.lines) || [];
    tr.flat = M.flatten(s.parts, lines);
    var pinsBy = M.pinsAt(tr.flat, s.comments || []);
    var secs = M.sections(s.parts, lines, RM.label, (/** @type {any} */ p) => whoOf(s, p)).map(sec => {
      var c = RM.colour(s.members, sec.by, null);
      return Object.assign({}, sec, {
        soft: c.soft,
        text: c.text,
        lines: sec.lines.map(l =>
          Object.assign({}, l, {
            time: RM.fmt(l.at),
            pins: (pinsBy[l.i] || []).map(id => {
              var c2 = s.comments.filter((/** @type {any} */ x) => x.id === id)[0] || { at: l.at, text: '' };
              return { at: c2.at, time: RM.fmt(c2.at), text: c2.text || '' };
            }),
          }),
        ),
      });
    });
    var run = making && making.key === baseKey(s) ? making : null;
    return {
      open: tr.open,
      shows: shows,
      both: !!(tr.students && tr.mine),
      lang: tr.lang,
      langs: M.LANGS,
      sections: secs,
      running: !!run,
      run: run ? progress(run) : null,
      error: run ? '' : tr.error || '',
    };
  }

  /** @param {any} run */
  function progress(run) {
    var v = M.progressView(run.p, n => run.names[n - 1] || 'Your Recording');
    if (v.mb) run.mb = v.mb;
    else if (v.gettingReady === 'done') v.mb = run.mb || 0;
    return v;
  }

  /** @param {any} s @param {string} sel @returns {HTMLElement | null} */
  function q(s, sel) {
    return /** @type {HTMLElement | null} */ (s.tr.box && s.tr.box.querySelector(sel));
  }

  /** The panel, drawn from the view; the scroll and the focus stay where they were. @param {any} s */
  function draw(s) {
    var tr = s.tr;
    var box = tr.box;
    var lines = q(s, '[data-tr-lines]');
    var top = lines ? lines.scrollTop : 0;
    var active = /** @type {HTMLElement | null} */ (document.activeElement);
    var again =
      active && box.contains(active) && active.dataset.tr ? active.dataset.tr + '|' + (active.dataset.i || '') : '';
    var v = viewOf(s);
    tr.sig = signature(s, v);
    // html-safe: GraderTranscriptHtml escapes every word with esc; its icons and labels are fixed
    box.innerHTML = H.panel(v);
    var now = q(s, '[data-tr-lines]');
    if (now) now.scrollTop = top;
    if (again) {
      var parts = again.split('|');
      var el = box.querySelector('[data-tr="' + parts[0] + '"]' + (parts[1] ? '[data-i="' + parts[1] + '"]' : ''));
      if (el) /** @type {HTMLElement} */ (el).focus({ preventScroll: true });
    }
    tr.lit = -1;
    paintLit(s, G.state() === s ? s.player.time() : 0, false);
    paintPicked(s);
  }

  /** What the markup was drawn from, to know when it must be drawn again. @param {any} s @param {any} v */
  function signature(s, v) {
    var tr = s.tr;
    return [
      v.open,
      v.shows,
      v.both,
      v.lang,
      v.running,
      v.run && v.run.gettingReady + v.run.writing,
      v.error,
      tr.flat.length,
      (s.comments || []).map((/** @type {any} */ c) => c.id + c.at + (c.text ? 1 : 0)).join(','),
    ].join('|');
  }

  /** The line being spoken is lit and, when it changes, brought into view inside the panel. @param {any} s @param {number} ms @param {boolean} [follow] */
  function paintLit(s, ms, follow) {
    var tr = s.tr;
    var lit = M.litAt(tr.flat, ms);
    if (lit === tr.lit) return;
    var box = q(s, '[data-tr-lines]');
    if (!box) return;
    tr.lit = lit;
    box.querySelectorAll('.gra-tr-line.is-lit').forEach(el => el.classList.remove('is-lit'));
    var el = /** @type {HTMLElement | null} */ (box.querySelector('[data-i="' + lit + '"]'));
    if (!el) return;
    el.classList.add('is-lit');
    if (follow !== false && Date.now() - tr.scrolledAt > USER_SCROLL_MS) bring(box, el);
  }

  /** Scrolls the panel's own box so a line is in view; the page is never scrolled. @param {HTMLElement} box @param {HTMLElement} el */
  function bring(box, el) {
    var b = box.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    box.scrollTop += r.top - b.top - (b.height - r.height) / 3;
  }

  /** @param {any} s */
  function paintPicked(s) {
    var tr = s.tr;
    var box = q(s, '[data-tr-lines]');
    if (box) {
      box.querySelectorAll('.gra-tr-line.is-picked').forEach(el => el.classList.remove('is-picked'));
      var el = box.querySelector('[data-i="' + tr.picked + '"]');
      if (el) el.classList.add('is-picked');
    }
    var btn = /** @type {HTMLButtonElement | null} */ (q(s, '[data-tr="comment-words"]'));
    if (btn) btn.disabled = tr.picked < 0;
  }

  /* ── Hooks from A5's grader ───────────────────────────────── */

  /** The pane was painted: the panel is made, or found again, under the comments. @param {any} s */
  function mount(s) {
    if (!G.flagOn()) return;
    var card = s.root.querySelector('.gra-card');
    if (!card) return;
    var box = /** @type {HTMLElement | null} */ (card.querySelector('[data-gra-transcript]'));
    if (!box) {
      box = document.createElement('section');
      box.className = 'gra-tr';
      box.setAttribute('data-gra-transcript', '');
      box.setAttribute('aria-label', 'Transcript');
      card.appendChild(box);
      window.GraderTranscriptEvents.bind(box);
    }
    if (!s.tr) s.tr = init(s);
    s.tr.box = box;
    draw(s);
  }

  /** The playhead moved. @param {any} s @param {number} ms */
  function time(s, ms) {
    if (s.tr && s.tr.open && s.tr.box && s.tr.box.isConnected) paintLit(s, ms);
  }

  /** The comments were painted: a pin beside the line each falls in. @param {any} s */
  function pins(s) {
    if (!s.tr || !s.tr.box || !s.tr.box.isConnected) return;
    var v = viewOf(s);
    if (signature(s, v) !== s.tr.sig) draw(s);
  }

  /* ── Making one ───────────────────────────────────────────── */

  /** The open recording, when it is still the one `key` names. @param {string} key */
  function current(key) {
    var s = G.state();
    return s && s.tr && baseKey(s) === key ? s : null;
  }

  /** @param {any} s */
  function start(s) {
    var tr = s.tr;
    if (making) return;
    var key = baseKey(s);
    tr.error = '';
    making = {
      key: key,
      p: null,
      mb: 0,
      names: s.parts.map((/** @type {any} */ p, /** @type {number} */ i) => RM.label(p, i + 1)),
    };
    var run = making;
    var lang = tr.lang;
    draw(s);
    R.make(s, lang, (/** @type {any} */ p) => {
      run.p = p;
      var live = current(key);
      if (live) paintRun(live);
    }).then(
      (/** @type {any} */ t) => finish(s, key, run, t),
      (/** @type {any} */ e) => fail(key, run, e),
    );
  }

  /** The words came back: saved for the teacher, shown at once. @param {any} s @param {string} key @param {any} run @param {any} t */
  function finish(s, key, run, t) {
    var mine = Object.assign({}, t, { by: 'teacher' });
    mineNow[key] = mine;
    making = null;
    var live = current(key);
    var tr = live && live.tr;
    if (tr) {
      tr.mine = mine;
      tr.pick = 'mine';
      tr.open = true;
      tr.picked = -1;
    }
    R.save(s, mine).then(
      () => {},
      () => {
        var again = current(key);
        if (again) {
          again.tr.error = "We couldn't save the transcript. It shows here until you leave this student.";
          draw(again);
        }
      },
    );
    if (live) draw(live);
  }

  /** A stop is quiet; anything else is one plain sentence and the panel stays usable. @param {string} key @param {any} run @param {any} e */
  function fail(key, run, e) {
    making = null;
    var live = current(key);
    if (!live) return;
    live.tr.error = e && e.code === 'cancelled' ? '' : (e && e.message) || "We can't make a transcript on this device.";
    draw(live);
  }

  /** The numbers move; the rows are drawn again only when a step changes. @param {any} s */
  function paintRun(s) {
    var v = viewOf(s);
    if (signature(s, v) !== s.tr.sig) return draw(s);
    var fill = q(s, '[data-tr-fill]');
    var bar = q(s, '[role="progressbar"]');
    var note = q(s, '[data-tr-mb]');
    if (!v.run || !fill || !bar || !note) return;
    fill.style.width = v.run.pct + '%';
    bar.setAttribute('aria-valuenow', String(v.run.pct));
    var d = document.createElement('div');
    // html-safe: GraderTranscriptHtml.running escapes the numbers it shows
    d.innerHTML = H.running(v.run);
    var fresh = d.querySelector('[data-tr-mb]');
    if (fresh) note.textContent = fresh.textContent;
  }

  /** @param {any} s */
  function setOpen(s) {
    s.tr.open = !s.tr.open;
    G.write(OPEN, s.tr.open ? '1' : '0');
    draw(s);
  }

  /** @param {any} s @param {string} code */
  function setLang(s, code) {
    s.tr.lang = M.cleanLang(code);
    G.write(LANG + s.cid, s.tr.lang);
  }

  return {
    mount: mount,
    time: time,
    pins: pins,
    start: start,
    stop: R.stop,
    setOpen: setOpen,
    setLang: setLang,
    draw: draw,
    paintPicked: paintPicked,
    baseKey: baseKey,
  };
})();

window.GraderTranscript = GraderTranscript; // bridge until the classic files that read it import it
