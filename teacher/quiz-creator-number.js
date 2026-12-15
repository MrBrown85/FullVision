// @ts-check
/* The Quiz Creator's Number With a Unit (docs/plans/quiz-board-build-plan.md, Stage 4, slice T5; board Types2): a
   Number's Unit, beside Right Answer and Within, and its switches: Fractions Accepted (shown when the right answer is a
   fraction over 2 to 16 and Within is empty, and while it is on), Unit Required (shown with a unit) and Missing Unit,
   Wrong or To Assess (shown with Unit Required). Once students have answered, what reads their typed answers stays as
   saved, as Type and Choices Locked: a saved unit can be reworded but not removed, and Fractions Accepted saved on stays
   on, its switch locked, so no answer typed as "9/4 cm" turns Wrong. The chip under them names every form the key
   takes: "Accepts 2.25, 9/4 or 2 1/4". Saved as save_quiz takes it (docs/decisions/2026-12-05-quiz-type-storage.md
   6): body { unit, fractions } when either is set, rules { unit_required, missing_unit } with a unit; shared/calc.js
   (quizNumberResult) marks it. The rows are all drawn and shown or hidden as the teacher types, so the box typed in
   keeps its focus. Part of the open question (teacher/quiz-creator-edit.js); its clicks come through
   teacher/quiz-creator-keys.js and its typing through the builder. Typed words reach the HTML only through esc. */
import { QUIZ_NUMBER_UNIT_MAX, quizNumberFigure, quizNumberFractions } from '../shared/quiz-number.js';
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { esc } from '../shared/html.js';

export const QuizCreatorNumber = (function () {
  'use strict';

  /* Made right for a Number: no unit, no Fractions, Unit Required off, Missing Unit To Assess (the board's). */
  /** @param {any} q */
  function fresh(q) {
    if (typeof q.unit !== 'string') q.unit = '';
    if (typeof q.fractions !== 'boolean') q.fractions = false;
    if (typeof q.unitReq !== 'boolean') q.unitReq = false;
    if (q.missing !== 'wrong') q.missing = 'assess';
  }

  /* From list_quiz's question: its body and rules. */
  /** @param {any} q @param {any} r */
  function fromSaved(q, r) {
    const b = r.body || {};
    const rules = (r.key && r.key.rules) || {};
    Object.assign(q, { unit: b.unit || '', fractions: b.fractions === true, unitReq: rules.unit_required === true });
    q.missing = rules.missing_unit === 'wrong' ? 'wrong' : 'assess';
    // As saved, for what students' typed answers were read with.
    q.unitWas = q.unit;
    q.fracWas = q.fractions;
  }

  /** The right answer's fractions while Fractions Accepted may be on: a fraction over 2 to 16, and no Within.
   * @param {any} q */
  function _forms(q) {
    const a = String(q.answer).trim();
    return a && !String(q.within).trim() ? quizNumberFractions(Number(a)) : null;
  }
  /** Fractions Accepted saved on, with answers: it stays on. @param {any} q */
  const _fracHeld = q => !!q.answered && !!q.fracWas;
  /** Fractions Accepted on, as it is saved: once on it stays on until the teacher turns it off (or for good once
   * answered), whatever Within and the right answer become. @param {any} q */
  const _fractions = q => _fracHeld(q) || !!q.fractions;
  /** Whether the Fractions Accepted row shows: for a right answer that is a fraction, or while it is on. @param {any} q */
  const _fracShown = q => !!_forms(q) || _fractions(q);
  const _unit = (/** @type {any} */ q) => quizTrim(q.unit);

  /** "Accepts 2.25, 9/4 or 2 1/4" with Fractions Accepted, else '' (the plain chip's words stand). @param {any} q */
  function rangeWords(q) {
    const f = _fractions(q) ? _forms(q) : null;
    if (!f) return '';
    const all = [quizNumberFigure(Number(String(q.answer).trim())), f.improper].concat(f.mixed ? [f.mixed] : []);
    return 'Accepts ' + all.slice(0, -1).join(', ') + ' or ' + all[all.length - 1];
  }

  /* What is wrong, beside the unit. */
  /** @param {any} q @param {{ field: string, text: string }[]} list */
  function problems(q, list) {
    if ([..._unit(q)].length > QUIZ_NUMBER_UNIT_MAX)
      list.push({ field: 'unit', text: 'A unit can be up to 20 characters.' });
    else if (q.answered && quizTrim(q.unitWas || '') && !_unit(q))
      list.push({
        field: 'unit',
        text: 'Students have answered this question, so its unit can be reworded but not removed.',
      });
  }

  /* As save_quiz takes it, into the question given, which it returns (a card question as calc.js reads it, for the
     Undo bar). */
  /** @param {any} q @param {any} into */
  function toSave(q, into) {
    const body = /** @type {{ unit?: string, fractions?: boolean }} */ ({});
    if (_unit(q)) body.unit = _unit(q);
    if (_fractions(q)) body.fractions = true;
    if (body.unit || body.fractions) into.body = body;
    if (body.unit) into.key.rules = { unit_required: !!q.unitReq, missing_unit: q.missing };
    return into;
  }

  /* The Unit box, beside Right Answer and Within. */
  // html-safe: the unit through esc
  /** @param {any} q @param {string} bad the drawing's mark for a field with a problem */
  function field(q, bad) {
    return (
      `<label class="qz-fld"><span class="qz-label">Unit</span><input type="text" class="qz-field qz-unitf" ` +
      `maxlength="${QUIZ_NUMBER_UNIT_MAX}" data-quiz-f="unit" data-k="${q.k}" ` +
      `value="${esc(q.unit)}"${bad}></label>`
    );
  }

  /* Fractions Accepted, Unit Required and Missing Unit, each drawn and hidden until it applies. */
  // html-safe: fixed words; the key is this device's
  /** @param {any} q */
  function switches(q) {
    const k = q.k;
    /** @param {string} v @param {string} name @param {boolean} on @param {boolean} shown @param {boolean} [held] */
    const sw = (v, name, on, shown, held) =>
      `<div class="qz-line" data-num="${v}"${shown ? '' : ' hidden'}><span class="qz-line-name" id="qz-${v}-${k}">` +
      `${name}</span><button type="button" class="qz-switch" role="switch" aria-checked="${on}" ` +
      `aria-labelledby="qz-${v}-${k}" data-qc="${v}" data-k="${k}"${held ? ' disabled' : ''}><span></span></button></div>`;
    const seg = [
      ['wrong', 'Wrong'],
      ['assess', 'To Assess'],
    ]
      .map(x => QuizCreatorEdit.seg('missing', k, x[0], q.missing === x[0]) + '>' + x[1] + '</button>')
      .join('');
    return (
      '<div class="qz-rules">' +
      sw('frac', 'Fractions Accepted', _fractions(q), _fracShown(q), _fracHeld(q)) +
      sw('unitReq', 'Unit Required', !!q.unitReq, !!_unit(q)) +
      `<div class="qz-line" data-num="missing"${_unit(q) && q.unitReq ? '' : ' hidden'}>` +
      `<span class="qz-line-name" id="qz-mu-${k}">Missing Unit</span>` +
      `<div class="qz-seg qz-seg-sm" role="radiogroup" aria-labelledby="qz-mu-${k}">${seg}</div></div></div>`
    );
  }

  /* A click on one of its own controls; false when it is not one. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    const at = '.quiz-edit[data-k="' + q.k + '"] ';
    if (qc === 'frac' && _fracHeld(q)) return true;
    if (qc === 'frac' || qc === 'unitReq') {
      q[qc === 'frac' ? 'fractions' : 'unitReq'] = !q[qc === 'frac' ? 'fractions' : 'unitReq'];
      draw(at + '[data-qc="' + qc + '"]');
    } else if (qc === 'missing' && (v === 'wrong' || v === 'assess')) {
      q.missing = v;
      draw(at + '[data-qc="missing"][data-v="' + v + '"]');
    } else return false;
    return true;
  }

  /* Typing (the builder's input): the unit is kept, and each row shows or hides as the answer, Within and the unit
     now allow (the builder rewrites the chip). */
  /** @param {any} q @param {string} f @param {string} v @param {HTMLElement} el */
  function typed(q, f, v, el) {
    if (f === 'unit') q.unit = v;
    const box = el.closest('.quiz-edit');
    if (!box) return;
    /** @type {[string, boolean][]} */
    const rows = [
      ['frac', _fracShown(q)],
      ['unitReq', !!_unit(q)],
      ['missing', !!_unit(q) && q.unitReq],
    ];
    rows.forEach(([n, shown]) => box.querySelector('[data-num="' + n + '"]')?.toggleAttribute('hidden', !shown));
  }

  /** What the key is, for the Undo bar's "the key changed": the unit and the switches. @param {any} q */
  function keyOf(q) {
    return [_unit(q), _fractions(q), !!q.unitReq, q.missing];
  }

  return {
    fresh: fresh,
    fromSaved: fromSaved,
    rangeWords: rangeWords,
    problems: problems,
    toSave: toSave,
    field: field,
    switches: switches,
    edit: edit,
    typed: typed,
    keyOf: keyOf,
  };
})();

window.QuizCreatorNumber = QuizCreatorNumber; // bridge until the classic files that read it import it
