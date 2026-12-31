// @ts-check
/* rec-transcript-model.js — the plain arithmetic behind Check With a
   Transcript on the student page (docs/plans/audio-submissions-plan.md, slice
   A10; artboards 35, 36 and 37). Pure functions: no page, no engine, nothing
   kept. The words of the screens are in s/rec-transcript-view.js. */
import type { RecTrView } from './rec-transcript.ts';
import type { RecTrPart, RecTrProgress } from './rec-transcript-run.ts';
/** One part's card on the transcript screen. */
export interface RecTrSection {
  part: RecPart;
  n: number;
  start: number;
  lines: RecTranscript['lines'];
}

export const RecTranscriptModel = (function () {
  'use strict';

  /** The languages the menu offers, the class's own first when it has one. */
  const LANGS = [
    ['en', 'English'],
    ['fr', 'French'],
    ['pa', 'Punjabi'],
    ['es', 'Spanish'],
    ['zh', 'Chinese'],
  ];

  /** The class's language from its name: French for French Immersion, else English. */
  function langFor(name: string) {
    return /fran[cç]ais|french|immersion|\bfi\b/i.test(String(name || '')) ? 'fr' : 'en';
  }

  function langName(code: string) {
    const hit = LANGS.filter(l => l[0] === code)[0];
    return hit ? hit[1] : 'English';
  }

  /** What this device is called on the screens: Phone, iPad, Tablet or Computer.*/
  function deviceWord(env: { ua?: string; platform?: string; touch?: number }) {
    const ua = String((env && env.ua) || '');
    const touch = Number(env && env.touch) || 0;
    if (/iPad/.test(ua) || (/Macintosh|MacIntel/.test(ua + ' ' + ((env && env.platform) || '')) && touch > 1))
      return 'iPad';
    if (/iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua))) return 'Phone';
    if (/Android/.test(ua)) return 'Tablet';
    return 'Computer';
  }

  /** Whole megabytes, never under 1.*/
  function mb(bytes: number) {
    return Math.max(1, Math.round(Number(bytes) / 1e6)) + ' MB';
  }

  /** A part's sound and cuts as one string: when it changes, a transcript made before it no longer fits.*/
  function signature(parts: RecPart[]) {
    return JSON.stringify((parts || []).map(p => [p.id, p.keep, p.ms]));
  }

  /**
   * The state of a run after one progress report from the engine.
   **/
  function fold(st: RecTrView, p: RecTrProgress) {
    const out = Object.assign({}, st);
    if (p.stage === 'model') {
      out.total = p.total;
      out.loaded = p.loaded;
      out.downloading = p.loaded! < p.total!;
      out.fetched = true;
    } else {
      out.downloading = false;
      out.index = p.index;
      out.count = p.count;
    }
    return out;
  }

  /**
   * Words for the second row: "Writing Out Interview" over "Part 2 of 3".
   *@param parts parts the engine was given
   **/
  function writing(st: RecTrView, parts: RecTrPart[], title: string) {
    const part = parts[(st.index || 1) - 1];
    const name = part && typeof part.name === 'string' ? part.name.trim() : '';
    return {
      what: 'Writing Out ' + (name || title || 'Your Recording'),
      of: st.count! > 1 ? 'Part ' + st.index + ' of ' + st.count : '',
    };
  }

  /** How full the bar is, 0 to 100: bytes while the tools come down, then the parts finished.*/
  function percent(st: RecTrView) {
    if (st.downloading && st.total) return Math.min(100, Math.trunc((st.loaded! / st.total) * 100));
    if (!st.count) return 0;
    return Math.min(100, Math.trunc(((st.index! - 1) / st.count) * 100));
  }

  /**
   * The transcript by part, in play order: [{ part, n, start, lines }].
   *@param M RecordingModel
   */
  function sections(rec: Recording, t: RecTranscript, M: typeof RecordingModel) {
    const lines = (t && t.lines) || [];
    return rec.parts.map(function (part: RecPart, i: number) {
      return {
        part: part,
        n: i + 1,
        start: Math.max(0, M.offsetOf(rec.parts, part.id)),
        lines: lines.filter(l => l.part === part.id),
      };
    });
  }

  /**
   * Which line is being spoken at `ms` on the timeline: the last one that has begun, or -1.
   * @param lines in time order
   **/
  function litIndex(lines: { at: number }[], ms: number) {
    let hit = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].at <= ms) hit = i;
      else break;
    }
    return hit;
  }

  return {
    LANGS: LANGS,
    langFor: langFor,
    langName: langName,
    deviceWord: deviceWord,
    mb: mb,
    signature: signature,
    fold: fold,
    writing: writing,
    percent: percent,
    sections: sections,
    litIndex: litIndex,
  };
})();

window.RecTranscriptModel = RecTranscriptModel; // bridge until the classic files that read it import it
