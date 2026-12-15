// @ts-check
/* The Quiz Creator's side column (docs/plans/quiz-board-build-plan.md,
   slice C2; board Creator2): Evidence by Competency as a table, each row a
   button that shows only its questions, and Quiz Settings as rows that open
   one at a time: Tries, Question Order, Shown on Return, Corrections and After
   Due Date. Corrections (H3, behind the quizCard and quizBlocks switches): Allow
   Corrections, and its Points Back, None, Half or All (Half when turned on, call
   6 of docs/decisions/2026-12-05-quiz-board-calls.md).

   The settings change through the builder's own actions (data-quiz-act set
   and toggle, data-action quizAfterDue, the Last Day's change), so they are
   kept and saved as before; Shown on Return's two switches are the
   creator's (teacher/quiz-creator-keys.js), onto today's one `shows`.
   A competency's question count is the one a level is suggested from:
   questions worth more than 0 points, three or more, or one assessed by level, which is enough alone (shared/calc.js,
   QUIZ_LEVEL_RULES). */
import { BuildFlags } from '../shared/build-flags.js';
import { QuizCardDraw } from './quiz-card-draw.js';
import { QuizCreatorLevel } from './quiz-creator-level.js';
import { esc } from '../shared/html.js';

export var QuizCreatorSide = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = {}; // the creator's icons

  const SEES = { grade: 'Grade', right: 'Grade, Right and Wrong', answers: 'Grade, Right and Wrong, Answers' };
  const BACKS = /** @type {Record<string, string>} */ ({
    none: 'On, No Points Back',
    half: 'On, Half Points Back',
    all: 'On, All Points Back',
  });
  const TRIES = { 1: 'One', 2: 'Two', 0: 'Unlimited' };

  /** @param {any} q */
  function _worth(q) {
    const n = api.pts(q);
    return isFinite(n) ? n : 0;
  }
  /** @param {any[]} qs */
  function _sum(qs) {
    return qs.reduce((a, q) => a + _worth(q), 0);
  }
  /** @param {string} v */
  function _matches(v) {
    return (/** @type {any} */ q) =>
      v === 'none' ? !api.tagOn(q.tag) : q.tag === v && (_worth(q) > 0 || QuizCreatorLevel.on(q));
  }

  /* ── Evidence by Competency ──────────────────────────────────────────── */

  /** @param {any} S @param {any} U @param {string} v @param {string} name @param {any[]} qs @param {number} need */
  // html-safe: competency names through esc
  function _evRow(S, U, v, name, qs, need) {
    const on = U.ev === v;
    const n = qs.length;
    const p = _sum(qs);
    const words = QuizCardDraw.plural(n, 'question', 'questions') + ', ' + QuizCardDraw.plural(p, 'point', 'points');
    return (
      `<li><button type="button" class="qz-ev${on ? ' is-on' : ''}${need > 0 ? ' is-short' : ''}" data-qc="ev" ` +
      `data-v="${esc(v)}" aria-pressed="${on}" aria-label="${esc(name + ': ' + words + '. Show only these')}">` +
      `<span class="qz-ev-name"><span>${esc(name)}</span>` +
      (need > 0 ? `<span class="qz-ev-need">${I.warn}Needs ${need} More</span>` : '') +
      `</span><span class="qz-ev-num is-q">${n}</span><span class="qz-ev-num">${p}</span></button></li>`
    );
  }

  /* The table: a row for each competency on the piece, No Competency when a question has none, and the total. */
  /** @param {any} S @param {any} U */
  function evidence(S, U) {
    const comps = api.mode() === 'competencies';
    const rows = api
      .tags()
      .map((/** @type {any} */ t) => {
        const qs = S.qs.filter(_matches(t.id));
        const need = comps && !qs.some(QuizCreatorLevel.on) ? api.minForSuggestion - qs.length : 0;
        return _evRow(S, U, t.id, t.name, qs, need);
      })
      .join('');
    const none = S.qs.filter(_matches('none'));
    return (
      '<section class="qz-panel" aria-labelledby="qz-ev-h"><h4 class="qz-panel-h" id="qz-ev-h">Evidence by Competency</h4>' +
      '<div class="qz-evt"><div class="qz-evt-head" aria-hidden="true"><span></span><span>Questions</span><span>Points</span></div>' +
      `<ul class="qz-evs">${rows}${none.length ? _evRow(S, U, 'none', 'No Competency', none, 0) : ''}</ul>` +
      `<div class="qz-evt-total"><span>Total</span><span class="qz-ev-num">${S.qs.length}</span>` +
      `<span class="qz-ev-num">${_sum(S.qs)}</span></div></div></section>`
    );
  }

  /* Whether a question shows in the list: all of them, or only those of the competency picked in the table. */
  /** @param {any} S @param {any} U @param {any} q */
  function shown(S, U, q) {
    /* A competency's list keeps its 0-point questions (the table counts only those worth points). */
    return !U.ev || q.k === S.open || (U.ev === 'none' ? _matches('none')(q) : q.tag === U.ev);
  }

  /* The line above a list that shows one competency's questions. */
  /** @param {any} S @param {any} U */
  // html-safe: the competency's name through esc
  function filterLine(S, U) {
    if (!U.ev || S.preview) return '';
    const tag = api.tags().find((/** @type {any} */ t) => t.id === U.ev);
    const what = U.ev === 'none' ? 'Questions With No Competency' : tag ? tag.name : '';
    return (
      `<div class="qz-filter" role="status"><span>Showing ${esc(what)}</span>` +
      `<button type="button" class="qz-link" data-qc="evAll">${I.back}Show All</button></div>`
    );
  }

  /* ── Quiz Settings ───────────────────────────────────────────────────── */

  /** @param {any} U @param {string} key @param {string} name @param {string} value @param {() => string} body @param {boolean} [must] */
  // html-safe: fixed names, values through esc
  function _row(U, key, name, value, body, must) {
    const open = U.set === key || !!must;
    return (
      `<div class="qz-set${open ? ' is-open' : ''}"><button type="button" class="qz-set-row" data-qc="set" ` +
      `data-v="${key}" aria-expanded="${open}"${open ? ` aria-controls="qz-set-${key}"` : ''}>` +
      `<span class="qz-set-text"><span class="qz-set-name">${name}</span><span class="qz-set-val">${esc(value)}</span></span>` +
      `<span class="qz-chev">${I.chev}</span></button>` +
      (open ? `<div class="qz-set-body" id="qz-set-${key}">${body()}</div>` : '') +
      '</div>'
    );
  }
  /** @param {string} field @param {string} label @param {[string, string][]} opts @param {string} chosen */
  // html-safe: fixed labels
  function _seg(field, label, opts, chosen) {
    return (
      `<div class="qz-seg" role="radiogroup" aria-label="${label}">` +
      opts
        .map(
          ([v, text]) =>
            `<button type="button" class="qz-seg-btn${v === chosen ? ' is-on' : ''}" role="radio" ` +
            `aria-checked="${v === chosen}" data-quiz-act="set" data-quiz-set="${field}" data-value="${v}">${text}</button>`,
        )
        .join('') +
      '</div>'
    );
  }
  /** @param {string} id @param {string} name @param {boolean} on @param {string} attrs */
  // html-safe: fixed names
  function _switchLine(id, name, on, attrs) {
    return (
      `<div class="qz-line"><span class="qz-line-name" id="qz-l-${id}">${name}</span><button type="button" ` +
      `class="qz-switch" role="switch" aria-checked="${!!on}" aria-labelledby="qz-l-${id}" ${attrs}><span></span></button></div>`
    );
  }

  /** @param {any} s */
  function _tries(s) {
    const many = s.tries !== 1;
    return (
      _seg(
        'tries',
        'Tries',
        [
          ['1', 'One'],
          ['2', 'Two'],
          ['u', 'Unlimited'],
        ],
        s.tries === 0 ? 'u' : String(s.tries),
      ) +
      (many
        ? '<div class="qz-sub"><span class="qz-line-name">Try Counted</span>' +
          _seg(
            'counts',
            'Try counted',
            [
              ['best', 'Best'],
              ['latest', 'Latest'],
            ],
            s.counts,
          ) +
          '</div>'
        : '')
    );
  }
  /** @param {any} s */
  function _shownOnReturn(s) {
    return (
      '<div class="qz-line"><span class="qz-line-name">Grade</span><span class="qz-line-fixed">Always</span></div>' +
      _switchLine('addTotal', 'Total Points', s.add_total, 'data-quiz-act="toggle" data-quiz-set="add_total"') +
      '<div class="qz-group">' +
      _switchLine('showRight', 'Right and Wrong', s.shows !== 'grade', 'data-qc="sees" data-v="right"') +
      _switchLine('showAns', 'Right Answers', s.shows === 'answers', 'data-qc="sees" data-v="answers"') +
      '</div>'
    );
  }

  /** Corrections: the switch, and while it is on, Points Back; once the teacher pressed Show Answers to Everyone on the
   * card, the day they did (it is never undone: a student may have seen the answers). @param {any} s @param {string} shown */
  // html-safe: fixed labels, the day through esc
  function _corrections(s, shown) {
    const back = BACKS[s.corrections] ? s.corrections : '';
    const opts = [
      ['none', 'None'],
      ['half', 'Half'],
      ['all', 'All'],
    ];
    return (
      _switchLine('fixSw', 'Allow Corrections', !!back, 'data-qc="fixes"') +
      (back
        ? '<div class="qz-sub"><span class="qz-line-name">Points Back</span><div class="qz-seg" role="radiogroup" ' +
          'aria-label="Points Back">' +
          opts
            .map(
              ([v, text]) =>
                `<button type="button" class="qz-seg-btn${v === back ? ' is-on' : ''}" role="radio" ` +
                `aria-checked="${v === back}" data-qc="back" data-v="${v}">${text}</button>`,
            )
            .join('') +
          '</div></div>'
        : '') +
      (shown
        ? '<div class="qz-line"><span class="qz-line-name">Answers Shown to Everyone</span>' +
          `<span class="qz-line-fixed">${esc(formatShortDate(shown.slice(0, 10)))}</span></div>`
        : '')
    );
  }
  /** Corrections waits for the rest of Stage 3: the quiz's card (quizCard) and late writers and corrections (quizBlocks). */
  function _correctionsOffered() {
    return BuildFlags.on('quizCard') && BuildFlags.on('quizBlocks');
  }

  /** @param {any} S */
  // html-safe: dates through esc
  function _after(S) {
    const s = S.settings;
    const until = s.accept_until ? formatShortDate(s.accept_until) : '';
    const opts = [
      ['stop', 'Closed'],
      ['until', until ? 'Open Until ' + until : 'Open Until a Day You Choose'],
      ['keep', 'Open'],
    ];
    if (s.after_due === 'term') opts.splice(2, 0, ['term', 'Open Until the Term Ends']);
    return (
      `<div class="qz-radios" role="radiogroup" aria-label="${esc('After the due date, ' + formatShortDate(api.due()))}">` +
      opts
        .map(
          ([v, text]) =>
            `<button type="button" class="qz-opt" role="radio" aria-checked="${s.after_due === v}" data-action="quizAfterDue" ` +
            `data-value="${v}"><span class="qz-radio"></span><span>${esc(text)}</span></button>`,
        )
        .join('') +
      '</div>' +
      (s.after_due === 'until'
        ? '<div class="qz-line"><label class="qz-line-name" for="quiz-accept-until">Last Day</label><input type="date" ' +
          `class="af-input qz-date" id="quiz-accept-until" data-action-change="quizAfterDueUntil" value="${esc(s.accept_until || '')}"></div>`
        : '') +
      (S.tried && !api.untilOk()
        ? '<p class="quiz-err" id="quiz-until-err" tabindex="-1">Choose the last day it stays open.</p>'
        : '')
    );
  }
  /** @param {any} s */
  function _afterValue(s) {
    if (!api.due()) return 'Open, No Due Date';
    if (s.after_due === 'until') return s.accept_until ? 'Open Until ' + formatShortDate(s.accept_until) : 'Open Until';
    if (s.after_due === 'term') return 'Open Until the Term Ends';
    return s.after_due === 'keep' ? 'Open' : 'Closed';
  }

  /** The Corrections row: Off, or its Points Back, and Answers Shown once fixing has ended. @param {any} S @param {any} U */
  function _correctionsRow(S, U) {
    const s = S.settings;
    const shown = S.aid ? QuizFixData.closed(S.cid, S.aid) : '';
    const value = (BACKS[s.corrections] || 'Off') + (shown ? ', Answers Shown' : '');
    return _row(U, 'fix', 'Corrections', value, () => _corrections(s, shown));
  }

  /** @param {any} S @param {any} U */
  function settings(S, U) {
    const s = S.settings;
    const order =
      s.shuffle_questions && s.shuffle_choices
        ? 'Shuffled'
        : s.shuffle_questions
          ? 'Questions Shuffled'
          : s.shuffle_choices
            ? 'Choices Shuffled'
            : 'Not Shuffled';
    const tries = TRIES[s.tries === 0 ? 0 : s.tries === 2 ? 2 : 1];
    const sees = /** @type {any} */ (SEES)[s.shows] || SEES.grade;
    return (
      '<section class="qz-panel" aria-labelledby="qz-set-h"><h4 class="qz-panel-h" id="qz-set-h">Quiz Settings</h4><div class="qz-sets">' +
      _row(
        U,
        'tries',
        'Tries',
        tries + (s.tries === 1 ? '' : s.counts === 'latest' ? ', Latest Counts' : ', Best Counts'),
        () => _tries(s),
      ) +
      _row(U, 'order', 'Question Order', order, () =>
        [
          _switchLine(
            'shufQ',
            'Shuffle Questions',
            s.shuffle_questions,
            'data-quiz-act="toggle" data-quiz-set="shuffle_questions"',
          ),
          _switchLine(
            'shufC',
            'Shuffle Choices',
            s.shuffle_choices,
            'data-quiz-act="toggle" data-quiz-set="shuffle_choices"',
          ),
        ].join(''),
      ) +
      _row(U, 'returned', 'Shown on Return', sees + (s.add_total ? ', Total' : ''), () => _shownOnReturn(s)) +
      (_correctionsOffered() ? _correctionsRow(S, U) : '') +
      (api.due()
        ? _row(U, 'after', 'After Due Date', _afterValue(s), () => _after(S), S.tried && !api.untilOk())
        : '<div class="qz-set"><div class="qz-set-row is-still"><span class="qz-set-text"><span class="qz-set-name">' +
          `After Due Date</span><span class="qz-set-val">${_afterValue(s)}</span></span></div></div>`) +
      '</div></section>'
    );
  }

  /* Shown on Return's switches onto today's one setting: Right Answers on takes Right and Wrong with it, Right and
     Wrong off takes Right Answers with it. */
  /** @param {string} shows @param {string} flip */
  function sees(shows, flip) {
    if (flip === 'answers') return shows === 'answers' ? 'right' : 'answers';
    return shows === 'grade' ? 'right' : 'grade';
  }

  /* Corrections need Right and Wrong shown (a student fixes what was Not Right): Allow Corrections on turns it on, and
     Right and Wrong off turns Corrections off. Points Back is Half when Corrections is turned on (call 6). */
  /** @param {any} s the settings @param {string} qc fixes (the switch), back (Points Back) or sees @param {string} v */
  function correct(s, qc, v) {
    if (qc === 'fixes') s.corrections = s.corrections ? null : 'half';
    if (qc === 'back' && BACKS[v]) s.corrections = v;
    if (qc === 'sees' && s.shows === 'grade') s.corrections = null;
    if (s.corrections && s.shows === 'grade') s.shows = 'right';
  }

  return {
    /** @param {any} readers @param {any} icons */
    bind: function (readers, icons) {
      api = readers;
      I = icons;
    },
    evidence: evidence,
    settings: settings,
    shown: shown,
    filterLine: filterLine,
    sees: sees,
    correct: correct,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorSide });
