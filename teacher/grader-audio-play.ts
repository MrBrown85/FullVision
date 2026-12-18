// @ts-check
/* grader-audio-play.js — the open recording's player and what it paints (A5; teacher/grader-audio.js has the
   markup and the memory). `mount` is called on every draw of the work pane: the first time for a recording it
   makes the player, later draws only point it at the pane's new elements. `dispose` lets the sound go.

   Time is milliseconds into the whole recording (RecordingModel.segments); the waveform is painted from a
   fraction of it. Nothing here redraws the bars while playing: a time event moves the playhead, the time, the
   Comment label and, when it changes, the playing part. */
import { esc } from '../shared/html.ts';

import type { AudioRecView, AudioSession } from './grader-audio-model.ts';
export const GraderAudioPlay = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var RM = window.RecordingModel;

  function q(sel: string, from: ParentNode | null): HTMLElement | null {
    return (from || (G.state() && G.state()!.root) || document).querySelector(sel) as HTMLElement | null;
  }

  /**
   * The address of a part's sound, kept once per part; released with the recording.
   **/
  function urlFor(s: AudioSession, part: RecPart) {
    if (!s.urls[part.id]) {
      s.urls[part.id] = window.RecordingData.openPart(s.cid, part).then(function (r) {
        s.releases.push(r.release);
        return r.url;
      });
    }
    return s.urls[part.id];
  }

  function makePlayer(s: AudioSession) {
    var p = window.AudioPlayer.create({ segments: s.segs, urlOf: part => urlFor(s, part) });
    var prefs = G.prefs();
    p.rate(prefs.rate);
    p.skipSilence(prefs.skip, silences(s));
    p.boost(prefs.boost);
    p.on('time', (ms: number) => onTime(s, ms));
    p.on('end', () => onEnd(s));
    p.on('error', () => {
      var note = q('[data-gra-note]', s.root);
      if (note) note.hidden = false;
    });
    return p;
  }

  function silences(s: AudioSession) {
    var by: Record<string, number[][]> = {};
    s.parts.forEach(p => {
      by[p.id] = M.silencesOf(p);
    });
    return by;
  }

  function open(cid: string, a: FvAssessment, st: FvStudent, rec: AudioRecView, key: string) {
    var segs = RM.segments(rec.parts);
    var s = {
      key: key,
      cid: cid,
      aid: a.id,
      sid: st.id,
      a: a,
      st: st,
      rec: rec,
      parts: rec.parts,
      fullParts: rec.fullParts || rec.parts,
      members: rec.members,
      segs: segs,
      total: RM.total(rec.parts),
      urls: {},
      releases: [],
      comments: window.RecordingData.comments(cid, a.id, st.id) || [],
      crits: G.critsOf(cid, a),
      loop: { a: null, b: null },
      resumed: null as number | null,
      shown: {},
    } as Partial<AudioSession> as AudioSession;
    G.loadPrefs();
    if (rec.again) window.GraderAudioAgain.prepare(s);
    s.player = makePlayer(s);
    var at = Number(G.read('fv-rec-at-' + key));
    if (at > 1500 && at < s.total - 1500) {
      s.player.seek(at);
      s.resumed = at;
    }
    return s;
  }

  /** The pane drew: bind to it, make the player for a new recording, paint. Answers whether this draw was ours.
   */
  function mount(pane: HTMLElement, cid: string, a: FvAssessment, st: FvStudent) {
    var root = pane.querySelector('.gra') as HTMLElement | null;
    var s = G.state();
    if (s && !s.root.isConnected) dispose();
    s = G.state();
    if (!root || !G.has(cid, a, st.id)) {
      if (s) dispose();
      return false;
    }
    var key = root.dataset.key || '';
    if (s && s.key !== key) {
      dispose();
      s = null;
    }
    if (!s) {
      var rec = G.viewOf(cid, a.id, st.id) as AudioRecView | undefined; // with parts it carries viewKey and again
      if (!rec || !rec.parts.length) return false;
      s = open(cid, a, st, rec, key);
      G.setState(s);
    }
    s.root = root;
    s.shown = {};
    bind(s, pane.closest('.grader-work'));
    paintAll(s);
    return true;
  }

  /**
   * One listener set per work section, for as long as the dialog lasts.
   **/
  function bind(s: AudioSession, work: Element | null) {
    if (!work || (work as Element & { _graBound?: boolean })._graBound) return;
    (work as Element & { _graBound?: boolean })._graBound = true;
    window.GraderAudioEvents.bind(work);
  }

  function dispose() {
    var s = G.state();
    if (!s) return;
    G.setState(null);
    remember(s, s.player.time());
    window.GraderAudioComments.flush(s);
    s.player.destroy();
    s.releases.forEach(r => r && r());
  }

  /**
   * Where the teacher stopped, kept on this device per submission.
   **/
  function remember(s: AudioSession, ms: number) {
    var done = ms >= s.total - 1500;
    G.write('fv-rec-at-' + s.key, done || ms < 1500 ? null : String(Math.round(ms)));
  }

  /* ── Painting ─────────────────────────────────────────────── */

  function paintAll(s: AudioSession) {
    colourBars(s);
    paintTicks(s);
    paintBar(s);
    window.GraderAudioComments.paint(s);
    paintTime(s, s.player.time());
    paintTransport(s);
    var t = q('[data-gra-total]', s.root);
    if (t) t.textContent = window.RecordingOver.words(s.total, window.RecordingOver.limit(s.cid, s.aid, s.rec));
    paintResumed(s);
    window.GraderAudioComments.decorate(s);
    window.GraderAudioAgain.decorate(s);
    window.GraderAudioGroup.decorate(s);
    if (window.GraderTranscript) window.GraderTranscript.mount(s);
  }

  function setText(s: AudioSession, sel: string, text: string) {
    if (s.shown[sel] === text) return;
    s.shown[sel] = text;
    var el = q(sel, s.root);
    if (el) el.textContent = text;
  }

  function paintTime(s: AudioSession, ms: number) {
    var now = RM.fmt(ms);
    window.AudioWave.paint(s.root, { played: s.total ? ms / s.total : 0 });
    setText(s, '[data-gra-now]', now);
    setText(s, '[data-gra-comment-label]', 'Comment at ' + now);
    if (window.GraderTranscript) window.GraderTranscript.time(s, ms);
    var at = M.partAt(
      s.parts.map(p => ({ ms: RM.partMs(p) })),
      ms,
    );
    var playing = s.player.playing();
    var mark = at + ':' + playing;
    if (s.shown.part === mark) return;
    s.shown.part = mark;
    window.GraderAudioGroup.playing(s, at, playing);
    s.root.querySelectorAll<HTMLElement>('.gra-part').forEach((el: HTMLElement, i: number) => {
      el.classList.toggle('is-playing', i === at);
      var who = el.querySelector<HTMLElement>('.gra-part-who')!;
      var base = who.dataset.base || (who.dataset.base = who.textContent as string);
      who.textContent = i === at && playing ? base + ' · Playing' : base;
    });
  }

  function onTime(s: AudioSession, ms: number) {
    if (!s.root.isConnected) return dispose();
    paintTime(s, ms);
    paintTransport(s);
    if (Math.abs(ms - (s.savedAt || 0)) > 2000) {
      s.savedAt = ms;
      remember(s, ms);
    }
    if (s.resumed != null && Math.abs(ms - s.resumed) > 10000) {
      s.resumed = null;
      paintResumed(s);
    }
  }

  /** The play button says what it will do.*/
  function paintTransport(s: AudioSession) {
    var on = s.player.playing();
    if (s.shown.play === on) return;
    if (s.shown.play && !on) remember(s, s.player.time());
    s.shown.play = on;
    var b = q('[data-gra="play"]', s.root);
    if (!b) return;
    b.setAttribute('aria-label', on ? 'Pause' : 'Play');
    b.title = on ? 'Pause (Space)' : 'Play (Space)';
    // html-safe: a fixed icon from GraderAudioHtml
    b.innerHTML = window.GraderAudioHtml.graIcon(window.GraderAudioHtml.I[on ? 'pause' : 'play'], 22);
  }

  function paintResumed(s: AudioSession) {
    var el = q('[data-gra-resumed]', s.root);
    if (!el) return;
    el.hidden = s.resumed == null;
    if (s.resumed != null) el.textContent = 'Resumed at ' + RM.fmt(s.resumed);
  }

  /** The speed, Skip Silence and Voice Boost as they stand.*/
  function paintBar(s: AudioSession) {
    var bar = q('.grader-work-bar', s.root.closest('.grader-work'));
    if (!bar) return;

    var p = G.prefs();
    bar.querySelectorAll<HTMLElement>('[data-gra="rate"]').forEach((b: HTMLElement) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === p.rate));
    });
    ['skip', 'boost'].forEach(k => {
      var b = (bar as HTMLElement).querySelector('[data-gra="' + k + '"]');
      if (b) b.setAttribute('aria-checked', String(p[k as 'skip' | 'boost']));
    });
  }

  /** Each person's bars in their own colour (one person keeps the blue).*/
  function colourBars(s: AudioSession) {
    if (s.members.length < 2) return;
    var bars = M.barsOf(s.segs, s.total, s.root.querySelectorAll('.aw-ahead .aw-bar').length);
    ['.aw-ahead', '.aw-played'].forEach(layer => {
      s.root.querySelectorAll<HTMLElement>(layer + ' .aw-bar').forEach((el: HTMLElement, i: number) => {
        var c = RM.colour(s.members, window.GraderAudioGroup.colourOf(s, bars[i].part) as string, null);
        el.style.setProperty(
          layer === '.aw-played' ? '--aw-played-c' : '--aw-ahead-c',
          layer === '.aw-played' ? c.solid : 'color-mix(in srgb, ' + c.solid + ' 28%, #ffffff)',
        );
      });
    });
  }

  /** Where each part starts, under the waveform.*/
  function paintTicks(s: AudioSession) {
    var box = q('[data-gra-ticks]', s.root);
    if (!box || !s.total) return;
    var marks =
      window.GraderAudioGroup.ticks(s, box) ||
      [0].concat(s.parts.slice(0, -1).map(p => RM.offsetOf(s.parts, p.id) + RM.partMs(p))).concat([s.total]);
    box.innerHTML = marks
      .map((ms: number, i: number) => {
        var edge = i === 0 ? ' is-first' : i === marks.length - 1 ? ' is-last' : '';
        return (
          '<span class="gra-tick' +
          edge +
          '" style="left:' +
          Math.round((ms / s.total) * 10000) / 100 +
          '%">' +
          esc(RM.fmt(ms)) +
          '</span>'
        );
      })
      .join('');
  }

  /** The recording ended: the first criterion still without a level takes the focus.*/
  function onEnd(s: AudioSession) {
    paintTransport(s);
    remember(s, s.total);
    var dialog = s.root.closest('.grader-dialog');
    var cards = dialog ? dialog.querySelectorAll('.grdt-crit') : [];
    var open = Array.prototype.find.call(cards, (c: Element) => !c.querySelector('.is-on'));
    if (open) open.focus({ preventScroll: false });
  }

  return {
    mount: mount,
    dispose: dispose,
    paintAll: paintAll,
    paintTime: paintTime,
    paintBar: paintBar,
    paintResumed: paintResumed,
    paintTransport: paintTransport,
    remember: remember,
    q: q,
  };
})();

window.GraderAudioPlay = GraderAudioPlay; // bridge until the classic files that read it import it
