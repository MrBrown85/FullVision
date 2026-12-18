// @ts-check
/* grader-audio.js — grading a recording in the desktop grader (A5; boards 44 and 34, redlines 17). Behind the
   build flag `recordings`. The grader has no per-kind switch: AssignGraderWork asks `has` and, for a recording,
   takes this file's pane, bar and mount instead of the pages' (three one-line hooks).

   The pane's markup is the same on every redraw (the strip, the waveform, the transport and an empty list), so
   AssignGraderWork never replaces it under a playing player; what moves (time, the playing part, pins, the
   comments) is painted into it by id. One recording is open at a time: `S`. The player belongs to the engine
   (shared/audio-player.js), the bars to AudioWave, the sound and the comments to RecordingData.

   Kept on this device: the speed, Skip Silence and Voice Boost; where this teacher stopped, per submission
   ("Resumed at 5:06"); which parts they have seen (a part added later gets the banner). */
import { BuildFlags } from '../shared/build-flags.ts';
import { esc } from '../shared/html.ts';

import type { AudioRecView, AudioSession } from './grader-audio-model.ts';
export const GraderAudio = (function () {
  'use strict';
  var H = window.GraderAudioHtml;
  var M = window.GraderAudioModel;
  var BARS = 140;
  var S: AudioSession | null = null; // the recording open: ids, parts, player, root, comments, pins
  var prefs: { rate: number; skip: boolean; boost: boolean } = { rate: 1, skip: false, boost: false };

  function flagOn() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('recordings');
  }
  function read(k: string) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function write(k: string, v: string | null) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {
      /* kept for this page only */
    }
  }
  function loadPrefs() {
    try {
      var p = JSON.parse(read('fv-rec-prefs') || '{}');
      prefs = { rate: M.RATES.indexOf(p.rate) >= 0 ? p.rate : 1, skip: !!p.skip, boost: !!p.boost };
    } catch (e) {
      /* the defaults */
    }
  }
  function savePrefs() {
    write('fv-rec-prefs', JSON.stringify(prefs));
  }

  function recOf(cid: string, aid: string, sid: string) {
    if (!flagOn() || !window.RecordingData) return null;
    var rec = window.RecordingData.of(cid, aid, sid);
    return rec && ['sent', 'returned', 'revise'].indexOf(rec.status) >= 0 ? rec : null;
  }

  /**
   * Whether the grader shows a recording (or a link in its place) for this student.
   **/
  function has(cid: string, a: FvAssessment, sid: string) {
    var rec = recOf(cid, a.id, sid);
    return !!rec && (rec.parts.length > 0 || !!rec.link);
  }

  /**
   * The top bar's chip for a recording with no photos: "Handed In Dec 3".
   **/
  function chip(cid: string, a: FvAssessment, sid: string) {
    var rec = recOf(cid, a.id, sid);
    var at = rec && rec.sentAt;
    var day = !at ? '' : typeof courseDayOf === 'function' ? courseDayOf(cid, at) : String(at).slice(0, 10);
    return { text: 'Handed In' + (day ? ' ' + formatShortDate(day) : '') };
  }

  /**
   * The chip's whole line: "Recording · 0:22 · 2 Parts · Dec 3".
   **/
  function line(cid: string, a: FvAssessment, sid: string) {
    var rec = recOf(cid, a.id, sid);
    if (!rec) return '';
    var n = rec.parts.length;
    var words =
      rec.link && !n
        ? 'Link'
        : 'Recording · ' + window.RecordingOver.length(cid, a.id, rec) + ' · ' + n + (n === 1 ? ' Part' : ' Parts');
    return words + ' · ' + chip(cid, a, sid).text;
  }

  /**
   * The criteria of the piece's rubric.
   **/
  function critsOf(cid: string, a: FvAssessment): { id: string; name: string }[] {
    var rubric = a && a.rubricId && typeof getRubricById === 'function' ? getRubricById(cid, a.rubricId) : null;
    return ((rubric && rubric.criteria) || []).map(function (c: FvCriterion) {
      return { id: String(c.id), name: String(c.name || '') };
    });
  }

  /* ── The pane ─────────────────────────────────────────────── */

  /** The part strip's rows and the talk time, from the recording.*/
  function peopleOf(rec: Recording) {
    var RM = window.RecordingModel;
    var time = RM.talkTime(rec.parts, rec.members);
    return rec.members.map(function (m, i: number) {
      return { name: m.name, solid: RM.colour(rec.members, m.id, null).solid, time: RM.fmt(time[i].ms) };
    });
  }

  /**
   *@param [states] how each part stands against the first time (a recording sent again)
   */
  function stripRows(rec: Recording, states?: string[]) {
    var RM = window.RecordingModel;
    var rows = M.strip(rec.parts, rec.members, RM.partMs, RM.label);
    return rows.map(function (r, i) {
      var p = rec.parts[i];
      var named = !!(p.name && p.name.trim());
      var wide = r.share >= 0.12;
      var who = r.share >= 0.2 ? r.who : r.who.split(' ')[0];
      if (states && states[i] === 'same') who += r.share >= 0.2 ? ' · Same as Before' : ' · Same';
      return {
        id: r.id,
        n: r.n,
        label: named ? r.label : '',
        time: wide ? RM.fmt(r.ms) : '',
        who: who,
        soft: RM.colour(rec.members, p.by, null).soft,
        flex: r.share,
        state: states ? states[i] : '',
        note: states && states[i] !== 'same' ? (states[i] === 'added' ? 'Added' : 'Redone') : '',
      };
    });
  }

  /**
   * The pane for a recording: the card, as markup that does not change while it plays.
   **/
  function graPaneHtml(cid: string, a: FvAssessment, st: FvStudent) {
    var rec = viewOf(cid, a.id, st.id) as AudioRecView | undefined; // with parts it carries viewKey and again
    if (!rec) return '';
    if (!rec.parts.length) return window.GraderAudioLink.graPaneHtml(cid, a, st, rec);
    var RM = window.RecordingModel;
    var again = rec.again;
    var states = again && again.version === 'now' ? again.states : undefined;
    var rows = stripRows(rec, states).map(function (r) {
      return Object.assign({}, r, { label: r.label || 'Part ' + r.n });
    });
    var base = [cid, a.id, st.id].join('|');
    var added = again ? null : newParts(base, rec);
    var grp = window.GraderAudioGroup.on(rec);
    return (
      '<div class="gra' +
      (grp ? ' is-group' : '') +
      '" data-key="' +
      esc(rec.viewKey) +
      '">' +
      (again ? window.GraderAudioAgain.graBarHtml(again) : '') +
      '<div class="gra-card' +
      (again && again.version === 'first' ? ' is-first' : '') +
      '">' +
      (added ? H.graBannerHtml(added.words, added.id) : '') +
      (grp ? window.GraderAudioGroup.headHtml(rec) : H.graTalkHtml(peopleOf(rec)) + H.graStripHtml(rows)) +
      '<div class="gra-wave" data-gra-wave>' +
      window.AudioWave.html(
        M.barsOf(RM.segments(rec.parts), RM.total(rec.parts), BARS).map(b => b.h),
        { height: grp ? 96 : 120 },
      ) +
      '</div><div class="gra-ticks" data-gra-ticks></div>' +
      H.graTransportHtml() +
      '<section class="gra-comments" aria-label="Comments on the Recording"><div data-gra-list></div></section>' +
      '</div>' +
      (grp ? window.GraderAudioGroup.whoHtml(rec) : '') +
      '</div>'
    );
  }

  /** Which version of a recording sent again shows: 'now' (the default) or 'first'.*/
  var versions: Record<string, string> = {};

  /** The recording as the pane shows it: for one sent again, the first time's parts when First Time is chosen.
      Carries `viewKey` (the player's identity) and `again` (GraderAudioAgain.detect's answer, with the version).*/
  function viewOf(cid: string, aid: string, sid: string) {
    var rec = recOf(cid, aid, sid);
    var base = [cid, aid, sid].join('|');
    if (!rec || !rec.parts.length) return rec;
    var again = window.GraderAudioAgain.detect(cid, aid, sid, rec);
    if (!again) return Object.assign({}, rec, { viewKey: base, again: null, fullParts: rec.parts });
    var version = versions[base] === 'first' ? 'first' : 'now';
    var parts = version === 'first' ? again.firstParts : rec.parts;
    return Object.assign({}, rec, {
      parts: parts,
      fullParts: rec.parts,
      viewKey: base + (version === 'first' ? '|first' : ''),
      again: Object.assign({}, again, { version: version, base: base }),
    });
  }

  function setVersion(base: string, version: string) {
    versions[base] = version === 'first' ? 'first' : 'now';
  }

  /**
   * The floating bar's markup: fixed, its state is set on it by `paintBar`; none for a link.
   **/
  function graToolsHtml(cid: string, a: FvAssessment, sid: string) {
    var rec = recOf(cid, a.id, sid);
    if (!rec || !rec.parts.length) return '';
    return H.graToolbarHtml({ rate: 1, skip: false, boost: false });
  }

  /**
   * A part the teacher has not seen: kept per submission, so the banner says what was added since.
   **/
  function newParts(key: string, rec: Recording) {
    var k = 'fv-rec-seen-' + key;
    var ids = rec.parts.map(p => p.id);
    var seen: unknown = null;
    try {
      seen = JSON.parse(read(k) || 'null');
    } catch (e) {
      seen = null;
    }
    if (!Array.isArray(seen)) {
      write(k, JSON.stringify(ids));
      return null;
    }
    var at = ids.findIndex((id: string) => (seen as string[]).indexOf(id) < 0);
    if (at < 0) return null;
    return { id: ids[at], words: 'Part ' + (at + 1) + ' was added after you started grading.' };
  }

  function markSeen(key: string, id: string) {
    var k = 'fv-rec-seen-' + key;
    var list = [];
    try {
      list = JSON.parse(read(k) || '[]') || [];
    } catch (e) {
      list = [];
    }
    if (list.indexOf(id) < 0) write(k, JSON.stringify(list.concat([id])));
  }

  /**
   * The pane drew: a recording's card or a link's. False when this student's work is neither.
   **/
  function mount(pane: HTMLElement, cid: string, a: FvAssessment, st: FvStudent) {
    if (pane.querySelector('.gra-link')) {
      window.GraderAudioPlay.dispose();
      return window.GraderAudioLink.mount(pane, cid, a, st);
    }
    return window.GraderAudioPlay.mount(pane, cid, a, st);
  }

  return {
    mount: mount,
    viewOf: viewOf,
    setVersion: setVersion,
    chip: chip,
    line: line,
    flagOn: flagOn,
    recOf: recOf,
    has: has,
    critsOf: critsOf,
    graPaneHtml: graPaneHtml,
    graToolsHtml: graToolsHtml,
    markSeen: markSeen,
    peopleOf: peopleOf,
    read: read,
    write: write,
    prefs: function () {
      return prefs;
    },
    setPrefs: function (p: Partial<typeof prefs>) {
      Object.assign(prefs, p);
      savePrefs();
    },
    loadPrefs: loadPrefs,
    state: function () {
      return S;
    },
    setState: function (s: AudioSession | null) {
      S = s;
    },
  };
})();

window.GraderAudio = GraderAudio; // bridge until the classic files that read it import it
