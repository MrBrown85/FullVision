// @ts-check
/* class-results-quiz.js: By Question on the Class Results panel for a quiz piece (Quiz Answers Board, slice G9).
   Item analysis as Schoology and Microsoft Forms show it: one row a question, in quiz order, with its
   number and stem, competency, how many had it Right, Partly Right and Not Right (a small stacked bar
   and the numbers), the share right, and the wrong answer picked most. A Text answer not assessed yet
   is "N to Assess". A row opens the quiz on that question: the quiz card's By Question when the
   quizCard build switch is on, else the results screen (teacher/quiz-results.js).
   Reads the quiz through QuizResults.model, so a student's counted try (Best or Latest) is the one the
   results screen counts. Grades nothing and writes nothing. Text reaches the HTML only through esc. */
import { esc } from '../shared/html.js';
import { quizAnswerText } from '../shared/quiz-try-rules.js';
import { quizBlankIds } from '../shared/quiz-blanks.js';
import { quizMatchItems, quizMatchWords } from '../shared/quiz-match.js';
import { quizOrderForm, quizOrderText } from '../shared/quiz-order.js';

export const ClassResultsQuiz = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** @type {Record<string, boolean>} */
  const asked = {};

  /** How the students' counted tries answered one question, from the card's own grouping (QuizCardGroups): the
   * counts of Right, Partly Right, Not Right and Text answers waiting, and the wrong answer picked most, counting only
   * answers marked Not Right (the first named wins a tie; a Text question names none). An answer that does not count for a student, or any answer on a
   * question Dropped for everyone, counts for no one. On a question given Full Points the answers are marked again
   * without that, so the counts are what the students really answered.
   * @param {any} m @param {any} q */
  function _tally(m, q) {
    const lay = G.QuizCardGroups.layout(m, q);
    if (q.for_everyone === 'full_points') {
      lay.es.forEach(function (/** @type {any} */ x) {
        if (x.r.result === 'out') return;
        const tries = x.s.row.tries.filter((/** @type {any} */ t) => t.attempt_id === x.attempt);
        x.r = G.QuizResults.markPlain(q, tries);
      });
    }
    const n = { right: 0, partly: 0, wrong: 0, waiting: 0, levels: [0, 0, 0, 0] };
    lay.es.forEach(function (/** @type {any} */ x) {
      const r = /** @type {string} */ (x.r.result);
      if (r === 'out') return;
      if (r === 'level') n.levels[x.r.level - 1]++;
      else n[r === 'right' || r === 'partly' || r === 'waiting' ? r : 'wrong']++;
    });
    if (q.kind === 'text') return { n: n, top: null };
    if (q.kind === 'blanks' || q.kind === 'match') return { n: n, top: _partTop(lay.es, q) };
    if (q.kind === 'order') return { n: n, top: _stepTop(lay.es, q) };
    /** @type {{ text: string, count: number }[]} */
    const wrong = [];
    lay.rows.forEach(function (/** @type {any} */ r) {
      (r.other ? r.others : [r]).forEach(function (/** @type {any} */ o) {
        // Only answers marked Not Right: one To Assess, or Partly Right, is no wrong pick.
        const wrongs = o.who.filter((/** @type {any} */ x) => x.r.result === 'wrong');
        if (o.id !== 'none' && wrongs.length) wrong.push({ text: o.text, count: wrongs.length });
      });
    });
    wrong.sort(function (x, y) {
      return y.count - x.count;
    });
    return { n: n, top: wrong[0] || null };
  }

  /** Ordering: the wrong neighbour placed most, "Charge laid → Trial": an item and the one an answer puts just after it
   * where the right order has another (calc.js says which items keep their neighbour), the first named wins a tie.
   * @param {any[]} es @param {any} q */
  function _stepTop(es, q) {
    /** @type {Record<string, { text: string, count: number }>} */
    const by = {};
    /** @type {{ text: string, count: number }[]} */
    const wrong = [];
    es.forEach(function (/** @type {any} */ x) {
      const said = x.r.result === 'out' || !x.a ? null : quizOrderForm(q, x.a.answer);
      if (!said) return;
      const kept = quizOrderRight(q, said, q.key || {}).ids;
      said.slice(0, -1).forEach(function (id, i) {
        if (kept.indexOf(id) >= 0) return;
        const k = id + '|' + said[i + 1];
        if (!by[k])
          wrong.push((by[k] = { text: quizOrderText(q, id) + ' → ' + quizOrderText(q, said[i + 1]), count: 0 }));
        by[k].count++;
      });
    });
    return wrong.sort((x, y) => y.count - x.count)[0] || null;
  }

  /** Fill in the Blanks and Matching: the word typed most in one blank, or the match picked most for one item, that
   * the key does not take there (calc.js says which blanks or items an answer has right), the first named wins a tie;
   * an empty blank or an item not matched is not a pick. A match reads "Chloroplast → Stores water".
   * @param {any[]} es @param {any} q */
  function _partTop(es, q) {
    const match = q.kind === 'match';
    const ids = match ? quizMatchItems(q.body).map(i => i.id) : quizBlankIds(q.body);
    const words = (/** @type {string} */ id, /** @type {string} */ said) =>
      match
        ? quizMatchWords(
            { choices: q.choices, body: { items: quizMatchItems(q.body).filter(i => i.id === id) } },
            { [id]: said },
          )
        : said;
    /** @type {Record<string, { text: string, count: number }>} */
    const by = {};
    /** @type {{ text: string, count: number }[]} */
    const wrong = [];
    es.forEach(function (/** @type {any} */ x) {
      if (x.r.result === 'out' || !x.a || !x.a.answer) return;
      const right = (match ? quizMatchRight : quizBlanksRight)(q, x.a.answer, q.key || {}).ids;
      ids.forEach(function (id) {
        const said = match ? String(x.a.answer[id] || '') : quizAnswerText(x.a.answer[id]);
        if (!said || right.indexOf(id) >= 0) return;
        const k = id + '|' + (match ? said : quizSpelled(said, (q.key && q.key.rules) || {}));
        if (!by[k]) wrong.push((by[k] = { text: words(id, said), count: 0 }));
        by[k].count++;
      });
    });
    return wrong.sort((x, y) => y.count - x.count)[0] || null;
  }

  /**
   * One row a question, from a QuizResults model: Right, Partly Right and Not Right counts of the
   * students' counted tries, Text answers waiting, the share right of those assessed, and the wrong
   * answer picked most.
   * @param {any} m
   */
  function stats(m) {
    const held = G.QuizData ? G.QuizData.get(m.cid, m.aid) : null;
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
        // The passage it sits under (slice T7), or ''.
        ps: (quizPassageOf(held, q) || { title: '' }).title,
        pic: StudentQuizPicture.from(q), // its picture (T6), or null
        tag: tag ? tag.name : '',
        dropped: q.for_everyone === 'dropped',
        full: q.for_everyone === 'full_points',
        right: t.n.right,
        partly: t.n.partly,
        wrong: t.n.wrong,
        waiting: t.n.waiting,
        // Assessed by level (T8): how many were given each level, and no share right.
        levels: quizByLevel(q) ? t.n.levels : null,
        pct: assessed && !quizByLevel(q) ? Math.round((100 * t.n.right) / assessed) : null,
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
    const under = r.ps ? 'under the passage ' + r.ps + ', ' : '';
    if (r.dropped) return 'Question ' + r.n + ', ' + under + r.prompt + '. Dropped. Open this question';
    return (
      'Question ' +
      r.n +
      ', ' +
      under +
      r.prompt +
      (r.pic ? ', with a picture' : '') +
      (r.full ? '. Full Points for everyone. ' : '. ') +
      (r.levels
        ? r.levels
            .map((/** @type {number} */ c, /** @type {number} */ i) => c + ' ' + scoreLevelText(i + 1, 0))
            .join(', ') + (r.wrong ? ', ' + r.wrong + ' No Answer' : '')
        : r.right + ' Right, ' + r.partly + ' Partly Right, ' + r.wrong + ' Not Right') +
      (r.waiting ? ', ' + r.waiting + ' to Assess' : '') +
      (r.pct != null ? ', ' + r.pct + '% right' : '') +
      (top ? '. ' + top : '') +
      '. Open this question'
    );
  }

  /** A level's count, named in words beside its colour (Text Assessed by Level): "Proficient 3", or "No Answer 1".
   * @param {string} cls @param {string} word @param {number} n */
  function _named(cls, word, n) {
    return (
      '<span class="crq-n"><i class="crq-sw ' +
      cls +
      '" aria-hidden="true"></i>' +
      esc(word) +
      '<span class="crq-fig">' +
      n +
      '</span></span>'
    );
  }

  /** The legend: Right, Partly Right and Not Right, and with a question by level its four levels and No Answer, each
   * colour named. @param {boolean} levels */
  function _key(levels) {
    const lv = [1, 2, 3, 4]
      .map(
        n => '<span class="crq-k"><i class="crq-sw is-level l' + n + '"></i>' + esc(scoreLevelText(n, 0)) + '</span>',
      )
      .join('');
    return (
      '<span class="crq-key" aria-hidden="true"><span class="quiz-mk is-right">✓</span> Right ' +
      '<span class="quiz-mk is-partly">½</span> Partly Right <span class="quiz-mk is-wrong">✗</span> Not Right' +
      (levels ? lv + '<span class="crq-k"><i class="crq-sw is-blank"></i>No Answer</span>' : '') +
      '</span>'
    );
  }

  /** The stacked bar: Right, Partly Right, Not Right, then waiting; by level, the four levels, No Answer, then waiting.
   * @param {any} r */
  function _bar(r) {
    const seg = function (/** @type {string} */ cls, /** @type {number} */ n) {
      return n ? '<i class="' + cls + '" style="flex:' + n + '"></i>' : '';
    };
    if (r.levels)
      return (
        '<span class="crq-bar" aria-hidden="true">' +
        r.levels.map((/** @type {number} */ c, /** @type {number} */ i) => seg('is-level l' + (i + 1), c)).join('') +
        seg('is-blank', r.wrong) +
        seg('is-waiting', r.waiting) +
        '</span>'
      );
    return (
      '<span class="crq-bar" aria-hidden="true">' +
      seg('is-right', r.right) +
      seg('is-partly', r.partly) +
      seg('is-wrong', r.wrong) +
      seg('is-waiting', r.waiting) +
      '</span>'
    );
  }

  /** A row's counts after its bar; then its share right and the wrong answer picked most, or by level (no share right,
   * no wrong answer) the named counts on a line of their own under the bar. @param {any} r @param {string} top */
  function _figures(r, top) {
    return (
      '<span class="crq-nums' +
      (r.levels ? ' crq-lvs' : '') +
      '" aria-hidden="true">' +
      (r.levels
        ? r.levels
            .map((/** @type {number} */ c, /** @type {number} */ i) =>
              _named('is-level l' + (i + 1), scoreLevelText(i + 1, 0), c),
            )
            .join('') + (r.wrong ? _named('is-blank', 'No Answer', r.wrong) : '')
        : _count('is-right', '✓', r.right, 'Right') +
          _count('is-partly', '½', r.partly, 'Partly Right') +
          _count('is-wrong', '✗', r.wrong, 'Not Right')) +
      (r.waiting ? '<span class="crq-wait">' + r.waiting + ' to Assess' + '</span>' : '') +
      '</span>' +
      (r.levels
        ? ''
        : '<span class="crq-pct" aria-hidden="true">' +
          (r.pct != null ? r.pct + '%' : '–') +
          '</span><span class="crq-top" title="' +
          esc(top) +
          '" aria-hidden="true">' +
          esc(top) +
          '</span>')
    );
  }

  /** The row's number, its question's words and its picture (T6), if it has one. @param {any} r @param {string} cid
   * @param {string} aid */
  // html-safe: the words through esc; the picture through StudentQuizPicture.thumb
  function _stem(r, cid, aid) {
    const words = esc(r.prompt);
    const pic = StudentQuizPicture.thumb(r.pic, { aid: aid, cid: cid });
    return `<span class="crq-q"><b>${r.n}</b><span class="crq-stem" title="${words}">${words}</span>${pic}`;
  }

  /** @param {any} r @param {string} cid @param {string} aid */
  function _row(r, cid, aid) {
    const top = r.top ? 'Most Picked Wrong: “' + r.top.text + '” (' + r.top.count + ')' : '';
    const say = _say(r, top);
    return (
      '<li><button type="button" class="crq-row' +
      (r.levels ? ' is-lv' : '') +
      '" data-crq-q="' +
      esc(r.id) +
      '" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(aid) +
      '" aria-label="' +
      esc(say) +
      '">' +
      _stem(r, cid, aid) +
      (r.tag ? '<span class="crq-tag" title="' + esc(r.tag) + '">' + esc(r.tag) + '</span>' : '') +
      (r.full ? '<span class="crq-tag">Full Points</span>' : '') +
      '</span>' +
      (r.dropped ? '<span class="crq-off">Dropped</span>' : _bar(r) + _figures(r, top)) +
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
      '</span></h3>' +
      _key(rows.some((/** @type {any} */ r) => !!r.levels)) +
      '</div>' +
      '<ol class="crq-list" aria-label="Results by Question">' +
      rows
        .map(function (/** @type {any} */ r, /** @type {number} */ i) {
          // A passage's title above the first of its questions.
          const head = r.ps && (i === 0 || rows[i - 1].ps !== r.ps);
          return (
            (head
              ? '<li class="crq-ps" aria-hidden="true">' + StudentQuizPassage.ICONS.book + esc(r.ps) + '</li>'
              : '') + _row(r, cid, a.id)
          );
        })
        .join('') +
      '</ol></section>'
    );
  }

  /** Open the quiz on one question: its card on Assignments, turned to By Question with that question picked, when
   * the quizCard build switch is on; else the results screen on By Question.
   * @param {string} cid @param {string} aid @param {string} qid */
  function open(cid, aid, qid) {
    if (G.QuizCardGrade && G.QuizCardGrade.on() && G.Router) {
      G.QuizCardGrade.show(aid, qid);
      G.Router.navigate('/assignments?course=' + encodeURIComponent(cid) + '&open=' + encodeURIComponent(aid));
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

window.ClassResultsQuiz = ClassResultsQuiz; // bridge until the classic files that read it import it
