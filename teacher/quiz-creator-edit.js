// @ts-check
/* The Quiz Creator's open question and Preview as a Student
   (teacher/quiz-creator-draw.js, slice C1; board Creator2): the type menu,
   Type and Choices Locked, Single Answer / Multiple Answers, the right-answer
   marks, Explanation, the Competency menu, the Points stepper and Done.
   HTML out from the builder's model; text reaches the HTML only through esc. */
import { BuildFlags } from '../shared/build-flags.js';
import { QuizCardDraw } from './quiz-card-draw.js';
import { QuizCreator } from './quiz-creator.js';
import { esc } from '../shared/html.js';

export var QuizCreatorEdit = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = {}; // the board's icons
  /** @type {any} */
  let P = null; // the drawing's shared pieces: err, bad, tag, menu, radio, qMenu

  /** @param {any} readers @param {any} icons @param {any} pieces */
  function bind(readers, icons, pieces) {
    api = readers;
    I = icons;
    P = pieces;
  }
  function _ui() {
    return QuizCreator.ui();
  }
  /** @param {any} q */
  function _locked(q) {
    return !!q.answered;
  }

  /* "Accepts 12.4 to 12.6": the right answer's range in the teacher's figures; with Fractions Accepted its forms
     (teacher/quiz-creator-number.js). */
  /** @param {any} q */
  function _rangeWords(q) {
    if (QuizCreatorNumber.rangeWords(q)) return QuizCreatorNumber.rangeWords(q);
    let r = QuizCardDraw.range(String(q.answer).trim(), String(q.within).trim());
    if (!r) return '';
    return r[0] === r[1] ? 'Accepts ' + r[0] + ' Only' : 'Accepts ' + r[0] + ' to ' + r[1];
  }
  // html-safe: the typed numbers through esc; the unit and its switches through QuizCreatorNumber
  /** @param {any} q */
  function number(q) {
    // Number With a Unit (slice T5): its Unit and switches, behind quizTypes.
    let unit = BuildFlags.on('quizTypes') && BuildFlags.on('quizCreator2');
    /** @param {string} f @param {string} label @param {string} more */
    let box = function (f, label, more) {
      return (
        '<label class="qz-fld"><span class="qz-label">' +
        label +
        '</span><input type="text" inputmode="decimal" class="qz-field qz-numf" data-quiz-f="' +
        f +
        '" data-k="' +
        q.k +
        '" value="' +
        esc(f === 'answer' ? q.answer : q.within) +
        '"' +
        more +
        P.bad(q, f) +
        '></label>'
      );
    };
    return (
      '<div class="qz-nums">' +
      box('answer', 'Right Answer', '') +
      // Within left empty means exactly: the chip beside it says so ("Accepts 2.25 Only"), not grey words in the box.
      box('within', 'Within', '') +
      (unit ? QuizCreatorNumber.field(q, P.bad(q, 'unit')) : '') +
      '<span class="qz-chip is-range quiz-range" id="quiz-range-' +
      q.k +
      '">' +
      esc(_rangeWords(q)) +
      '</span></div>' +
      P.err(q, 'answer') +
      P.err(q, 'within') +
      (unit ? P.err(q, 'unit') + QuizCreatorNumber.switches(q) : '')
    );
  }

  /* One right-answer mark beside a choice: a round mark, or a square one for Multiple Answers. */
  // html-safe: choice words through esc; ids are this device's UUIDs
  /** @param {any} q @param {any} c @param {number} j */
  function _choiceRow(q, c, j) {
    let L = api.limits();
    let letter = String.fromCharCode(65 + j);
    let right = q.answer.indexOf(c.id) >= 0;
    let cantRm = _locked(q) || q.choices.length <= L.choicesMin;
    let key = q.multiple ? ' is-box" role="checkbox' : '" role="radio';
    let mark = esc('Right answer: ' + (c.text.trim() || 'Choice ' + letter));
    let at = `data-k="${q.k}" data-j="${j}"`;
    return (
      `<li class="qz-choice-row quiz-choice${right ? ' is-right' : ''}">` +
      `<button type="button" class="qz-key quiz-key${key}" aria-checked="${right}" data-qc="key" ${at} aria-label="${mark}"` +
      `${j === 0 ? P.bad(q, 'answer') : ''}><span class="qz-key-mark">${I.check}</span></button>` +
      // The box's name is its letter, shown beside it in the text's colour, not grey words inside it.
      `<label class="qz-choice-letter" for="qz-ch-${q.k}-${j}">${letter}</label>` +
      `<input type="text" class="qz-field qz-choice quiz-choice-text" id="qz-ch-${q.k}-${j}" maxlength="${L.choice}"` +
      ` data-quiz-f="choice" ${at} value="${esc(c.text)}" aria-label="Choice ${letter}">` +
      (right ? `<span class="qz-right">${I.check}Right</span>` : '') +
      `<button type="button" class="qz-icon" data-quiz-act="rmChoice" ${at} aria-label="Remove choice ${letter}"` +
      `${cantRm ? ' disabled' : ''}>${I.trash}</button></li>`
    );
  }

  /* A segment's opening tag, up to its last attribute: the caller ends it. */
  /** @param {string} qc @param {string} k @param {string} v @param {boolean} on @param {string} [more] */
  function _seg(qc, k, v, on, more) {
    return `<button type="button" class="qz-seg-btn${on ? ' is-on' : ''}${more || ''}" role="radio" aria-checked="${on}" data-qc="${qc}" data-k="${k}" data-v="${v}"`;
  }

  // html-safe: fixed words, and the choices through _choiceRow
  /** @param {any} q */
  function _choices(q) {
    let L = api.limits();
    let off = _locked(q) ? ' disabled' : '';
    return (
      '<div class="qz-sub"><span class="qz-label" id="qz-c-' +
      q.k +
      '">Choices</span><div class="qz-seg qz-seg-sm" data-locked="' +
      _locked(q) +
      '" role="radiogroup" aria-label="Right answers">' +
      _seg('several', q.k, '0', !q.multiple) +
      off +
      '>Single Answer</button>' +
      _seg('several', q.k, '1', !!q.multiple) +
      off +
      '>Multiple Answers</button></div></div><ul class="qz-choices" role="group" aria-labelledby="qz-c-' +
      q.k +
      '">' +
      q.choices.map((/** @type {any} */ c, /** @type {number} */ j) => _choiceRow(q, c, j)).join('') +
      '</ul>' +
      (!_locked(q) && q.choices.length < L.choicesMax
        ? '<button type="button" class="qz-quiet" data-quiz-act="addChoice" data-k="' +
          q.k +
          '">' +
          I.plus +
          'Add Choice</button>'
        : '') +
      P.err(q, 'choices') +
      P.err(q, 'answer')
    );
  }

  // html-safe: fixed words
  /** @param {any} q */
  function _trueFalse(q) {
    let opt = function (/** @type {string} */ w) {
      let on = q.answer === (w === 'True');
      return (
        _seg('tf', q.k, w, on, ' quiz-key') +
        ' data-quiz-tf="' +
        w +
        '"' +
        (w === 'True' ? P.bad(q, 'answer') : '') +
        '>' +
        w +
        '</button>'
      );
    };
    return (
      '<div class="qz-sub"><span class="qz-label" id="qz-r-' +
      q.k +
      '">Right Answer</span><div class="qz-seg" role="radiogroup" aria-labelledby="qz-r-' +
      q.k +
      '">' +
      opt('True') +
      opt('False') +
      '</div></div>' +
      P.err(q, 'answer')
    );
  }

  /* The bar: Question N, the type menu (off once answered), Type and Choices Locked, ⋯. */
  // html-safe: kinds' names through esc
  /** @param {any} q @param {number} i */
  function _bar(q, i) {
    let U = _ui();
    let kind = api.kinds().find((/** @type {any} */ x) => x.kind === q.kind) || { label: 'Question' };
    let items = api
      .kinds()
      .map((/** @type {any} */ x) =>
        P.radio('kind', q.k, x.kind, QuizCreatorDraw.icon(x.kind), x.label, x.kind === q.kind),
      )
      .join('');
    return (
      '<div class="qz-edit-bar"><span class="qz-edit-label" id="qz-e-' +
      q.k +
      '">Question ' +
      (i + 1) +
      '</span><span class="qz-anchor"><button type="button" class="qz-menu-btn qz-type" data-qc="menu" data-v="type" ' +
      'aria-haspopup="menu" aria-expanded="' +
      (U.menu === 'type') +
      '" aria-label="' +
      esc('Question type: ' + kind.label) +
      '"' +
      (_locked(q) ? ' disabled' : '') +
      '>' +
      QuizCreatorDraw.icon(q.kind) +
      '<span class="qz-mb-text">' +
      esc(kind.label) +
      '</span><span class="qz-chev">' +
      I.chev +
      '</span></button>' +
      P.menu('type', 'Question type', items) +
      '</span>' +
      (_locked(q) ? '<span class="qz-chip is-lock">' + I.lock + 'Type and Choices Locked</span>' : '') +
      '<span class="qz-edit-end">' +
      QuizCreatorPicture.addButton(q) +
      P.qMenu('edit', q, i) +
      '</span></div>'
    );
  }

  /* The Competency menu. */
  // html-safe: competency names through esc
  /** @param {any} q */
  function _tagField(q) {
    let tag = P.tag(q.tag);
    let k = q.k;
    let items =
      api
        .tags()
        .map((/** @type {any} */ t) => P.radio('tag', k, t.id, I.tag, t.name, !!tag && tag.id === t.id))
        .join('') + P.radio('tag', k, '', I.tag, 'No Competency', !tag);
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-t-${k}">Competency</span><span class="qz-anchor">` +
      `<button type="button" class="qz-menu-btn qz-tag" data-qc="menu" data-v="tag" data-quiz-f="tag" data-k="${k}" ` +
      `aria-haspopup="menu" aria-expanded="${_ui().menu === 'tag'}" aria-labelledby="qz-t-${k} qz-tn-${k}"` +
      `${P.bad(q, 'tag')}>` +
      `${I.tag}<span class="qz-mb-text" id="qz-tn-${k}">${esc(tag ? tag.name : 'No Competency')}</span>` +
      `<span class="qz-chev">${I.chev}</span></button>${P.menu('tag', 'Competency', items, ' is-up')}</span></div>`
    );
  }

  /* The Points stepper: a point at a time, from 0 to the most a question may be worth. */
  // html-safe: the typed points through esc
  /** @param {any} q */
  function _points(q) {
    let k = q.k;
    let p = api.pts(q);
    /** @param {string} d @param {string} label @param {boolean} off */
    let step = (d, label, off) =>
      `<button type="button" class="qz-step-btn" data-qc="step" data-k="${k}" data-v="${d}" aria-label="${label}"` +
      `${off ? ' disabled' : ''}>${d === '1' ? I.plus : I.minus}</button>`;
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-p-${k}">Points</span>` +
      `<div class="qz-step" role="group" aria-labelledby="qz-p-${k}">${step('-1', 'One point less', !(p > 0))}` +
      `<input type="text" inputmode="numeric" class="qz-step-val quiz-points" data-quiz-f="points" data-k="${k}" ` +
      `aria-labelledby="qz-p-${k}" value="${esc(q.points)}"${P.bad(q, 'points')}>` +
      `${step('1', 'One point more', p >= api.limits().points)}</div></div>`
    );
  }

  /* The foot: the Competency menu, the Points stepper and Done. */
  /** @param {any} q */
  function _foot(q) {
    return (
      `<div class="qz-edit-foot">${_tagField(q)}${QuizCreatorLevel.assessedBy(q)}${QuizCreatorLevel.on(q) ? '' : _points(q)}` +
      `<button type="button" class="qz-btn is-primary qz-done" data-qc="done" data-k="${q.k}">${I.check}Done</button>` +
      `</div>${P.err(q, 'tag')}${P.err(q, 'points')}`
    );
  }

  /* The open question. */
  // html-safe: every typed word through esc
  /** @param {any} q @param {number} i */
  function editor(q, i) {
    let L = api.limits();
    // The kinds with their own editor, none with an Explanation.
    let kit = q.kind === 'short' ? QuizCreatorShort : QuizCreator.own(q);
    let body =
      q.kind === 'choice'
        ? _choices(q)
        : q.kind === 'true_false'
          ? _trueFalse(q)
          : q.kind === 'number'
            ? number(q)
            : '';
    if (kit) body = kit.body(q);
    else if (q.kind !== 'text') {
      body +=
        '<label class="qz-fld"><span class="qz-label">Explanation</span><input type="text" class="qz-field" maxlength="' +
        L.why +
        '" data-quiz-f="why" data-k="' +
        q.k +
        '" value="' +
        esc(q.why) +
        '"></label>';
    }
    return (
      '<div class="qz-edit quiz-edit" role="group" aria-labelledby="qz-e-' +
      q.k +
      '" data-k="' +
      q.k +
      '">' +
      _bar(q, i) +
      // The box named by a label above it in the text's colour, as the Passage's Title and Text are, not by grey words.
      '<label class="qz-fld"><span class="qz-label">Question</span>' +
      '<textarea class="qz-field qz-prompt quiz-prompt" rows="1" maxlength="' +
      L.prompt +
      '" data-quiz-f="prompt" data-k="' +
      q.k +
      '" aria-label="Question ' +
      (i + 1) +
      '"' +
      P.bad(q, 'prompt') +
      '>' +
      esc(q.prompt) +
      '</textarea></label>' +
      P.err(q, 'prompt') +
      QuizCreatorPicture.block(q) +
      body +
      _foot(q) +
      '</div>'
    );
  }

  /* Preview as a Student: the questions as a student's phone shows them, nothing to press, no right answer. */
  // html-safe: prompts and choices through esc
  /** @param {any} S */
  function preview(S) {
    let items = S.qs.map(function (/** @type {any} */ q, /** @type {number} */ i) {
      let opts =
        q.kind === 'true_false'
          ? ['True', 'False']
          : q.kind === 'choice'
            ? q.choices.map((/** @type {any} */ c) => c.text)
            : null;
      let answer =
        q.kind === 'blanks'
          ? QuizCreatorBlanks.preview(q)
          : q.kind === 'text'
            ? QuizCreatorLevel.preview(q)
            : q.kind === 'match' || q.kind === 'order'
              ? (q.kind === 'match' ? QuizCreatorMatch : QuizCreatorOrder).preview(q)
              : opts
                ? '<ul class="qz-pv-opts' +
                  (q.multiple ? ' is-box' : '') +
                  '">' +
                  opts
                    .map((/** @type {string} */ t) => '<li><span class="qz-pv-dot"></span>' + esc(t) + '</li>')
                    .join('') +
                  '</ul>'
                : '<div class="qz-pv-line"><div class="qz-pv-box"></div>' +
                  (q.kind === 'number' && quizTrim(q.unit) && !q.unitReq // Unit Required: the student types it
                    ? '<span class="qz-pv-unit">' + esc(quizTrim(q.unit)) + '</span>'
                    : '') +
                  '</div>';
      return (
        QuizCreatorPassageDraw.pvHead(S, i) +
        '<li class="qz-pv-q"><div class="qz-pv-n">Question ' +
        (i + 1) +
        '</div><div class="qz-pv-p">' +
        esc(q.prompt) +
        '</div>' +
        QuizCreatorPicture.preview(q) +
        (q.multiple ? '<div class="qz-pv-n">Pick all that apply</div>' : '') +
        answer +
        '</li>'
      );
    });
    return (
      '<div class="qz-pv" aria-label="Preview as a Student"><ol class="qz-pv-list">' +
      (items.join('') || '<li class="qz-pv-q">No questions yet.</li>') +
      '</ol></div>'
    );
  }

  return { bind: bind, editor: editor, number: number, preview: preview, seg: _seg };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorEdit });
