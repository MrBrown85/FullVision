// @ts-check
/* The Quiz Creator's Text question (docs/plans/quiz-board-build-plan.md, Stage 4, slice T8; board Types2): Long
   Answer, and Assessed By Points or Level. By Level hides the Points stepper (the question is worth no points,
   shared/calc.js QUIZ_LEVEL_RULES) and shows the four Descriptors, filled from the competency's own wording
   (shared/competency-wording.js: the teacher's descriptor bank, else the BC curriculum bank's, else the BC scale's
   general wording) until the teacher types one. Offered on Competencies scoring outside a Letter class
   (quizLevelOffered); a question already by level keeps the choice so it can be put back. Saved as save_quiz takes it
   (docs/decisions/2026-12-05-quiz-type-storage.md 8): body { long: false } when Long Answer is off, { levels } By
   Level, none otherwise. Behind the quizTypes build switch. Its clicks come through teacher/quiz-creator-keys.js and
   its typing through the builder. Typed words reach the HTML only through esc. */
import { BuildFlags } from '../shared/build-flags.js';
import { QuizCreator } from './quiz-creator.js';
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { esc } from '../shared/html.js';

export const QuizCreatorLevel = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = {}; // the board's icons
  /** @type {any} */
  let P = null; // the drawing's shared pieces
  const MAX = 300;
  const NAMES = [1, 2, 3, 4].map(n => scoreLevelText(n, 0));

  /** The builder's readers, the board's icons and the drawing's pieces. */
  const bind = (/** @type {{ api: any, I: any, P: any }} */ kit) => void ({ api, I, P } = kit);
  const _flag = () => BuildFlags.on('quizTypes') && BuildFlags.on('quizCreator2');
  /** Assessed by level. @param {any} q */
  const on = q => q.kind === 'text' && !!q.byLevel;
  /** Whether Assessed By is drawn: offered here, or the question is by level already. @param {any} q */
  /** By Level offered on this quiz: Competencies scoring, outside a Letter class (calc.js quizLevelOffered). */
  const _here = () => quizLevelOffered(api.mode(), courseGradeMode(api.state().cid));
  const _offered = (/** @type {any} */ q) => _flag() && q.kind === 'text' && (on(q) || _here());

  /* Made right for a Text question: Long Answer on (as every Text answer's box is now), by points. */
  /** @param {any} q */
  function fresh(q) {
    if (typeof q.long !== 'boolean') q.long = true;
    if (typeof q.byLevel !== 'boolean') q.byLevel = false;
    if (!Array.isArray(q.levels)) q.levels = null;
  }

  /* From list_quiz's question: its body. Saved descriptors are the teacher's, kept as they are. */
  /** @param {any} q @param {any} r */
  function fromSaved(q, r) {
    const b = r.body || {};
    q.long = b.long !== false;
    q.byLevel = Array.isArray(b.levels) && b.levels.length === 4;
    q.levels = q.byLevel ? b.levels.slice() : null;
    q.levelsOwn = q.byLevel;
  }

  /** The competency's four descriptors, each one sentence of up to 300 characters, and whether the bank had loaded.
   * @param {string | null} tagId */
  function _wording(tagId) {
    const W = CompetencyWording;
    const tag = tagId ? getTagById(api.state().cid, tagId) : null;
    const got = [1, 2, 3, 4].map(n => W.levelWording(tag, n));
    return { levels: got.map(x => [...W.sentence(x.text)].slice(0, MAX).join('')), ready: got.every(x => x.ready) };
  }
  /* Until the teacher types one, the descriptors follow the competency, and fill again once the bank has loaded. */
  /** @param {any} q */
  function _follow(q) {
    if (!on(q) || (q.levelsOwn && q.levels) || (q.levelsTag === q.tag && q.levelsReady)) return;
    const w = _wording(q.tag);
    Object.assign(q, { levels: w.levels, levelsTag: q.tag, levelsReady: w.ready, levelsOwn: false });
    if (!w.ready) CompetencyWording.loadBank();
  }

  /* What is wrong, beside the descriptors, or beside the Competency menu. */
  /** @param {any} q @param {{ field: string, text: string }[]} list */
  function problems(q, list) {
    if (on(q) && (q.levels || []).some((/** @type {string} */ d) => !quizTrim(d) || [...quizTrim(d)].length > MAX))
      list.push({ field: 'levels', text: 'Write each level’s descriptor, up to 300 characters.' });
    // A level is evidence for a competency: with none, it would feed nothing.
    if (on(q) && !api.tags().some((/** @type {any} */ t) => t.id === q.tag))
      list.push({ field: 'tag', text: 'By Level needs a competency. Choose one, or choose Points.' });
    // Kept By Level where it is not offered (Points scoring, or a Letter class), it would feed nothing: Points it is.
    if (on(q) && !_here())
      list.push({
        field: 'assess',
        text: 'By Level counts only on Competencies scoring outside a Letter class. Choose Points.',
      });
  }

  /* As save_quiz takes it, into the question given, which it returns (a card question as calc.js reads it, for the
     Undo bar). By Level it is worth no points. */
  /** @param {any} q @param {any} into */
  function toSave(q, into) {
    _follow(q);
    const body = /** @type {{ long?: boolean, levels?: string[] }} */ ({});
    if (q.long === false) body.long = false;
    if (on(q)) body.levels = q.levels.map((/** @type {string} */ d) => quizTrim(d));
    if (body.long === false || body.levels) into.body = body;
    if (on(q)) into.points = 0;
    return into;
  }
  /** @param {any} q */
  const written = q => on(q);
  /** What the key is, for the Undo bar's "the key changed": By Level and its descriptors. @param {any} q */
  const keyOf = q => [on(q), on(q) ? q.levels : null];

  /* Typing (the builder's input): a descriptor is the teacher's from the first key. */
  /** @param {any} q @param {string} f @param {string} v @param {HTMLElement} el */
  function typed(q, f, v, el) {
    if (f !== 'desc' || !on(q)) return;
    q.levels[Number(el.dataset.j)] = v;
    q.levelsOwn = true;
  }

  /* A click on one of its own controls; false when it is not one. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    const at = '.quiz-edit[data-k="' + q.k + '"] ';
    if (qc === 'long') q.long = !q.long;
    else if (qc === 'assess' && (v === 'points' || v === 'level')) {
      if ((v === 'level') === on(q)) return true;
      if (v === 'level') q.ptsWas = q.points;
      else q.points = q.ptsWas || '1';
      q.byLevel = v === 'level';
      _follow(q);
    } else if (qc === 'pvlv') {
      QuizCreator.ui().pvLv = !QuizCreator.ui().pvLv;
      draw('[data-qc="pvlv"][data-k="' + q.k + '"]');
      return true;
    } else return false;
    draw(at + '[data-qc="' + qc + '"]' + (qc === 'assess' ? '[data-v="' + v + '"]' : ''));
    return true;
  }

  /** A level's name as a coloured chip. @param {number} n 0 to 3 */
  const _chip = n => '<span class="qz-lv l' + (n + 1) + '">' + esc(NAMES[n]) + '</span>';

  /* Long Answer, and By Level the Descriptors. '' with the switch off. */
  // html-safe: descriptors through esc; level names fixed
  /** @param {any} q */
  function body(q) {
    if (!_flag()) return '';
    _follow(q);
    const k = q.k;
    const long =
      `<div class="qz-rules"><div class="qz-line"><span class="qz-line-name" id="qz-long-${k}">Long Answer</span>` +
      `<button type="button" class="qz-switch" role="switch" aria-checked="${q.long !== false}" ` +
      `aria-labelledby="qz-long-${k}" data-qc="long" data-k="${k}"><span></span></button></div></div>`;
    if (!on(q)) return long;
    const rows = q.levels
      .map(
        (/** @type {string} */ d, /** @type {number} */ j) =>
          `<li class="qz-desc-row">${_chip(j)}<textarea class="qz-field qz-desc" rows="1" maxlength="${MAX}" ` +
          `data-quiz-f="desc" data-k="${k}" data-j="${j}" aria-label="${NAMES[j]} descriptor"` +
          `${j === 0 ? P.bad(q, 'levels') : ''}>${esc(d)}</textarea></li>`,
      )
      .join('');
    return (
      long +
      `<div class="qz-fld"><span class="qz-label" id="qz-desc-${k}">Descriptors</span>` +
      `<ul class="qz-descs" aria-labelledby="qz-desc-${k}">${rows}</ul></div>` +
      P.err(q, 'levels') +
      P.err(q, 'assess')
    );
  }

  /* Assessed By, Points or Level, in the foot beside the Competency menu. '' where it is not offered. */
  // html-safe: fixed words
  /** @param {any} q */
  function assessedBy(q) {
    if (!_offered(q)) return '';
    const seg = (/** @type {string} */ v, /** @type {string} */ label) =>
      QuizCreatorEdit.seg('assess', q.k, v, (v === 'level') === on(q)) + '>' + label + '</button>';
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-ab-${q.k}">Assessed By</span>` +
      `<div class="qz-seg" role="radiogroup" aria-labelledby="qz-ab-${q.k}"${P.bad(q, 'assess')}>` +
      seg('points', 'Points') +
      seg('level', 'Level') +
      '</div></div>'
    );
  }

  /* Preview as a Student: the answer box, tall with Long Answer, and By Level the Levels the student can open. */
  // html-safe: descriptors through esc
  /** @param {any} q */
  function preview(q) {
    const box =
      '<div class="qz-pv-line"><div class="qz-pv-box' + (q.long !== false ? ' is-tall' : '') + '"></div></div>';
    if (!on(q)) return box;
    _follow(q);
    const open = !!QuizCreator.ui().pvLv;
    const list = open
      ? '<ul class="qz-pv-descs">' +
        q.levels
          .map(
            (/** @type {string} */ d, /** @type {number} */ j) =>
              '<li>' + _chip(j) + '<span>' + esc(d) + '</span></li>',
          )
          .join('') +
        '</ul>'
      : '';
    return (
      box +
      `<div class="qz-pv-lv"><button type="button" class="qz-quiet" data-qc="pvlv" data-k="${q.k}" aria-expanded="${open}">` +
      `Levels<span class="qz-chev">${I.chev}</span></button>${list}</div>`
    );
  }

  return {
    bind: bind,
    on: on,
    fresh: fresh,
    fromSaved: fromSaved,
    problems: problems,
    toSave: toSave,
    written: written,
    keyOf: keyOf,
    typed: typed,
    edit: edit,
    body: body,
    assessedBy: assessedBy,
    preview: preview,
  };
})();

window.QuizCreatorLevel = QuizCreatorLevel; // bridge until the classic files that read it import it
