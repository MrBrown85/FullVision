// @ts-check
/* grader-audio-model.js — the pure parts of grading a recording (docs/plans/audio-submissions-plan.md, A5): the
   comments at a moment, the moment a level click marks, the part strip's shares, a typed time, and the next
   speed. No page, no data layer: the controller (teacher/grader-audio.js) calls these and draws the answer.

   A comment is RecordingModel's RecComment { id, at, crit, text }: `at` is milliseconds into the whole
   recording, `crit` a criterion id or null. A level click made while the recording plays marks that criterion
   with the moment: a comment with the id "mk-<criterion>" and no words (one per criterion), so the rubric
   card's ▶ chip, the waveform's pin and the student's list all read the same row. */
/** A recording sent again: the first sending's parts, which changed, and how each part stands now. */
export interface AudioAgain {
  firstParts: RecPart[];
  states: ('same' | 'redone' | 'added')[];
  changed: number;
  firstDay: string;
  nowDay: string;
  nowAt: string;
  version?: string;
  base?: string;
}
/** A recording as the grader reads it: the data layer's recording plus the key and the again view. */
export type AudioRecView = Recording & {
  viewKey: string;
  again: AudioAgain | null;
  fullParts: RecPart[];
  parts: RecPart[];
};
/** The transcript panel's working state, kept on the open recording. */
export interface AudioTranscriptState {
  students: RecTranscript | null;
  mine: RecTranscript | null;
  open: boolean;
  pick: string | null;
  lang: string;
  flat: ReturnType<typeof GraderTranscriptModel.flatten>;
  lit: number;
  picked: number;
  scrolledAt: number;
  sig: string;
  box?: HTMLElement | null;
  error?: string;
}
/** What saving the typed comments reads of a recording (the grader's session, or the link card's). */
export type CommentSaver = Pick<AudioSession, 'cid' | 'aid' | 'sid' | 'comments' | 'dirty' | 'saveTimer'>;
/** The recording open in the grader (made in grader-audio-play.js `open`; the others read it). */
export interface AudioSession {
  key: string;
  cid: string;
  aid: string;
  sid: string;
  a: FvAssessment;
  st: FvStudent;
  rec: AudioRecView;
  parts: RecPart[];
  fullParts: RecPart[];
  members: RecMember[];
  segs: ReturnType<typeof RecordingModel.segments>;
  total: number;
  urls: Record<string, Promise<string>>;
  releases: (() => void)[];
  comments: RecComment[];
  crits: FvCriterion[];
  loop: { a: number | null; b: number | null };
  resumed: number | null;
  shown: Record<string, string | boolean>;
  player: AudioPlayerApi & { previewing?: { end: number; back: number; resume: boolean } | null };
  root: HTMLElement;
  tr: AudioTranscriptState;
  again?: AudioAgain | null;
  readOnly?: boolean;
  earlier?: string[];
  hover?: HTMLElement | null;
  hoverTimer?: ReturnType<typeof setTimeout>;
  pickerAt?: number | null;
  savedAt?: number;
  dirty?: boolean;
  saveTimer?: ReturnType<typeof setTimeout>;
}

export const GraderAudioModel = (function () {
  'use strict';

  var RATES = [1, 1.5, 2];
  var MARK = 'mk-';

  /** A time as the teacher types it: "2:14", "1:02:10" or plain seconds. Milliseconds, or null.
   */
  function parseClock(text: string) {
    var t = String(text || '').trim();
    if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(t)) return null;
    var p = t.split(':').map(Number);
    if (p.length > 1 && p.slice(1).some(n => n > 59)) return null;
    var s = p.reduce((sum, n) => sum * 60 + n, 0);
    return s * 1000;
  }

  function sorted<T extends { at: number }>(list: T[]): T[] {
    return list.slice().sort((x, y) => x.at - y.at);
  }

  /** A level's moment with no words. Words typed into one make it an ordinary comment under the same id, which the
      box being typed in holds.*/
  function isMark(c: RecComment | undefined) {
    return !!c && String(c.id).indexOf(MARK) === 0 && !String(c.text || '').trim();
  }

  function newId() {
    return 'cm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /**
   * The list with a comment added, in time order.
   **/
  function add(list: RecComment[], c: { at: number; crit?: string | null; text?: string; id?: string }) {
    var row = { id: c.id || newId(), at: Math.max(0, Math.round(c.at)), crit: c.crit || null, text: c.text || '' };
    return sorted(list.concat([row]));
  }

  function edit(list: RecComment[], id: string, patch: { at?: number; crit?: string | null; text?: string }) {
    return sorted(list.map(c => (c.id === id ? Object.assign({}, c, patch) : c)));
  }

  function remove(list: RecComment[], id: string) {
    return list.filter(c => c.id !== id);
  }

  /**
   * The criterion marked with the moment `at` (a level was chosen then). An earlier mark goes, unless it has words.
   **/
  function mark(list: RecComment[], crit: string, at: number) {
    var id = MARK + crit;
    const rest = list
      .filter(c => c.id !== id || !isMark(c))
      .map(c => (c.id === id ? Object.assign({}, c, { id: newId() }) : c));
    return add(rest, { id: id, at: at, crit: crit, text: '' });
  }

  /**
   * Where a criterion's ▶ chip points: its mark, else its first comment; null when it has neither.
   **/
  function momentFor(list: RecComment[], crit: string) {
    var mine = sorted(list.filter(c => c.crit === crit));
    var own = mine.find(isMark);
    var at = own || mine[0];
    return at ? at.at : null;
  }

  /** The criterion tagged last, for the picker to light.*/
  function lastCrit(list: RecComment[]) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i].crit) return list[i].crit;
    return null;
  }

  /** Comments left worth keeping: a mark or a tagged moment keeps its place with no words, an untagged one needs some.*/
  function kept(list: RecComment[]) {
    return list.filter(c => isMark(c) || c.crit || String(c.text || '').trim());
  }

  /**
   * The speeds one step either way.
   **/
  function stepRate(rate: number, dir: number) {
    var i = RATES.indexOf(rate);
    if (i < 0) i = 0;
    return RATES[Math.max(0, Math.min(RATES.length - 1, i + dir))];
  }

  /** The part strip: each part with its share of the time, its words and its person's colour index.
   */
  function strip<P extends { id: string; by?: string; speakers?: string[] }>(
    parts: P[],
    members: { id: string; name: string; initials: string }[],
    lenOf: (p: P) => number,
    labelOf: (p: P, n: number) => string,
  ) {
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

  /**
   * The part holding `ms` of the whole recording, as its index; -1 for none.
   * @param spans (length of each part)
   **/
  function partAt(spans: { ms: number }[], ms: number) {
    var at = 0;
    for (var i = 0; i < spans.length; i++) {
      if (ms < at + spans[i].ms || i === spans.length - 1) return i;
      at += spans[i].ms;
    }
    return -1;
  }

  /** Bars for the whole recording: n numbers 0–100 over the kept ranges, each with the part it came from.
   */
  function barsOf(
    segs: { part: RecPart; from: number; to: number; offset: number }[],
    total: number,
    n: number,
  ): { h: number; part: RecPart | null }[] {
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
   */
  function silencesOf(part: { ms: number; peaks?: number[]; silences?: number[][] }, min?: number, quiet?: number) {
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
   */
  function compare(first: { id: string }[], now: { id: string }[]): ('same' | 'redone' | 'added')[] {
    return now.map((p, i) => (first.some(f => f.id === p.id) ? 'same' : i < first.length ? 'redone' : 'added'));
  }

  /** Where an earlier comment now falls: the part it was in (by place), how that part stands, and its time in the new recording.
      A same part keeps the comment's place in it; a part done again takes it to the part's start.
     */
  function whereNow(c: { at: number }, first: RecPart[], now: RecPart[], lenOf: (p: RecPart) => number) {
    var states = compare(first, now);
    var start = 0;
    var i = 0;
    while (i < first.length - 1 && c.at >= start + lenOf(first[i])) start += lenOf(first[i++]);
    var into = Math.min(lenOf(first[i] || ({ ms: 0 } as RecPart)), Math.max(0, c.at - start));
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

  /**
   * Listening time of what changed: the parts done again or added.
   **/
  function changedMs<P>(now: P[], states: string[], lenOf: (p: P) => number) {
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
