// @ts-check
/* grader-audio-model.js — the pure parts of grading a recording (docs/plans/audio-submissions-plan.md, A5): the
   comments at a moment, the moment a level click marks, the part strip's shares, a typed time, and the next
   speed. No page, no data layer: the controller (teacher/grader-audio.js) calls these and draws the answer.

   A comment is RecordingModel's RecComment { id, at, crit, text }: `at` is milliseconds into the whole
   recording, `crit` a criterion id or null. A level click made while the recording plays marks that criterion
   with the moment: a comment with the id "mk-<criterion>" and no words (one per criterion), so the rubric
   card's ▶ chip, the waveform's pin and the student's list all read the same row. */
export const GraderAudioModel = (function () {
  'use strict';

  var RATES = [1, 1.5, 2];
  var MARK = 'mk-';

  /** A time as the teacher types it: "2:14", "1:02:10" or plain seconds. Milliseconds, or null.
      @param {string} text */
  function parseClock(text) {
    var t = String(text || '').trim();
    if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(t)) return null;
    var p = t.split(':').map(Number);
    if (p.length > 1 && p.slice(1).some(n => n > 59)) return null;
    var s = p.reduce((sum, n) => sum * 60 + n, 0);
    return s * 1000;
  }

  /** @param {{ at:number }[]} list */
  function sorted(list) {
    return list.slice().sort((x, y) => x.at - y.at);
  }

  /** @param {any} c */
  function isMark(c) {
    return !!c && String(c.id).indexOf(MARK) === 0;
  }

  function newId() {
    return 'cm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /** The list with a comment added, in time order. @param {any[]} list @param {{ at:number, crit?:string|null, text?:string, id?:string }} c */
  function add(list, c) {
    var row = { id: c.id || newId(), at: Math.max(0, Math.round(c.at)), crit: c.crit || null, text: c.text || '' };
    return sorted(list.concat([row]));
  }

  /** @param {any[]} list @param {string} id @param {{ at?:number, crit?:string|null, text?:string }} patch */
  function edit(list, id, patch) {
    return sorted(
      list.map(c => {
        if (c.id !== id) return c;
        var next = Object.assign({}, c, patch);
        // Words typed into a mark make it an ordinary comment; the criterion's chip then follows the first one.
        if (isMark(c) && String(next.text || '').trim()) next.id = newId();
        return next;
      }),
    );
  }

  /** @param {any[]} list @param {string} id */
  function remove(list, id) {
    return list.filter(c => c.id !== id);
  }

  /** The criterion marked with the moment `at` (a level was chosen then). @param {any[]} list @param {string} crit @param {number} at */
  function mark(list, crit, at) {
    var id = MARK + crit;
    var rest = list.filter(c => c.id !== id);
    return add(rest, { id: id, at: at, crit: crit, text: '' });
  }

  /** Where a criterion's ▶ chip points: its mark, else its first comment; null when it has neither. @param {any[]} list @param {string} crit */
  function momentFor(list, crit) {
    var mine = sorted(list.filter(c => c.crit === crit));
    var own = mine.find(isMark);
    var at = own || mine[0];
    return at ? at.at : null;
  }

  /** The criterion tagged last, for the picker to light. @param {any[]} list */
  function lastCrit(list) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i].crit) return list[i].crit;
    return null;
  }

  /** Comments left worth keeping: a mark or a tagged moment keeps its place with no words, an untagged one needs some. @param {any[]} list */
  function kept(list) {
    return list.filter(c => isMark(c) || c.crit || String(c.text || '').trim());
  }

  /** The speeds one step either way. @param {number} rate @param {number} dir */
  function stepRate(rate, dir) {
    var i = RATES.indexOf(rate);
    if (i < 0) i = 0;
    return RATES[Math.max(0, Math.min(RATES.length - 1, i + dir))];
  }

  /** The part strip: each part with its share of the time, its words and its person's colour index.
      @param {{ id:string, name?:string, by?:string, speakers?:string[], ms?:number, keep?:number[][] }[]} parts
      @param {{ id:string, name:string, initials:string }[]} members
      @param {(p:any)=>number} lenOf @param {(p:any, n:number)=>string} labelOf */
  function strip(parts, members, lenOf, labelOf) {
    var total = parts.reduce((s, p) => s + lenOf(p), 0) || 1;
    return parts.map((p, i) => {
      var ms = lenOf(p);
      var ids = p.speakers && p.speakers.length ? p.speakers : p.by ? [p.by] : [];
      var names = ids.map(id => (members.find(m => m.id === id) || { name: '' }).name).filter(Boolean);
      return {
        id: p.id,
        n: i + 1,
        label: labelOf(p, i + 1),
        ms: ms,
        share: ms / total,
        who: names.join(' and '),
        by: p.by || ids[0] || '',
      };
    });
  }

  /** The part holding `ms` of the whole recording, as its index; -1 for none. @param {{ ms:number }[]} spans (length of each part) @param {number} ms */
  function partAt(spans, ms) {
    var at = 0;
    for (var i = 0; i < spans.length; i++) {
      if (ms < at + spans[i].ms || i === spans.length - 1) return i;
      at += spans[i].ms;
    }
    return -1;
  }

  /** Bars for the whole recording: n numbers 0–100 over the kept ranges, each with the part it came from.
      @param {{ part:any, from:number, to:number, offset:number }[]} segs @param {number} total @param {number} n
      @returns {{ h:number, part:any }[]} */
  function barsOf(segs, total, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var t0 = (i / n) * total;
      var t1 = ((i + 1) / n) * total;
      var seg = segs.find(s => t0 < s.offset + (s.to - s.from)) || segs[segs.length - 1];
      var peaks = (seg && seg.part.peaks) || [];
      var ms = (seg && seg.part.ms) || 1;
      var f0 = seg ? seg.from + (t0 - seg.offset) : 0;
      var f1 = seg ? seg.from + (t1 - seg.offset) : 0;
      var lo = Math.max(0, Math.min(peaks.length - 1, Math.floor((f0 / ms) * peaks.length)));
      var hi = Math.max(lo, Math.min(peaks.length - 1, Math.ceil((f1 / ms) * peaks.length) - 1));
      var top = 0;
      for (var k = lo; k <= hi && peaks.length; k++) top = Math.max(top, Number(peaks[k]) || 0);
      out.push({ h: peaks.length ? top : 8, part: seg ? seg.part : null });
    }
    return out;
  }

  /** Quiet stretches of a part, [startMs, endMs] in its file, read off its bars: under `quiet` for at least `min` ms.
      @param {{ ms:number, peaks?:number[], silences?:number[][] }} part @param {number} [min] @param {number} [quiet] */
  function silencesOf(part, min, quiet) {
    if (part.silences) return part.silences;
    var peaks = part.peaks || [];
    var per = peaks.length ? part.ms / peaks.length : 0;
    var out = [];
    var from = -1;
    for (var i = 0; i <= peaks.length; i++) {
      var q = i < peaks.length && peaks[i] < (quiet || 6);
      if (q && from < 0) from = i;
      if (!q && from >= 0) {
        if ((i - from) * per >= (min || 1500)) out.push([Math.round(from * per), Math.round(i * per)]);
        from = -1;
      }
    }
    return out;
  }

  /** Each part now, set against the parts sent the first time: the same part, one done again in its place, or one added.
      @param {{ id:string }[]} first @param {{ id:string }[]} now @returns {('same'|'redone'|'added')[]} */
  function compare(first, now) {
    return now.map((p, i) => (first.some(f => f.id === p.id) ? 'same' : i < first.length ? 'redone' : 'added'));
  }

  /** Where an earlier comment now falls: the part it was in (by place), how that part stands, and its time in the new recording.
      A same part keeps the comment's place in it; a part done again takes it to the part's start.
      @param {{ at:number }} c @param {any[]} first @param {any[]} now @param {(p:any)=>number} lenOf */
  function whereNow(c, first, now, lenOf) {
    var states = compare(first, now);
    var start = 0;
    var i = 0;
    while (i < first.length - 1 && c.at >= start + lenOf(first[i])) start += lenOf(first[i++]);
    var into = Math.min(lenOf(first[i] || { ms: 0 }), Math.max(0, c.at - start));
    var at = 0;
    for (var k = 0; k < Math.min(i, now.length); k++) at += lenOf(now[k]);
    var same = states[i] === 'same';
    var home = now.findIndex(p => first[i] && p.id === first[i].id);
    if (same && home >= 0) {
      at = 0;
      for (var j = 0; j < home; j++) at += lenOf(now[j]);
      return { at: at + into, part: home, state: 'same' };
    }
    return { at: at, part: Math.min(i, now.length - 1), state: states[i] || 'redone' };
  }

  /** Listening time of what changed: the parts done again or added. @param {any[]} now @param {string[]} states @param {(p:any)=>number} lenOf */
  function changedMs(now, states, lenOf) {
    return now.reduce((sum, p, i) => sum + (states[i] === 'same' ? 0 : lenOf(p)), 0);
  }

  return {
    compare: compare,
    whereNow: whereNow,
    changedMs: changedMs,
    barsOf: barsOf,
    silencesOf: silencesOf,
    RATES: RATES,
    MARK: MARK,
    parseClock: parseClock,
    sorted: sorted,
    isMark: isMark,
    newId: newId,
    add: add,
    edit: edit,
    remove: remove,
    mark: mark,
    momentFor: momentFor,
    lastCrit: lastCrit,
    kept: kept,
    stepRate: stepRate,
    strip: strip,
    partAt: partAt,
  };
})();

window.GraderAudioModel = GraderAudioModel; // bridge until the classic files that read it import it
