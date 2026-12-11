// @ts-check
/* grader-transcript-model.js — the pure parts of the transcript in the grader (A10b; boards 38, 39, 40).
   No page, no storage: sections by part, which line is lit at a time, where a comment's pin sits, how the
   engine's progress reads as a screen, the languages. teacher/grader-transcript.js draws it.

   A transcript is { by, lang, lines:[{ at, part, text }] }, `at` in ms on the whole recording's timeline. */
export const GraderTranscriptModel = (function () {
  'use strict';

  /** What the language menu offers: Whisper's codes, in the words a teacher knows. */
  var LANGS = [
    { code: 'en', name: 'English' },
    { code: 'fr', name: 'French' },
    { code: 'pa', name: 'Punjabi' },
    { code: 'zh', name: 'Mandarin' },
    { code: 'es', name: 'Spanish' },
    { code: 'hi', name: 'Hindi' },
  ];

  /** @param {string} code */
  function cleanLang(code) {
    return LANGS.some(l => l.code === code) ? code : 'en';
  }

  /** The transcript's lines in sections, one per part in play order. A line of a part not in the recording is left out.
      @param {{ id:string, name?:string, by?:string }[]} parts @param {{ at:number, part:string, text:string }[]} lines
      @param {(part:any, n:number) => string} label @param {(part:any) => string} who
      @returns {{ id:string, label:string, who:string, by:string, lines:{ i:number, at:number, text:string }[] }[]} i is the line's place in the flat list */
  function sections(parts, lines, label, who) {
    var flat = flatten(parts, lines);
    return parts
      .map(function (p, n) {
        return {
          id: p.id,
          label: label(p, n + 1),
          who: who(p),
          by: p.by || '',
          lines: flat
            .filter(function (l) {
              return l.part === p.id;
            })
            .map(function (l) {
              return { i: l.i, at: l.at, text: l.text };
            }),
        };
      })
      .filter(function (sec) {
        return sec.lines.length > 0;
      });
  }

  /** The lines of the parts shown, in time order, numbered 0… as the lit line and the pins know them.
      @param {{ id:string }[]} parts @param {{ at:number, part:string, text:string }[]} lines */
  function flatten(parts, lines) {
    var ids = parts.map(function (p) {
      return p.id;
    });
    return (lines || [])
      .filter(function (l) {
        return l && ids.indexOf(l.part) >= 0 && String(l.text || '').trim();
      })
      .slice()
      .sort(function (a, b) {
        return a.at - b.at;
      })
      .map(function (l, i) {
        return { i: i, at: l.at, part: l.part, text: l.text };
      });
  }

  /** The line being spoken at `ms`: the last that began at or before it; -1 before the first. @param {{ at:number }[]} flat time order @param {number} ms */
  function litAt(flat, ms) {
    var lit = -1;
    for (var i = 0; i < flat.length; i++) {
      if (flat[i].at <= ms) lit = i;
      else break;
    }
    return lit;
  }

  /** The line each comment falls in (the last that began at or before it; the first for a moment before them all).
      @param {{ at:number }[]} flat @param {{ id:string, at:number }[]} comments @returns {Record<number, string[]>} line → comment ids */
  function pinsAt(flat, comments) {
    /** @type {Record<number, string[]>} */ var out = {};
    if (!flat.length) return out;
    (comments || []).forEach(function (c) {
      var i = Math.max(0, litAt(flat, c.at));
      (out[i] = out[i] || []).push(c.id);
    });
    return out;
  }

  /** The engine's report as the progress rows show it.
      @param {{ stage:string, loaded?:number, total?:number, index?:number, count?:number } | null} p
      @param {(index:number) => string} partName what the part's row says it is writing out
      @returns {{ gettingReady:'doing'|'done', mb:number, loadedMb:number, writing:string, step:string, pct:number }} */
  function progressView(p, partName) {
    var total = (p && p.total) || 0;
    var loaded = (p && p.loaded) || 0;
    var mb = function (/** @type {number} */ n) {
      return Math.max(1, Math.round(n / 1e6));
    };
    if (!p || p.stage === 'model') {
      return {
        gettingReady: 'doing',
        mb: total ? mb(total) : 0,
        loadedMb: total ? Math.round(loaded / 1e6) : 0,
        writing: '',
        step: '',
        pct: total ? Math.min(100, ((loaded / total) * 100) | 0) : 0,
      };
    }
    var count = p.count || 1;
    var index = p.index || 1;
    return {
      gettingReady: 'done',
      mb: 0,
      loadedMb: 0,
      writing: 'Writing Out ' + partName(index),
      step: count > 1 ? 'Part ' + index + ' of ' + count : '',
      pct: (((index - 1) / count) * 100) | 0,
    };
  }

  /** Which of the two transcripts shows: the students' first, else the teacher's; `pick` is the teacher's choice when both exist.
      @param {any} students @param {any} mine @param {string|null} pick */
  function whichShows(students, mine, pick) {
    if (students && mine) return pick === 'mine' ? 'mine' : 'students';
    return students ? 'students' : mine ? 'mine' : 'none';
  }

  return {
    LANGS: LANGS,
    cleanLang: cleanLang,
    sections: sections,
    flatten: flatten,
    litAt: litAt,
    pinsAt: pinsAt,
    progressView: progressView,
    whichShows: whichShows,
  };
})();

window.GraderTranscriptModel = GraderTranscriptModel; // bridge until the classic files that read it import it
