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
import { QuizCardDraw } from './quiz-card-draw.ts';

export var QuizCreator = (function () {
  'use strict';

  let api: QzReaders = null!; // the builder's readers
  let wired: Document | null = null;
  let asked: WeakSet<object> = new WeakSet(); // the quizzes, as opened, whose tries were asked for

  function _on() {
    let flags = window.BuildFlags;
    return !!flags && flags.on('quizCreator2');
  }
  function _S() {
    return (api ? api.state() : null)!;
  }
  /* The creator's state on the builder's model. */
  function ui(): QzUi {
    let S = _S();
    if (!S) return { menu: '', undo: null, was: null, changed: {}, ev: '', set: '', reading: false, unread: false };
    if (!S.ui) S.ui = { menu: '', undo: null, was: null, changed: {}, ev: '', set: '', reading: false, unread: false };
    return S.ui!;
  }
  function _q(k: string) {
    return _S().qs.find(x => x.k === k) || null;
  }
  function _ix(k: string) {
    return _S().qs.findIndex(x => x.k === k);
  }
  function _draw(sel?: string) {
    api.draw(sel);
  }
  function _tries() {
    let S = _S();
    let T = window.QuizTries;
    return S && S.aid && T ? T.get(S.cid, S.aid) : null;
  }

  /* Students who have sent this quiz, as the teacher can read it now. */
  function answeredCount() {
    let t = _tries();
    return t ? (t.students || []).filter((s: QzTriesStudent) => s.sent > 0).length : 0;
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
    else if (!U.was || U.was.k !== S.open) U.was = { k: S.open, q: structuredClone(_q(S.open)!) };
    let T = window.QuizTries;
    let answered = S.qs.some(x => x.answered);
    if (answered && T && S.aid && !asked.has(S)) {
      asked.add(S);
      U.reading = true;
      T.load(S.cid, S.aid).then((reply: unknown) => {
        U.reading = false;
        U.unread = !reply;
      });
    }
  }

  /* ── A changed key, and how many scores it moves ─────────────────────── */

  function _keyOf(x: QzQuestion) {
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
   builder asks this too.*/
  const _own = (x: { kind: string }) =>
    (
      ({
        blanks: QuizCreatorBlanks,
        match: QuizCreatorMatch,
        order: QuizCreatorOrder,
        text: QuizCreatorLevel,
      }) as Record<
        string,
        typeof QuizCreatorBlanks | typeof QuizCreatorMatch | typeof QuizCreatorOrder | typeof QuizCreatorLevel
      >
    )[x.kind];
  /* What a score is read from: the key and what the question is worth. */
  function _scoredBy(x: QzQuestion) {
    return _keyOf(x) + '|' + api.pts(x);
  }
  /* A card question in list_quiz's shape, for calc.js. */
  function _asSaved(x: QzQuestion) {
    let key: Pick<QzKey, 'answer' | 'tolerance' | 'rules'> = { answer: x.answer, tolerance: null, rules: x.rules };
    if (x.kind === 'short') key.answer = api.accepted(x);
    if (_own(x))
      return _own(x).toSave(x, {
        id: x.id,
        kind: x.kind,
        points: api.pts(x),
        tag_id: x.tag,
        key: {} as QzKey,
      } as QzOut);
    const out = { id: x.id, kind: x.kind, points: api.pts(x), tag_id: x.tag, key: key } as QzOut;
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
  function _moved(was: QzQuestion, now: QzQuestion) {
    let S = _S();
    let R = window.QuizResults;
    if (!R || !now.id || ui().reading || ui().unread) return null;
    let saved = (qs: QzQuestion[]) => qs.map(_asSaved).filter(x => !!x.id) as QuizQuestion[];
    let before = R.model(S.cid, S.aid!, null, saved(S.qs.map(x => (x.k === now.k ? was : x))));
    let after = R.model(S.cid, S.aid!, null, saved(S.qs));
    if (!before || !after) return null;
    let had: Record<string, number> = {};
    before.students.forEach(s => (had[s.sid] = s.sug.total.earned));
    return after.students.filter(s => had[s.sid] !== s.sug.total.earned).length;
  }
  /* Students with an answer to one question. */
  function _answeredBy(id: string | null) {
    let t = _tries();
    if (!t || !id) return null;
    return (t.students || []).filter((s: QzTriesStudent) =>
      (s.tries || []).some((tr: QuizTryRow) => (tr.answers || []).some((a: QzTryAnswer) => a.question_id === id)),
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
  function _keep(text: string, prev: QzQuestion[], k: string) {
    ui().undo = { text: text, qs: prev, k: k };
  }
  function _rowSel(k: string) {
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

  function _open(k: string) {
    let S = _S();
    if (S.open === k) return;
    _commit();
    QuizCreatorPassage.close(S);
    S.open = k;
    ui().undo = null;
    _draw('.quiz-edit[data-k="' + k + '"] .quiz-prompt');
  }
  function _add(kind: string) {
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
  function _copy(k: string) {
    let S = _S();
    _commit();
    let q = _q(k);
    if (!q || S.qs.length >= api.limits().questions) return _draw();
    let prev = structuredClone(S.qs);
    let c = structuredClone(q);
    S.seq += 1;
    Object.assign(c, { k: 'n' + S.seq, id: null, answered: false, left: false });
    if (c.kind === 'choice') {
      let map: Record<string, string> = {};
      c.choices.forEach(ch => (ch.id = map[ch.id] = window.QuizData.newId()));
      c.answer = (c.answer as string[]).map((id: string) => map[id]);
    }
    S.qs.splice(_ix(k) + 1, 0, c);
    _keep('Question ' + (_ix(k) + 1) + ' copied.', prev, c.k);
    _draw(_rowSel(c.k));
  }
  function _move(k: string, d: number) {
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
  function _removeNow(k: string) {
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
  function _remove(k: string) {
    let q = _q(k);
    if (!q) return;
    if (!q.answered || !window.showConfirm) return _removeNow(k);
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
    bind: function (readers: QzReaders) {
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
