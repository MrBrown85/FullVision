// @ts-check
/* grade-audio-model.js — the pure parts of grading a recording on the phone (docs/plans/audio-submissions-plan.md,
   slice A8; artboards 61 and 62). Nothing here touches the page or the data: the words a part row says, where a
   comment at a moment sits on the wave, the five seconds a comment hears again, the nudge, and which comments sit
   under which criterion. The time words come from RecordingModel (shared/recording-model.js). */
import { RecordingModel } from '../shared/recording-model.ts';

/** A recording as the card, the sheet and the player need it. */
export type GaRec = Pick<Recording, 'parts' | 'members'>;

export const MGradeAudioModel = (function () {
  'use strict';

  /** How much of the recording a comment hears again, and how far a nudge moves it, in ms. */
  const WINDOW_MS = 5000;
  const NUDGE_MS = 5000;
  const SKIP_MS = 10000;
  const SPEEDS = [1, 1.5, 2];

  function fmt(ms: number) {
    return RecordingModel.fmt(ms);
  }

  function clamp(n: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, n));
  }

  /** The first word of a name.*/
  function firstName(name: string) {
    return String(name || '')
      .trim()
      .split(/\s+/)[0];
  }

  /**
   * Who spoke a part, by first name: its speakers, else whoever recorded it.
   **/
  function whoOf(rec: GaRec, part: RecPart) {
    const ids = part.speakers && part.speakers.length ? part.speakers : part.by ? [part.by] : [];
    return ids
      .map(function (id: string) {
        const m = (rec.members || []).find(function (x) {
          return x.id === id;
        });
        return m ? firstName(m.name) : '';
      })
      .filter(Boolean)
      .join(' and ');
  }

  /**
   * The part's own name: "Opening", or '' while it is still "Part 3".
   **/
  function ownName(part: RecPart, n: number) {
    const name = String(part.name || '').trim();
    return name && name !== 'Part ' + n ? name : '';
  }

  /**
   * The parts as rows (artboard 61): "2 · Interview" over "Jordan · 4:05", "Playing" added on the one playing.
   *@param playingIndex  -1 when none
   */
  function partRows(rec: GaRec, playingIndex: number) {
    return (rec.parts || []).map(function (part, i) {
      const n = i + 1;
      const name = ownName(part, n);
      const who = whoOf(rec, part);
      const len = fmt(RecordingModel.partMs(part));
      return {
        id: part.id,
        index: i,
        title: name ? n + ' · ' + name : 'Part ' + n,
        line: (who ? who + ' · ' : '') + len + (i === playingIndex ? ' · Playing' : ''),
        playing: i === playingIndex,
        by: part.speakers && part.speakers[0] ? part.speakers[0] : part.by,
      };
    });
  }

  /**
   * "Part 2 · Interview · Jordan" for the comment sheet (artboard 62); an unnamed part is "Part 2 · Jordan".
   *@param at ms into the whole recording
   */
  function whereText(rec: GaRec, at: number) {
    const loc = RecordingModel.locate(rec.parts || [], at);
    if (!loc || !loc.part) return '';
    const n = loc.index + 1;
    const name = ownName(loc.part, n);
    const who = whoOf(rec, loc.part);
    return ['Part ' + n, name, who].filter(Boolean).join(' · ');
  }

  /** The moment a comment at `at` hears again: five seconds up to it.*/
  function windowOf(at: number) {
    return { from: Math.max(0, at - WINDOW_MS), to: at };
  }

  /** "5:01 to 5:06".*/
  function windowText(at: number) {
    const w = windowOf(at);
    return fmt(w.from) + ' to ' + fmt(w.to);
  }

  /**
   * A moment moved earlier (-1) or later (+1) by five seconds, kept inside the recording.
   **/
  function nudge(at: number, dir: number, total: number) {
    return clamp(at + dir * NUDGE_MS, 0, Math.max(0, total));
  }

  /**
   * A time on the wave, as a percent of its width.
   **/
  function percent(at: number, total: number) {
    return total > 0 ? clamp((at / total) * 100, 0, 100) : 0;
  }

  /**
   * A pin's name, as a screen reader says it: "Comment at 2:14, Communicating".
   **/
  function pinLabel(c: { at: number; crit: string | null }, names: Record<string, string>) {
    const name = c.crit ? names[c.crit] : '';
    return 'Comment at ' + fmt(c.at) + (name ? ', ' + name : '');
  }

  /**
   * Comments by criterion, each list in time order; General (no criterion) under ''.
   **/
  function byCriterion(comments: RecComment[]) {
    const out: Record<string, RecComment[]> = {};
    (comments || [])
      .slice()
      .sort(function (a, b) {
        return a.at - b.at;
      })
      .forEach(function (c) {
        const k = c.crit || '';
        (out[k] = out[k] || []).push(c);
      });
    return out;
  }

  /**
   * Bars for the whole recording, n of them, 0-100 each: the loudest of the part's own peaks under each slice,
   * with the part's kept ranges laid end to end as they play.
   **/
  function peaksOf(parts: RecPart[], n: number) {
    const segs = RecordingModel.segments(parts || []);
    const total = RecordingModel.total(parts || []);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * total;
      const b = ((i + 1) / n) * total;
      let top = 0;
      for (let k = 0; k < 3; k++) top = Math.max(top, peakAt(segs, a + ((b - a) * (k + 0.5)) / 3));
      out.push(top);
    }
    return out;
  }

  /**
   * The part's peak under timeline time t, 0 when the part has none.
   **/
  function peakAt(segs: AudioSegment[], t: number) {
    const seg = segs.find(function (s) {
      return t >= s.offset && t <= s.offset + (s.to - s.from);
    });
    const peaks = seg && seg.part.peaks;
    if (!peaks || !peaks.length || !(seg!.part.ms > 0)) return 0;
    const file = seg!.from + (t - seg!.offset);
    return Number(peaks[clamp(Math.floor((file / seg!.part.ms) * peaks.length), 0, peaks.length - 1)]) || 0;
  }

  /** The speed after this one: 1×, 1.5×, 2×, round again.*/
  function nextSpeed(rate: number) {
    const i = SPEEDS.indexOf(rate);
    return SPEEDS[(i + 1) % SPEEDS.length];
  }

  /** "1.5×".*/
  function speedText(rate: number) {
    return rate + '×';
  }

  /**
   * The lock screen's two lines: "Priya Kaur · Part 2" over the piece's name.
   **/
  function mediaTitles(index: number, student: string, piece: string) {
    return { title: student + ' · Part ' + (index + 1), artist: piece };
  }

  return {
    WINDOW_MS: WINDOW_MS,
    NUDGE_MS: NUDGE_MS,
    SKIP_MS: SKIP_MS,
    SPEEDS: SPEEDS,
    firstName: firstName,
    whoOf: whoOf,
    partRows: partRows,
    whereText: whereText,
    windowOf: windowOf,
    windowText: windowText,
    nudge: nudge,
    percent: percent,
    pinLabel: pinLabel,
    byCriterion: byCriterion,
    peaksOf: peaksOf,
    nextSpeed: nextSpeed,
    speedText: speedText,
    mediaTitles: mediaTitles,
    clamp: clamp,
  };
})();

window.MGradeAudioModel = MGradeAudioModel; // bridge until the classic files that read it import it
