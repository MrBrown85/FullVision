// @ts-check
/* A quiz's Text question on the student page, with Long Answer and Assessed by Level (Quiz Answers Board, Stage 4,
   slice T8; board Types2): the box, one line with Long Answer off; on a question assessed by level, Levels under it,
   which opens the four descriptors the teacher reads the answer against. Once returned, the level the answer was
   given, as the returned copy has it (student_submit.quiz_result, 2026120803): its name, coloured, and its descriptor.
   The level's name is constants.js's scoreLevelText, as every level the page shows. s/quiz-model.js reads the body
   and the level through bodyFrom and levelFrom; s/question-kinds.js draws the box and Levels; s/quiz-view.js the
   returned line. Text reaches the HTML only through esc. */
import { esc, icon16 } from '../shared/html.ts';
import type { QzLevelBody, QzReturnedQuestion } from './quiz-model.ts';

/** A question as these helpers read it: the shared question card hands over its own, with a body not yet read. */
type LevelQ = { id: string; kind: string; body?: unknown };

export const StudentQuizLevel = (function () {
  'use strict';

  const MAX = 300;
  const open: Record<string, boolean> = {}; // question id → Levels open, kept across the screen's redraws

  /** A level's name, "Proficient", or '' before constants.js is in (s/app.js loads it).*/
  const name = (n: number) => {
    const words = window.scoreLevelText;
    return words ? words(n, 0) : '';
  };

  /** A Text question's body as the reply sends it: { long, levels }, or null for neither.*/
  function bodyFrom(raw: unknown): QzLevelBody | null {
    const b = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as {
      long?: unknown;
      levels?: unknown;
    };
    const levels =
      Array.isArray(b.levels) &&
      b.levels.length === 4 &&
      b.levels.every((d: unknown) => typeof d === 'string' && d.trim())
        ? b.levels.map((d: string) => [...d.trim()].slice(0, MAX).join(''))
        : null;
    if (b.long !== false && !levels) return null;
    return { long: b.long !== false, levels: levels };
  }
  const byLevel = (q: LevelQ) => !!(q && q.kind === 'text' && q.body && (q.body as QzLevelBody).levels);

  /**
   * The level a returned answer was given, 1 to 4, or 0.
   **/
  const levelFrom = (q: LevelQ, v: unknown) =>
    byLevel(q) && typeof v === 'number' && [1, 2, 3, 4].indexOf(v) >= 0 ? v : 0;

  /** The question as the shared Text box reads it: one line with Long Answer off.*/
  const asText = <Q extends LevelQ>(q: Q) =>
    Object.assign({}, q, { options: { long: !(q.body && (q.body as QzLevelBody).long === false) } });

  /** A level's name as a coloured chip.*/
  const chip = (n: number) => '<span class="sp-quiz-lv l' + n + '">' + esc(name(n)) + '</span>';

  /* Levels, under the box of a question assessed by level: a button that opens the four descriptors. */
  // html-safe: descriptors and ids through esc; level names through chip
  function levels(q: LevelQ) {
    if (!byLevel(q)) return '';
    const shown = !!open[q.id];
    const id = 'q-' + q.id + '-lv';
    return (
      `<div class="sp-quiz-lvs"><button type="button" class="sp-quiz-link sp-quiz-lv-btn" data-act="quiz-levels" ` +
      `data-q="${esc(q.id)}" aria-expanded="${shown}" aria-controls="${esc(id)}">Levels` +
      icon16('<path d="M4.5 6.5L8 10l3.5-3.5"></path>') +
      '</button>' +
      `<ul class="sp-quiz-lv-list" id="${esc(id)}"${shown ? '' : ' hidden'}>` +
      (q.body as QzLevelBody)
        .levels!.map((d, i) => '<li>' + chip(i + 1) + '<span>' + esc(d) + '</span></li>')
        .join('') +
      '</ul></div>'
    );
  }

  /** The mark and word of a returned answer given a level, as s/quiz-view.js reads MARKS.*/
  const mark = (q: QzReturnedQuestion) => ({ word: name(q.level), mark: '', cls: 'l' + q.level });

  /** The line under a returned answer given a level: its name and its descriptor. '' with none.*/
  function line(q: QzReturnedQuestion) {
    if (!q.level || !byLevel(q)) return '';
    return (
      '<p class="sp-quiz-ra-lv">' +
      chip(q.level) +
      '<span class="sp-quiz-ra-lvd">' +
      esc((q.body as QzLevelBody).levels![q.level - 1]) +
      '</span></p>'
    );
  }

  /* Levels opened and shut where they are, and kept so for the next drawing. */
  function _click(e: Event) {
    const t = e.target as HTMLElement;
    const btn = t.closest ? (t.closest('[data-act="quiz-levels"]') as HTMLElement | null) : null;
    if (!btn) return;
    const qid = btn.getAttribute('data-q') || '';
    open[qid] = !open[qid];
    btn.setAttribute('aria-expanded', String(open[qid]));
    const list = btn.parentElement && btn.parentElement.querySelector('.sp-quiz-lv-list');
    if (list) list.toggleAttribute('hidden', !open[qid]);
  }
  document.addEventListener('click', _click);

  /* Demo Mode's sample (s/quiz.js): a written answer assessed by level, returned at Proficient. */
  const SAMPLE = {
    questions: [
      {
        id: 'dq13',
        kind: 'text',
        prompt: 'Use the plant data to explain what light does to how fast a plant grows.',
        points: 0,
        multiple: false,
        choices: null,
        body: {
          long: true,
          levels: [
            'Is beginning to use evidence from the data to explain a pattern.',
            'Uses some evidence from the data to explain a pattern, with growing consistency.',
            'Consistently uses evidence from the data to explain a pattern.',
            'Uses evidence from the data to explain a pattern, with depth, and connects it to other ideas.',
          ],
        },
      },
    ],
    keys: { dq13: { answer: null, tolerance: null, why: null } },
    answers: { dq13: 'The tray by the window grew 2 cm more each week, so more light made the plants grow faster.' },
    marks: { dq13: { earned: 0, result: 'level', level: 3 } },
  };

  return {
    SAMPLE: SAMPLE,
    bodyFrom: bodyFrom,
    byLevel: byLevel,
    levelFrom: levelFrom,
    asText: asText,
    levels: levels,
    mark: mark,
    line: line,
    name: name,
  };
})();

window.StudentQuizLevel = StudentQuizLevel; // bridge until the classic files that read it import it
