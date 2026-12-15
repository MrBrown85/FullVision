// @ts-check
/* What the Quiz Creator does (docs/plans/quiz-board-build-plan.md, Stage 2,
   slice C1; board Creator2), behind the quizCreator2 build switch: one open
   question at a time, its menus, the right-answer marks, Single Answer /
   Multiple Answers, the Points stepper, Done, Add Question, Copy, Move and
   Remove, and the Undo bar. Drawn by teacher/quiz-creator-draw.js; the
   builder (teacher/quiz-builder.js) keeps the model, the typing, validation
   and the save, which still happens with the assessment form's Save.

   A key changed on a question students have answered applies on Done, and
   the Undo bar names how many students' scores change, counted by the
   results screen's model on the tries the teacher can read: nothing here
   works out a grade. Removing an answered question asks first. Its own state
   is S.ui on the builder's model, so a new form starts clean. */
import { QuizCardDraw } from './quiz-card-draw.js';

export var QuizCreator = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {Document | null} */
  let wired = null;
  /** @type {WeakSet<object>} */
  let asked = new WeakSet(); // the quizzes, as opened, whose tries were asked for

  function _on() {
    let flags = /** @type {any} */ (window).BuildFlags;
    return !!flags && flags.on('quizCreator2');
  }
  function _S() {
    return api ? api.state() : null;
  }
  /* The creator's state on the builder's model. */
  function ui() {
    let S = _S();
    if (!S) return { menu: '', undo: null, was: null, changed: {}, ev: '', set: '', reading: false, unread: false };
    if (!S.ui) S.ui = { menu: '', undo: null, was: null, changed: {}, ev: '', set: '', reading: false, unread: false };
    return S.ui;
  }
  /** @param {string} k */
  function _q(k) {
    return _S().qs.find((/** @type {any} */ x) => x.k === k) || null;
  }
  /** @param {string} k */
  function _ix(k) {
    return _S().qs.findIndex((/** @type {any} */ x) => x.k === k);
  }
  /** @param {string} [sel] */
  function _draw(sel) {
    api.draw(sel);
  }
  function _tries() {
    let S = _S();
    let T = /** @type {any} */ (window).QuizTries;
    return S && S.aid && T ? T.get(S.cid, S.aid) : null;
  }

  /* Students who have sent this quiz, as the teacher can read it now. */
  function answeredCount() {
    let t = _tries();
    return t ? (t.students || []).filter((/** @type {any} */ s) => s.sent > 0).length : 0;
  }

  /* Before each drawing: what the open question was when it opened (its key
     and points are compared on Done), and the tries read again each time a
     quiz with answers is opened. Until they are read, no count is given. */
  function prepare() {
    _wire();
    let S = _S();
    let U = ui();
    if (!S || !S.picked) return;
    if (!S.open) U.was = null;
    else if (!U.was || U.was.k !== S.open) U.was = { k: S.open, q: structuredClone(_q(S.open)) };
    let T = /** @type {any} */ (window).QuizTries;
    let answered = S.qs.some((/** @type {any} */ x) => x.answered);
    if (answered && T && S.aid && !asked.has(S)) {
      asked.add(S);
      U.reading = true;
      T.load(S.cid, S.aid).then((/** @type {any} */ reply) => {
        U.reading = false;
        U.unread = !reply;
      });
    }
  }

  /* ── A changed key, and how many scores it moves ─────────────────────── */

  /** @param {any} x */
  function _keyOf(x) {
    return JSON.stringify([
      x.kind,
      Array.isArray(x.answer) ? x.answer.slice().sort() : x.answer,
      String(x.within).trim(),
      x.kind === 'short'
        ? [api.accepted(x).sort(), x.rules]
        : x.kind === 'number'
          ? QuizCreatorNumber.keyOf(x)
          : _own(x)
            ? _own(x).keyOf(x)
            : null,
    ]);
  }
  /** The file a kind with its own editor is kept by (Fill in the Blanks, Matching, Ordering, Text: T2 to T4, T8). The
   builder asks this too. @param {any} x */
  const _own = x =>
    /** @type {any} */ ({
      blanks: QuizCreatorBlanks,
      match: QuizCreatorMatch,
      order: QuizCreatorOrder,
      text: QuizCreatorLevel,
    })[x.kind];
  /* What a score is read from: the key and what the question is worth. */
  /** @param {any} x */
  function _scoredBy(x) {
    return _keyOf(x) + '|' + api.pts(x);
  }
  /* A card question in list_quiz's shape, for calc.js. */
  /** @param {any} x */
  function _asSaved(x) {
    let key = { answer: x.answer, tolerance: /** @type {number | null} */ (null), rules: x.rules };
    if (x.kind === 'short') key.answer = api.accepted(x);
    if (_own(x)) return _own(x).toSave(x, { id: x.id, kind: x.kind, points: api.pts(x), tag_id: x.tag, key: {} });
    const out = { id: x.id, kind: x.kind, points: api.pts(x), tag_id: x.tag, key: key };
    if (x.kind === 'number') {
      key.answer = Number(String(x.answer).trim());
      key.tolerance = String(x.within).trim() ? Number(String(x.within).trim()) : null;
      QuizCreatorNumber.toSave(x, out);
    }
    return out;
  }
  /* Students whose quiz total moves from was to now, read from the results
     screen's own model of each (teacher/quiz-results.js, calc.js's marking);
     null while their tries are not read. */
  /** @param {any} was @param {any} now */
  function _moved(was, now) {
    let S = _S();
    let R = /** @type {any} */ (window).QuizResults;
    if (!R || !now.id || ui().reading || ui().unread) return null;
    let saved = (/** @type {any[]} */ qs) => qs.map(_asSaved).filter(x => !!x.id);
    let before = R.model(S.cid, S.aid, null, saved(S.qs.map((/** @type {any} */ x) => (x.k === now.k ? was : x))));
    let after = R.model(S.cid, S.aid, null, saved(S.qs));
    if (!before || !after) return null;
    /** @type {Record<string, number>} */
    let had = {};
    before.students.forEach((/** @type {any} */ s) => (had[s.sid] = s.sug.total.earned));
    return after.students.filter((/** @type {any} */ s) => had[s.sid] !== s.sug.total.earned).length;
  }
  /* Students with an answer to one question. */
  /** @param {string | null} id */
  function _answeredBy(id) {
    let t = _tries();
    if (!t || !id) return null;
    return (t.students || []).filter((/** @type {any} */ s) =>
      (s.tries || []).some((/** @type {any} */ tr) =>
        (tr.answers || []).some((/** @type {any} */ a) => a.question_id === id),
      ),
    ).length;
  }

  /* Done: the open question closes. A key changed on an answered question
     is kept with an Undo naming how many scores change. Its k, or null. */
  function _commit() {
    let S = _S();
    let U = ui();
    let k = S.open;
    if (!k) return null;
    let now = _q(k);
    let was = U.was && U.was.k === k ? U.was.q : null;
    S.open = null;
    U.was = null;
    if (!now) return k;
    now.left = true;
    if (!now.answered || !was || _scoredBy(was) === _scoredBy(now)) return k;
    let n = _moved(was, now);
    let prev = structuredClone(S.qs);
    prev[_ix(k)] = was;
    let key = _keyOf(was) !== _keyOf(now);
    U.changed[k] = key ? 'Key Changed' : 'Points Changed';
    let moved =
      n == null ? '' : n ? ' ' + QuizCardDraw.plural(n, 'score changes.', 'scores change.') : ' No scores change.';
    let what = key ? ' key changed.' : ' points changed.';
    U.undo = { text: 'Question ' + (_ix(k) + 1) + what + moved, qs: prev, k: k, unchange: k };
    return k;
  }
  /** @param {string} text @param {any[]} prev @param {string} k */
  function _keep(text, prev, k) {
    ui().undo = { text: text, qs: prev, k: k };
  }
  /** @param {string} k */
  function _rowSel(k) {
    return '.quiz-row[data-k="' + k + '"]';
  }

  function _undo() {
    let S = _S();
    let U = ui();
    let u = U.undo;
    if (!u) return;
    S.qs = u.qs;
    if (u.ps) S.passages = u.ps;
    S.open = null;
    U.was = null;
    U.undo = null;
    if (u.unchange) delete U.changed[u.unchange];
    _draw(_q(u.k) ? _rowSel(u.k) : '.quiz-row');
  }

  /* ── Questions ───────────────────────────────────────────────────────── */

  /** @param {string} k */
  function _open(k) {
    let S = _S();
    if (S.open === k) return;
    _commit();
    QuizCreatorPassage.close(S);
    S.open = k;
    ui().undo = null;
    _draw('.quiz-edit[data-k="' + k + '"] .quiz-prompt');
  }
  /** @param {string} kind */
  function _add(kind) {
    let S = _S();
    _commit();
    QuizCreatorPassage.close(S);
    if (S.qs.length >= api.limits().questions) return _draw();
    let q = api.newQ(kind);
    S.qs.push(q);
    S.open = q.k;
    ui().undo = null;
    ui().ev = '';
    _draw('.quiz-edit[data-k="' + q.k + '"] .quiz-prompt');
  }
  /* A copy just after: new choices, the key following them by place. */
  /** @param {string} k */
  function _copy(k) {
    let S = _S();
    _commit();
    let q = _q(k);
    if (!q || S.qs.length >= api.limits().questions) return _draw();
    let prev = structuredClone(S.qs);
    let c = structuredClone(q);
    S.seq += 1;
    Object.assign(c, { k: 'n' + S.seq, id: null, answered: false, left: false });
    if (c.kind === 'choice') {
      /** @type {Record<string, string>} */
      let map = {};
      c.choices.forEach((/** @type {any} */ ch) => (ch.id = map[ch.id] = /** @type {any} */ (window).QuizData.newId()));
      c.answer = c.answer.map((/** @type {string} */ id) => map[id]);
    }
    S.qs.splice(_ix(k) + 1, 0, c);
    _keep('Question ' + (_ix(k) + 1) + ' copied.', prev, c.k);
    _draw(_rowSel(c.k));
  }
  /** @param {string} k @param {number} d */
  function _move(k, d) {
    let S = _S();
    _commit();
    let i = _ix(k);
    let prev = structuredClone(S.qs);
    // Under a passage, among its questions; under none, past the next question or passage.
    let j = QuizCreatorPassage.moveQ(S, i, d, true);
    if (j < 0) return _draw();
    _keep('Question ' + (i + 1) + ' moved ' + (d < 0 ? 'up' : 'down') + ' to ' + (j + 1) + '.', prev, k);
    _draw('.qz-item[data-k="' + k + '"] .qz-more');
  }
  /** @param {string} k */
  function _removeNow(k) {
    let S = _S();
    if (S.open && S.open !== k) _commit();
    let i = _ix(k);
    if (i < 0) return;
    let prev = structuredClone(S.qs);
    S.qs.splice(i, 1);
    if (S.open === k) S.open = null;
    ui().was = null;
    _keep('Question ' + (i + 1) + ' removed.', prev, k);
    _draw('.qz-undo button');
  }
  /* An answered question asks first: its answers stop counting and scores change. */
  /** @param {string} k */
  function _remove(k) {
    let q = _q(k);
    if (!q) return;
    if (!q.answered || !(/** @type {any} */ (window).showConfirm)) return _removeNow(k);
    let n = _answeredBy(q.id);
    let who = n == null ? 'Students’' : n === 1 ? '1 student’s' : n + ' students’';
    showConfirm(
      'Remove Question ' + (_ix(k) + 1) + '?',
      who + ' answers to it stop counting, and their scores change.',
      'Remove Question',
      'danger',
      () => _removeNow(k),
    );
  }

  return {
    bind: function (/** @type {any} */ readers) {
      api = readers;
      _wire();
    },
    ui: ui,
    prepare: prepare,
    answeredCount: answeredCount,
    on: _on,
    own: _own,
  };

  /* Wired below: the editor's own controls and the keyboard. */
  function _wire() {
    if (wired === document) return;
    wired = document;
    QuizCreatorPassage.wire();
    QuizCreatorKeys.wire(document, {
      on: _on,
      state: _S,
      ui: ui,
      q: _q,
      draw: _draw,
      api: function () {
        return api;
      },
      open: _open,
      add: _add,
      copy: _copy,
      move: _move,
      remove: _remove,
      undo: _undo,
      commit: _commit,
      rowSel: _rowSel,
    });
  }
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreator });
