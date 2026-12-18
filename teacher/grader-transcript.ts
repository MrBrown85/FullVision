import type { AudioSession } from './grader-audio-model.ts'; // @ts-check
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
import type { TranscriptView } from './grader-transcript-html.ts';
/** The transcript being made on this device. */
interface TranscriptRun {
  key: string;
  p: TranscribeProgress | null;
  mb: number;
  names: string[];
}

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
  /** The teacher's own made this session, by submission: the live store may answer the students' first.*/
  var mineNow: Record<string, RecTranscript> = {};
  /** The one transcript being made on this device: { key, p, mb, error }.*/
  var making: TranscriptRun | null = null;

  function baseKey(s: AudioSession) {
    return [s.cid, s.aid, s.sid].join('|');
  }

  /** The teacher's transcript from Demo Mode's store, which keeps both.*/
  function storedMine(s: AudioSession) {
    try {
      if (typeof _isDemoSession !== 'function' || !_isDemoSession()) return null;
      var v = JSON.parse(G.read('gb-student-recordings-' + s.cid) || 'null');
      var it = ((v && v.items) || []).filter(
        (i: { aid: string; sid: string; transcript?: RecTranscript }) => i.aid === s.aid && i.sid === s.sid,
      )[0];
      return (it && it.transcript) || null;
    } catch (e) {
      return null;
    }
  }

  /** Both transcripts as they stand.*/
  function load(s: AudioSession) {
    var any = window.RecordingData.transcript(s.cid, s.aid, s.sid);
    var students = (s.rec && s.rec.transcript) || (any && any.by === 'students' ? any : null);
    var mine = (any && any.by === 'teacher' ? any : null) || storedMine(s) || mineNow[baseKey(s)] || null;
    return { students: students, mine: mine };
  }

  function init(s: AudioSession) {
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

  /**
   * Who spoke a part: their names.
   **/
  function whoOf(s: AudioSession, part: RecPart) {
    var ids = part.speakers && part.speakers.length ? part.speakers : [part.by];
    return ids
      .map((id: string) => {
        var m = s.members.filter((x: RecMember) => x.id === id)[0];
        return m ? m.name : '';
      })
      .filter(Boolean)
      .join(' and ');
  }

  /** What the panel shows, from the open recording.*/
  function viewOf(s: AudioSession) {
    var tr = s.tr;
    var shows = M.whichShows(tr.students, tr.mine, tr.pick);
    var t = shows === 'students' ? tr.students : shows === 'mine' ? tr.mine : null;
    var lines = (t && t.lines) || [];
    tr.flat = M.flatten(s.parts, lines);
    var pinsBy = M.pinsAt(tr.flat, s.comments || []);
    var secs = M.sections(s.parts, lines, RM.label, (p: RecPart) => whoOf(s, p)).map(sec => {
      var c = RM.colour(s.members, sec.by, null);
      return Object.assign({}, sec, {
        soft: c.soft,
        text: c.text,
        lines: sec.lines.map(l =>
          Object.assign({}, l, {
            time: RM.fmt(l.at),
            pins: (pinsBy[l.i] || []).map(id => {
              var c2 = s.comments.filter((x: RecComment) => x.id === id)[0] || { at: l.at, text: '' };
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

  function progress(run: TranscriptRun) {
    var v = M.progressView(run.p, n => run.names[n - 1] || 'Your Recording');
    if (v.mb) run.mb = v.mb;
    else if (v.gettingReady === 'done') v.mb = run.mb || 0;
    return v;
  }

  function q(s: AudioSession, sel: string): HTMLElement | null {
    return (s.tr.box && s.tr.box.querySelector(sel)) as HTMLElement | null;
  }

  /** The panel, drawn from the view; the scroll and the focus stay where they were.*/
  function draw(s: AudioSession) {
    var tr = s.tr;
    var box = tr.box;
    var lines = q(s, '[data-tr-lines]');
    var top = lines ? lines.scrollTop : 0;
    var active = document.activeElement as HTMLElement | null;
    var again =
      active && box!.contains(active) && active.dataset.tr ? active.dataset.tr + '|' + (active.dataset.i || '') : '';
    var v = viewOf(s);
    tr.sig = signature(s, v);
    // html-safe: GraderTranscriptHtml escapes every word with esc; its icons and labels are fixed
    box!.innerHTML = H.panel(v);
    var now = q(s, '[data-tr-lines]');
    if (now) now.scrollTop = top;
    if (again) {
      var parts = again.split('|');
      var el = box!.querySelector('[data-tr="' + parts[0] + '"]' + (parts[1] ? '[data-i="' + parts[1] + '"]' : ''));
      if (el) (el as HTMLElement).focus({ preventScroll: true });
    }
    tr.lit = -1;
    paintLit(s, G.state() === s ? s.player.time() : 0, false);
    paintPicked(s);
  }

  /**
   * What the markup was drawn from, to know when it must be drawn again.
   **/
  function signature(s: AudioSession, v: TranscriptView) {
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
      (s.comments || []).map((c: RecComment) => c.id + c.at + (c.text ? 1 : 0)).join(','),
    ].join('|');
  }

  /**
   * The line being spoken is lit and, when it changes, brought into view inside the panel.
   *
   */
  function paintLit(s: AudioSession, ms: number, follow?: boolean) {
    var tr = s.tr;
    var lit = M.litAt(tr.flat, ms);
    if (lit === tr.lit) return;
    var box = q(s, '[data-tr-lines]');
    if (!box) return;
    tr.lit = lit;
    box.querySelectorAll('.gra-tr-line.is-lit').forEach(el => el.classList.remove('is-lit'));
    var el = box.querySelector('[data-i="' + lit + '"]') as HTMLElement | null;
    if (!el) return;
    el.classList.add('is-lit');
    if (follow !== false && Date.now() - tr.scrolledAt > USER_SCROLL_MS) bring(box, el);
  }

  /**
   * Scrolls the panel's own box so a line is in view; the page is never scrolled.
   **/
  function bring(box: HTMLElement, el: HTMLElement) {
    var b = box.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    box.scrollTop += r.top - b.top - (b.height - r.height) / 3;
  }

  function paintPicked(s: AudioSession) {
    var tr = s.tr;
    var box = q(s, '[data-tr-lines]');
    if (box) {
      box.querySelectorAll('.gra-tr-line.is-picked').forEach(el => el.classList.remove('is-picked'));
      var el = box.querySelector('[data-i="' + tr.picked + '"]');
      if (el) el.classList.add('is-picked');
    }
    var btn = q(s, '[data-tr="comment-words"]') as HTMLButtonElement | null;
    if (btn) btn.disabled = tr.picked < 0;
  }

  /* ── Hooks from A5's grader ───────────────────────────────── */

  /** The pane was painted: the panel is made, or found again, under the comments.*/
  function mount(s: AudioSession) {
    if (!G.flagOn()) return;
    var card = s.root.querySelector('.gra-card');
    if (!card) return;
    var box = card.querySelector('[data-gra-transcript]') as HTMLElement | null;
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

  /**
   * The playhead moved.
   **/
  function time(s: AudioSession, ms: number) {
    if (s.tr && s.tr.open && s.tr.box && s.tr.box.isConnected) paintLit(s, ms);
  }

  /** The comments were painted: a pin beside the line each falls in.*/
  function pins(s: AudioSession) {
    if (!s.tr || !s.tr.box || !s.tr.box.isConnected) return;
    var v = viewOf(s);
    if (signature(s, v) !== s.tr.sig) draw(s);
  }

  /* ── Making one ───────────────────────────────────────────── */

  /** The open recording, when it is still the one `key` names.*/
  function current(key: string) {
    var s = G.state();
    return s && s.tr && baseKey(s) === key ? s : null;
  }

  function start(s: AudioSession) {
    var tr = s.tr;
    if (making) return;
    var key = baseKey(s);
    tr.error = '';
    making = {
      key: key,
      p: null,
      mb: 0,
      names: s.parts.map((p: RecPart, i: number) => RM.label(p, i + 1)),
    };
    var run = making;
    var lang = tr.lang;
    draw(s);
    R.make(s, lang, (p: TranscribeProgress) => {
      run.p = p;
      var live = current(key);
      if (live) paintRun(live);
    }).then(
      t => finish(s, key, run, t),
      (e: { code?: string; message?: string } | null) => fail(key, run, e),
    );
  }

  /**
   * The words came back: saved for the teacher, shown at once.
   **/
  function finish(s: AudioSession, key: string, run: TranscriptRun, t: RecTranscript) {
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
          again.tr!.error = "We couldn't save the transcript. It shows here until you leave this student.";
          draw(again);
        }
      },
    );
    if (live) draw(live);
  }

  /**
   * A stop is quiet; anything else is one plain sentence and the panel stays usable.
   **/
  function fail(key: string, run: TranscriptRun, e: { code?: string; message?: string } | null) {
    making = null;
    var live = current(key);
    if (!live) return;
    live.tr!.error =
      e && e.code === 'cancelled' ? '' : (e && e.message) || "We can't make a transcript on this device.";
    draw(live);
  }

  /** The numbers move; the rows are drawn again only when a step changes.*/
  function paintRun(s: AudioSession) {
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

  function setOpen(s: AudioSession) {
    s.tr.open = !s.tr.open;
    G.write(OPEN, s.tr.open ? '1' : '0');
    draw(s);
  }

  function setLang(s: AudioSession, code: string) {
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
