// @ts-check
/* class-results-quiz.js: By Question on the Class Results panel for a quiz piece (Quiz Answers Board, slice G9).
   Item analysis as Schoology and Microsoft Forms show it: one row a question, in quiz order, with its
   number and stem, competency, how many had it Right, Partly Right and Not Right (a small stacked bar
   and the numbers), the share right, and the wrong answer picked most. A Text answer not assessed yet
   is "N to Assess". A row opens the quiz on that question: the quiz card's By Question when the
   quizCard build switch is on and the card is there, else the results screen (teacher/quiz-results.js).
   Reads the quiz through QuizResults.model, so a student's counted try (Best or Latest) is the one the
   results screen counts. Grades nothing and writes nothing. Text reaches the HTML only through esc. */
window.ClassResultsQuiz = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** @type {Record<string, boolean>} */
  const asked = {};

  /** A wrong answer as words, or '' when it has none to show.
   * @param {any} q @param {any} raw */
  function _wrongKey(q, raw) {
    if (!raw || raw.answer == null) return [];
    if (q.kind === 'choice') return Array.isArray(raw.answer) ? raw.answer.map(String) : [];
    if (q.kind === 'true_false')
      return [raw.answer === true ? 'True' : raw.answer === false ? 'False' : ''].filter(Boolean);
    if (q.kind === 'number' || q.kind === 'short') return [String(raw.answer)];
    return [];
  }

  /** The wrong answers this student's counted try gave to one question, by choice id, true or false, or number.
   * @param {any} q @param {any} s */
  function _wrongOf(q, s) {
    const t = s.sug.counted || s.sug.tries[s.sug.tries.length - 1];
    const raw = (s.row.tries || []).find(function (/** @type {any} */ x) {
      return x.attempt_id === t.attempt_id;
    });
    const a =
      raw &&
      (raw.answers || []).find(function (/** @type {any} */ x) {
        return x.question_id === q.id;
      });
    const keyed = (q.key || {}).answer || [];
    return _wrongKey(q, a).filter(function (/** @type {string} */ k) {
      return q.kind !== 'choice' || keyed.indexOf(k) < 0;
    });
  }

  /** How the students' counted tries answered one question.
   * @param {any} m @param {any} q */
  function _tally(m, q) {
    /** @type {Record<string, number>} */
    const picks = {};
    const n = { right: 0, partly: 0, wrong: 0, waiting: 0 };
    m.students.forEach(function (/** @type {any} */ s) {
      const t = s.sug.counted || s.sug.tries[s.sug.tries.length - 1];
      const r = t && t.questions[q.id];
      if (!r) return;
      const kind = /** @type {'right' | 'partly' | 'wrong' | 'waiting'} */ (
        r.result === 'right' || r.result === 'partly' || r.result === 'waiting' ? r.result : 'wrong'
      );
      n[kind]++;
      if (kind === 'wrong' || kind === 'partly')
        _wrongOf(q, s).forEach(function (/** @type {string} */ k) {
          picks[k] = (picks[k] || 0) + 1;
        });
    });
    const topId = Object.keys(picks).sort(function (x, y) {
      return picks[y] - picks[x];
    })[0];
    const choice =
      topId && q.kind === 'choice'
        ? (q.choices || []).find(function (/** @type {any} */ c) {
            return c.id === topId;
          })
        : null;
    return { n: n, top: topId ? { text: choice ? choice.text : topId, count: picks[topId] } : null };
  }

  /**
   * One row a question, from a QuizResults model: Right, Partly Right and Not Right counts of the
   * students' counted tries, Text answers waiting, the share right of those assessed, and the wrong
   * answer picked most (the first named wins a tie).
   * @param {any} m
   */
  function stats(m) {
    return (m.questions || []).map(function (/** @type {any} */ q, /** @type {number} */ i) {
      const t = _tally(m, q);
      const assessed = t.n.right + t.n.partly + t.n.wrong;
      const tag = (m.tags || []).find(function (/** @type {any} */ x) {
        return x.id === q.tag_id;
      });
      return {
        id: q.id,
        n: i + 1,
        prompt: String(q.prompt || ''),
        tag: tag ? tag.code || tag.name : 'No Competency',
        right: t.n.right,
        partly: t.n.partly,
        wrong: t.n.wrong,
        waiting: t.n.waiting,
        pct: assessed ? Math.round((100 * t.n.right) / assessed) : null,
        top: t.top,
      };
    });
  }

  /** @param {string} cls @param {string} sym @param {number} n @param {string} word */
  function _count(cls, sym, n, word) {
    return (
      '<span class="crq-n" title="' +
      esc(word) +
      '"><span class="quiz-mk ' +
      cls +
      '" aria-hidden="true">' +
      sym +
      '</span><span class="crq-fig">' +
      n +
      '</span></span>'
    );
  }

  /** @param {any} r @param {string} top */
  function _say(r, top) {
    return (
      'Question ' +
      r.n +
      ', ' +
      r.prompt +
      '. ' +
      r.right +
      ' Right, ' +
      r.partly +
      ' Partly Right, ' +
      r.wrong +
      ' Not Right' +
      (r.waiting ? ', ' + r.waiting + ' to Assess' : '') +
      (r.pct != null ? ', ' + r.pct + '% right' : '') +
      (top ? '. ' + top : '') +
      '. Open this question'
    );
  }

  /** The stacked bar: Right, Partly Right, Not Right, then waiting.
   * @param {any} r */
  function _bar(r) {
    const seg = function (/** @type {string} */ cls, /** @type {number} */ n) {
      return n ? '<i class="' + cls + '" style="flex:' + n + '"></i>' : '';
    };
    return (
      '<span class="crq-bar" aria-hidden="true">' +
      seg('is-right', r.right) +
      seg('is-partly', r.partly) +
      seg('is-wrong', r.wrong) +
      seg('is-waiting', r.waiting) +
      '</span>'
    );
  }

  /** @param {any} r @param {string} cid @param {string} aid */
  function _row(r, cid, aid) {
    const top = r.top ? 'Most Picked Wrong: “' + r.top.text + '” (' + r.top.count + ')' : '';
    const say = _say(r, top);
    return (
      '<li><button type="button" class="crq-row" data-crq-q="' +
      esc(r.id) +
      '" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(aid) +
      '" aria-label="' +
      esc(say) +
      '">' +
      '<span class="crq-q"><b>' +
      r.n +
      '</b><span class="crq-stem" title="' +
      esc(r.prompt) +
      '">' +
      esc(r.prompt) +
      '</span><span class="crq-tag">' +
      esc(r.tag) +
      '</span></span>' +
      _bar(r) +
      '<span class="crq-nums" aria-hidden="true">' +
      _count('is-right', '✓', r.right, 'Right') +
      _count('is-partly', '½', r.partly, 'Partly Right') +
      _count('is-wrong', '✗', r.wrong, 'Not Right') +
      (r.waiting ? '<span class="crq-wait">' + r.waiting + ' to Assess' + '</span>' : '') +
      '</span><span class="crq-pct" aria-hidden="true">' +
      (r.pct != null ? r.pct + '%' : '–') +
      '</span>' +
      '<span class="crq-top" aria-hidden="true">' +
      (top ? esc(top) : '') +
      '</span>' +
      '<svg class="crq-go" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 2.5L9.5 7 5 11.5"></path></svg>' +
      '</button></li>'
    );
  }

  /**
   * The By Question section for the open piece, or '' when it is not a quiz or its answers are not
   * read yet (they are asked for once, and the panel redraws when they land).
   * html-safe: every name, prompt and id through esc; otherwise numbers and this file's fixed markup.
   * @param {string} cid @param {any} a
   */
  function html(cid, a) {
    if (!G.QuizResults || !G.QuizResults.offered(cid, a)) return '';
    const m = G.QuizResults.model(cid, a.id);
    if (!m) {
      const key = cid + '|' + a.id;
      if (!asked[key] && G.QuizTries) {
        asked[key] = true;
        Promise.resolve(G.QuizTries.load(cid, a.id)).then(function () {
          if (G.ClassResults) G.ClassResults.refresh();
        });
      }
      return '';
    }
    const rows = stats(m);
    if (!rows.length) return '';
    return (
      '<section class="cr-sec crq"><div class="cr-sh"><h3>Results by Question <span>' +
      rows.length +
      (rows.length === 1 ? ' Question' : ' Questions') +
      '</span></h3><span class="crq-key" aria-hidden="true"><span class="quiz-mk is-right">✓</span> Right ' +
      '<span class="quiz-mk is-partly">½</span> Partly Right <span class="quiz-mk is-wrong">✗</span> Not Right</span></div>' +
      '<ol class="crq-list" aria-label="Results by Question">' +
      rows
        .map(function (/** @type {any} */ r) {
          return _row(r, cid, a.id);
        })
        .join('') +
      '</ol></section>'
    );
  }

  /** Open the quiz on one question.
   * @param {string} cid @param {string} aid @param {string} qid */
  function open(cid, aid, qid) {
    const card = G.QuizCardView;
    if (G.BuildFlags && G.BuildFlags.on('quizCard') && card && card.openQuestion) {
      card.openQuestion(cid, aid, qid);
      return;
    }
    if (!G.QuizResults || !G.QuizResults.open(cid, aid)) return;
    _land(cid, aid, qid);
    // The results screen draws again when its answers land: the question is found again then.
    Promise.all([G.QuizData.load(cid, aid), G.QuizTries.load(cid, aid)]).then(function () {
      _land(cid, aid, qid);
    });
  }

  /** Show By Question on the open results screen, with one question in focus.
   * @param {string} cid @param {string} aid @param {string} qid */
  function _land(cid, aid, qid) {
    const view = /** @type {HTMLElement | null} */ (document.querySelector('[data-quiz-view="question"]'));
    if (!view) return;
    if (view.getAttribute('aria-pressed') !== 'true') view.click();
    const m = G.QuizResults.model(cid, aid);
    const at = m
      ? m.questions.findIndex(function (/** @type {any} */ q) {
          return q.id === qid;
        })
      : -1;
    const item = /** @type {HTMLElement | null} */ (
      at >= 0 ? document.querySelectorAll('.quiz-q-list > li')[at] : null
    );
    if (!item) return;
    item.setAttribute('tabindex', '-1');
    item.scrollIntoView({ block: 'nearest' });
    item.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    const row = e.target instanceof Element ? e.target.closest('[data-crq-q]') : null;
    if (row)
      open(
        row.getAttribute('data-cid') || '',
        row.getAttribute('data-aid') || '',
        row.getAttribute('data-crq-q') || '',
      );
  });

  return { stats: stats, html: html, open: open };
})();
