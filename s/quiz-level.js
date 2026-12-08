// @ts-check
/* A quiz's Text question on the student page, with Long Answer and Assessed by Level (Quiz Answers Board, Stage 4,
   slice T8; board Types2): the box, one line with Long Answer off; on a question assessed by level, Levels under it,
   which opens the four descriptors the teacher reads the answer against. Once returned, the level the answer was
   given, as the returned copy has it (student_submit.quiz_result, 2026120803): its name, coloured, and its descriptor.
   The level's name is constants.js's scoreLevelText, as every level the page shows. s/quiz-model.js reads the body
   and the level through bodyFrom and levelFrom; s/question-kinds.js draws the box and Levels; s/quiz-view.js the
   returned line. Text reaches the HTML only through esc. */
window.StudentQuizLevel = (function () {
  'use strict';

  const MAX = 300;
  /** @type {Record<string, boolean>} */
  const open = {}; // question id → Levels open, kept across the screen's redraws

  /** A level's name, "Proficient", or '' before constants.js is in (s/app.js loads it). @param {number} n */
  const name = n => {
    const words = /** @type {any} */ (window).scoreLevelText;
    return words ? words(n, 0) : '';
  };

  /** A Text question's body as the reply sends it: { long, levels }, or null for neither. @param {unknown} raw */
  function bodyFrom(raw) {
    const b = /** @type {any} */ (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
    const levels =
      Array.isArray(b.levels) &&
      b.levels.length === 4 &&
      b.levels.every((/** @type {unknown} */ d) => typeof d === 'string' && d.trim())
        ? b.levels.map((/** @type {string} */ d) => [...d.trim()].slice(0, MAX).join(''))
        : null;
    if (b.long !== false && !levels) return null;
    return { long: b.long !== false, levels: levels };
  }
  /** @param {any} q */
  const byLevel = q => !!(q && q.kind === 'text' && q.body && q.body.levels);

  /** The level a returned answer was given, 1 to 4, or 0. @param {any} q @param {unknown} v */
  const levelFrom = (q, v) => (byLevel(q) && typeof v === 'number' && [1, 2, 3, 4].indexOf(v) >= 0 ? v : 0);

  /** The question as the shared Text box reads it: one line with Long Answer off. @param {any} q */
  const asText = q => Object.assign({}, q, { options: { long: !(q.body && q.body.long === false) } });

  /** A level's name as a coloured chip. @param {number} n */
  const chip = n => '<span class="sp-quiz-lv l' + n + '">' + esc(name(n)) + '</span>';

  /* Levels, under the box of a question assessed by level: a button that opens the four descriptors. */
  // html-safe: descriptors and ids through esc; level names through chip
  /** @param {any} q */
  function levels(q) {
    if (!byLevel(q)) return '';
    const shown = !!open[q.id];
    const id = 'q-' + q.id + '-lv';
    return (
      `<div class="sp-quiz-lvs"><button type="button" class="sp-quiz-link sp-quiz-lv-btn" data-act="quiz-levels" ` +
      `data-q="${esc(q.id)}" aria-expanded="${shown}" aria-controls="${esc(id)}">Levels` +
      '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
      'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4.5 6.5L8 10l3.5-3.5"></path></svg></button>' +
      `<ul class="sp-quiz-lv-list" id="${esc(id)}"${shown ? '' : ' hidden'}>` +
      q.body.levels
        .map(
          (/** @type {string} */ d, /** @type {number} */ i) =>
            '<li>' + chip(i + 1) + '<span>' + esc(d) + '</span></li>',
        )
        .join('') +
      '</ul></div>'
    );
  }

  /** The mark and word of a returned answer given a level, as s/quiz-view.js reads MARKS. @param {any} q */
  const mark = q => ({ word: name(q.level), mark: '', cls: 'l' + q.level });

  /** The line under a returned answer given a level: its name and its descriptor. '' with none. @param {any} q */
  function line(q) {
    if (!q.level || !byLevel(q)) return '';
    return (
      '<p class="sp-quiz-ra-lv">' +
      chip(q.level) +
      '<span class="sp-quiz-ra-lvd">' +
      esc(q.body.levels[q.level - 1]) +
      '</span></p>'
    );
  }

  /* Levels opened and shut where they are, and kept so for the next drawing. */
  /** @param {Event} e */
  function _click(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const btn = t.closest ? /** @type {HTMLElement | null} */ (t.closest('[data-act="quiz-levels"]')) : null;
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
