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
import { BuildFlags } from '../shared/build-flags.js';
import { esc } from '../shared/html.js';

export const GraderAudio = (function () {
  'use strict';
  var H = window.GraderAudioHtml;
  var M = window.GraderAudioModel;
  var BARS = 140;
  /** @type {any} */ var S = null; // the recording open: ids, parts, player, root, comments, pins
  /** @type {{ rate:number, skip:boolean, boost:boolean }} */
  var prefs = { rate: 1, skip: false, boost: false };

  function flagOn() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('recordings');
  }
  /** @param {string} k */
  function read(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  /** @param {string} k @param {string|null} v */
  function write(k, v) {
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

  /** @param {string} cid @param {string} aid @param {string} sid */
  function recOf(cid, aid, sid) {
    if (!flagOn() || !window.RecordingData) return null;
    var rec = window.RecordingData.of(cid, aid, sid);
    return rec && ['sent', 'returned', 'revise'].indexOf(rec.status) >= 0 ? rec : null;
  }

  /** Whether the grader shows a recording (or a link in its place) for this student. @param {string} cid @param {any} a @param {string} sid */
  function has(cid, a, sid) {
    var rec = recOf(cid, a.id, sid);
    return !!rec && (rec.parts.length > 0 || !!rec.link);
  }

  /** The top bar's chip for a recording with no photos: "Handed In Dec 3". @param {string} cid @param {any} a @param {string} sid */
  function chip(cid, a, sid) {
    var rec = recOf(cid, a.id, sid);
    var at = rec && rec.sentAt;
    var day = !at ? '' : typeof courseDayOf === 'function' ? courseDayOf(cid, at) : String(at).slice(0, 10);
    return { text: 'Handed In' + (day ? ' ' + formatShortDate(day) : '') };
  }

  /** The chip's whole line: "Recording · 0:22 · 2 Parts · Dec 3". @param {string} cid @param {any} a @param {string} sid */
  function line(cid, a, sid) {
    var rec = recOf(cid, a.id, sid);
    if (!rec) return '';
    var n = rec.parts.length;
    var words =
      rec.link && !n
        ? 'Link'
        : 'Recording · ' + window.RecordingOver.length(cid, a.id, rec) + ' · ' + n + (n === 1 ? ' Part' : ' Parts');
    return words + ' · ' + chip(cid, a, sid).text;
  }

  /** The criteria of the piece's rubric. @param {string} cid @param {any} a @returns {{ id:string, name:string }[]} */
  function critsOf(cid, a) {
    var rubric = a && a.rubricId && typeof getRubricById === 'function' ? getRubricById(cid, a.rubricId) : null;
    return ((rubric && rubric.criteria) || []).map(function (/** @type {any} */ c) {
      return { id: String(c.id), name: String(c.name || '') };
    });
  }

  /* ── The pane ─────────────────────────────────────────────── */

  /** The part strip's rows and the talk time, from the recording. @param {any} rec */
  function peopleOf(rec) {
    var RM = window.RecordingModel;
    var time = RM.talkTime(rec.parts, rec.members);
    return rec.members.map(function (/** @type {any} */ m, /** @type {number} */ i) {
      return { name: m.name, solid: RM.colour(rec.members, m.id, null).solid, time: RM.fmt(time[i].ms) };
    });
  }

  /** @param {any} rec @param {string[]} [states] how each part stands against the first time (a recording sent again) */
  function stripRows(rec, states) {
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

  /** The pane for a recording: the card, as markup that does not change while it plays. @param {string} cid @param {any} a @param {any} st */
  function graPaneHtml(cid, a, st) {
    /** @type {any} */ var rec = viewOf(cid, a.id, st.id);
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

  /** Which version of a recording sent again shows: 'now' (the default) or 'first'. @type {Record<string, string>} */
  var versions = {};

  /** The recording as the pane shows it: for one sent again, the first time's parts when First Time is chosen.
      Carries `viewKey` (the player's identity) and `again` (GraderAudioAgain.detect's answer, with the version). @param {string} cid @param {string} aid @param {string} sid */
  function viewOf(cid, aid, sid) {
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

  /** @param {string} base @param {string} version */
  function setVersion(base, version) {
    versions[base] = version === 'first' ? 'first' : 'now';
  }

  /** The floating bar's markup: fixed, its state is set on it by `paintBar`; none for a link. @param {string} cid @param {any} a @param {string} sid */
  function graToolsHtml(cid, a, sid) {
    var rec = recOf(cid, a.id, sid);
    if (!rec || !rec.parts.length) return '';
    return H.graToolbarHtml({ rate: 1, skip: false, boost: false });
  }

  /** A part the teacher has not seen: kept per submission, so the banner says what was added since. @param {string} key @param {any} rec */
  function newParts(key, rec) {
    var k = 'fv-rec-seen-' + key;
    var ids = rec.parts.map((/** @type {any} */ p) => p.id);
    /** @type {any} */ var seen = null;
    try {
      seen = JSON.parse(read(k) || 'null');
    } catch (e) {
      seen = null;
    }
    if (!Array.isArray(seen)) {
      write(k, JSON.stringify(ids));
      return null;
    }
    var at = ids.findIndex((/** @type {string} */ id) => seen.indexOf(id) < 0);
    if (at < 0) return null;
    return { id: ids[at], words: 'Part ' + (at + 1) + ' was added after you started grading.' };
  }

  /** @param {string} key @param {string} id */
  function markSeen(key, id) {
    var k = 'fv-rec-seen-' + key;
    var list = [];
    try {
      list = JSON.parse(read(k) || '[]') || [];
    } catch (e) {
      list = [];
    }
    if (list.indexOf(id) < 0) write(k, JSON.stringify(list.concat([id])));
  }

  /** The pane drew: a recording's card or a link's. False when this student's work is neither. @param {HTMLElement} pane @param {string} cid @param {any} a @param {any} st */
  function mount(pane, cid, a, st) {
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
    setPrefs: function (/** @type {any} */ p) {
      Object.assign(prefs, p);
      savePrefs();
    },
    loadPrefs: loadPrefs,
    state: function () {
      return S;
    },
    setState: function (/** @type {any} */ s) {
      S = s;
    },
  };
})();

window.GraderAudio = GraderAudio; // bridge until the classic files that read it import it
