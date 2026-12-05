// @ts-check
/* A confirmed grade whose suggestion moved, in the quiz's card (Quiz Answers Board, slice G5; Overrides, Letter and
   Math10 of the board; docs/decisions/2026-12-05-quiz-board-calls.md, "What it does not change").

   Confirm turns suggestions nobody has scored yet into scores. When an override or a drop later moves a confirmed
   score's suggestion, the score stays as it was and the card says so: "Now Proficient" with Use It on the level,
   Update N Levels on the student, "· N Changed" on the card's line, and Update and Return N, which lists each move
   before it goes. A level the teacher picked by hand is never moved. Re-return needs nothing of its own:
   Grader.confirmQuiz writes through setLevel / setPoints, and a write on a returned grade makes it a draft again
   (GradeState.afterWrite), so the student is "to return".

   What moves is Grader's: GraderWork.quizConfirmPlan works the cells out (a cell Confirm wrote that the suggestion has
   moved from carries `replaces`) and Grader.confirmQuiz writes them; this file only splits that plan into the cells
   that are new (Confirm) and the ones that moved (Update), and draws the words. Nothing here works out a grade.
   Text reaches the HTML only through esc. Dark until the quizCard build switch is on. */
window.QuizCardUpdate = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const _made = new WeakMap(); // a card's view → its split, worked out once a draw
  /** @type {Record<string, { only: boolean, said: string }>} */
  const F = {}; // aid → what this page has on that card: the Changed filter, and the words after an Update and Return
  const _f = (/** @type {string} */ aid) => F[aid] || (F[aid] = { only: false, said: '' });
  /** @param {number} n @param {string} one @param {string} many */
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  /** @param {any} c a plan cell */
  const _key = c => c.sid + '|' + c.key;

  /* A confirm row with some of its cells left out: `drop` holds "sid|tag" and "sid|points". */
  /** @param {any} r @param {Set<string>} drop */
  const _cut = (r, drop) =>
    Object.assign({}, r, {
      levels: (r.levels || []).filter((/** @type {any} */ l) => !drop.has(r.sid + '|' + l.tagId)),
      points: drop.has(r.sid + '|points') ? null : r.points,
    });

  /**
   * One quiz's plans: the full plan Confirm used to be, split into `confirm` (cells with no score yet) and `update`
   * (cells Confirm wrote that the suggestion has moved from), and who has changed: a moved cell, or a counted try
   * that marks differently from the one confirmed. A student whose cells are all up to date but whose confirmed
   * try is not the one that counts (a later identical try under Latest) is changed too, until it is confirmed.
   * @param {any} m QuizResults.model
   */
  function split(m) {
    const rows = G.QuizResults.confirmRows(m);
    const full = G.GraderWork.quizConfirmPlan(m.cid, m.aid, rows);
    const stale = new Set(),
      fresh = new Set(),
      staleSids = new Set(),
      freshSids = new Set();
    full.cells.forEach((/** @type {any} */ c) => {
      (c.replaces ? stale : fresh).add(_key(c));
      (c.replaces ? staleSids : freshSids).add(c.sid);
    });
    const changed = m.students
      .filter(
        (/** @type {any} */ s) =>
          s.sug.tries.length && !s.locked && ((s.confirmed && s.changedSince) || staleSids.has(s.sid)),
      )
      .map((/** @type {any} */ s) => s.sid);
    const confirm = G.GraderWork.quizConfirmPlan(
      m.cid,
      m.aid,
      rows
        .filter((/** @type {any} */ r) => !((r.prior || staleSids.has(r.sid)) && !freshSids.has(r.sid)))
        .map((/** @type {any} */ r) => _cut(r, stale)),
    );
    const update = G.GraderWork.quizConfirmPlan(
      m.cid,
      m.aid,
      rows
        .filter((/** @type {any} */ r) => staleSids.has(r.sid) || changed.indexOf(r.sid) >= 0)
        .map((/** @type {any} */ r) => _cut(r, fresh)),
    );
    return { confirm: confirm, update: update, changed: changed, stale: staleSids };
  }

  /** The plan cut down to some of its cells (and the students they belong to), for one student or one level.
   * @param {any} plan @param {(c: any) => boolean} keep @param {string} sid */
  function _narrow(plan, keep, sid) {
    return Object.assign({}, plan, {
      cells: plan.cells.filter(keep),
      marks: plan.marks.filter((/** @type {any} */ mk) => mk.sid === sid),
    });
  }

  /** Whether this class holds grades until Return, so an update waits as a draft. @param {string} cid */
  function _holds(cid) {
    const k = G.getReturnSettings ? G.getReturnSettings(cid) : null;
    return !!k && !!k.student_page && G.GradeState.holds(k);
  }

  /** Who an Update and Return would return: the drafts waiting, and the returned students whose grade the update
   * makes a draft. @param {any} m @param {any} sp */
  function _returning(m, sp) {
    if (!_holds(m.cid)) return [];
    const sent = m.students
      .filter((/** @type {any} */ s) => s.sug.tries.length && !s.locked)
      .map((/** @type {any} */ s) => s.sid);
    const out = G.GraderWork.draftsReturned(m.cid, m.aid, sent).slice();
    sp.update.cells.forEach((/** @type {any} */ c) => {
      if (out.indexOf(c.sid) < 0) out.push(c.sid);
    });
    return out;
  }

  /** What a level reads as. @param {number} level @param {number} mod */
  const _word = (level, mod) => String(G.scoreLevelText(level, mod || 0));

  /** One move of an update, in words: "Sam, Data Patterns: Developing to Proficient". @param {any} m @param {any} c */
  function _move(m, c) {
    const s = m.students.find((/** @type {any} */ x) => x.sid === c.sid);
    const who = s ? s.first : '';
    if (!m.points) {
      const tag = m.tags.find((/** @type {any} */ t) => t.id === c.key);
      return (
        who +
        ', ' +
        (tag ? tag.name : 'Competency') +
        ': ' +
        _word(c.replaces.score, c.replaces.mod) +
        ' to ' +
        _word(c.level, c.mod)
      );
    }
    if (G.isCompletionScored(m.a))
      return (
        who +
        ': ' +
        (c.replaces.score > 0 ? 'Complete' : 'Incomplete') +
        ' to ' +
        (c.points > 0 ? 'Complete' : 'Incomplete')
      );
    return who + ': ' + G.formatPoints(c.replaces.score) + ' to ' + G.formatPoints(c.points);
  }

  /** The unit a card's words use. @param {any} m */
  const _unit = m => (m.points ? ['Score', 'Scores'] : ['Level', 'Levels']);

  /** @param {any} v the card's view (QuizCardGrade.read) */
  const split_ = v => {
    if (!_made.has(v)) _made.set(v, v.split || split(v.m));
    return _made.get(v);
  };

  /* ── What the card draws ───────────────────────────────────── */

  /** The Update button of the card's bar: Update and Return N where the class holds grades, else Update N Levels.
   * @param {any} v */
  function bar(v) {
    const m = v.m;
    const sp = split_(v);
    const f = _f(m.aid);
    const said = f.said
      ? '<div class="quiz-undo quiz-grade-said" role="status"><span>' + esc(f.said) + '</span></div>'
      : '';
    if (m.a.isDraft || !sp.changed.length) return said;
    const { btn, icons } = G.QuizCardGradeDraw.kit;
    const cells = sp.update.cells.length;
    const back = _returning(m, sp).length;
    const word = cells
      ? back
        ? 'Update and Return ' + back
        : 'Update ' + plural(cells, _unit(m)[0], _unit(m)[1])
      : 'Update ' + plural(sp.changed.length, 'Student', 'Students');
    return said + btn('quiz-grade-btn', 'data-qu="update"', back ? 'send' : 'check', word);
  }

  /** The list's "N Changed Students" line with Show All, while the filter is on. @param {any} v */
  function only(v) {
    const f = _f(v.m.aid);
    const n = split_(v).changed.length;
    if (!f.only || !n) return '';
    return (
      '<li class="quiz-grade-only"><span>' +
      esc(plural(n, 'Changed Student', 'Changed Students')) +
      '</span><button type="button" class="quiz-grade-link" data-qu="all">' +
      G.QuizCardGradeDraw.kit.icons.list +
      'Show All</button></li>'
    );
  }

  /** The students the list shows: all, or the changed ones. @param {any} v */
  function shown(v) {
    const f = _f(v.m.aid);
    const ch = split_(v).changed;
    return f.only && ch.length ? v.m.students.filter((/** @type {any} */ s) => ch.indexOf(s.sid) >= 0) : v.m.students;
  }

  /** A level whose confirmed score has moved: what it is now, and Use It. @param {any} v @param {any} c a cell of the student */
  function cell(v, c) {
    const sp = split_(v);
    const x = sp.update.cells.find((/** @type {any} */ y) => y.sid === v.s.sid && y.key === c.tagId);
    if (!x) return '';
    return (
      '<span class="quiz-grade-nowrow"><span class="quiz-grade-now">Now ' +
      esc(_word(x.level, x.mod)) +
      '</span>' +
      G.QuizCardGradeDraw.kit.btn(
        'quiz-grade-link',
        'data-qu="use" data-sid="' + esc(x.sid) + '" data-key="' + esc(x.key) + '"',
        'check',
        'Use It',
      ) +
      '</span>'
    );
  }

  /** On one student: Update N Levels when two or more have moved, or Update to 8 / 10 on a score. @param {any} v */
  function student(v) {
    const sp = split_(v);
    const mine = sp.update.cells.filter((/** @type {any} */ c) => c.sid === v.s.sid);
    if (!mine.length || v.m.a.isDraft) return '';
    const m = v.m;
    if (!m.points && mine.length < 2) return '';
    const word = !m.points
      ? 'Update ' + plural(mine.length, 'Level', 'Levels')
      : G.isCompletionScored(m.a)
        ? 'Update to ' + (mine[0].points > 0 ? 'Complete' : 'Incomplete')
        : 'Update to ' + G.QuizCardGradeDraw.kit.outOf(mine[0].points, m.a.maxPoints);
    return (
      '<div class="quiz-grade-update">' +
      G.QuizCardGradeDraw.kit.btn('quiz-grade-btn', 'data-qu="mine" data-sid="' + esc(v.s.sid) + '"', 'check', word) +
      '</div>'
    );
  }

  /* ── Acting ────────────────────────────────────────────────── */

  /** Write some of the update's cells now, and say how many in the bar, with Undo. @param {any} v @param {any} plan @param {string} sid @param {string} [focus] */
  function _write(v, plan, sid, focus) {
    const done = G.Grader.confirmQuiz(
      v.m.cid,
      v.m.aid,
      _narrow(plan, () => true, sid),
    );
    done.word = 'updated';
    G.QuizCardGrade.state(v.m.aid).done = done;
    G.QuizCardGrade.redraw(v.m.aid, focus || '[data-qg="undo"]');
  }

  /** The students an Update and Return would return that need no ask, and the words that list the moves.
   * @param {any} v @param {any} sp @param {number} back */
  function _askText(v, sp, back) {
    const m = v.m;
    const moves = sp.update.cells.map((/** @type {any} */ c) => _move(m, c));
    const list =
      moves.length > 4
        ? moves.slice(0, 4).join('. ') + '. And ' + (moves.length - 4) + ' more.'
        : moves.join('. ') + '.';
    const tail = moves.length ? list + ' ' : 'Nothing visible moves. ';
    return (
      tail +
      (back
        ? 'Then return ' + m.a.title + ' to ' + plural(back, 'student', 'students') + '?'
        : 'Students see the update at once.') +
      (m.points ? '' : ' Levels you picked yourself stay as they are.')
    );
  }

  /** Update, or Update and Return, asking first with every move. @param {any} v @param {MouseEvent} e */
  function _ask(v, e) {
    const m = v.m;
    const sp = split_(v);
    const back = _returning(m, sp);
    const n = sp.update.cells.length;
    const title = n
      ? back.length
        ? 'Update and Return ' + plural(back.length, 'Student', 'Students')
        : 'Update ' + plural(n, _unit(m)[0], _unit(m)[1])
      : 'Update ' + plural(sp.changed.length, 'Student', 'Students');
    showConfirm(
      title,
      _askText(v, sp, back.length),
      n && back.length ? 'Update and Return' : 'Update',
      'primary',
      () => {
        const after = G.QuizCardGrade.read(m.cid, m.aid);
        if (!after) return;
        const plan = split_(after).update;
        const done = G.Grader.confirmQuiz(m.cid, m.aid, plan);
        const waiting = _holds(m.cid)
          ? G.GraderWork.draftsReturned(
              m.cid,
              m.aid,
              m.students
                .filter((/** @type {any} */ s) => s.sug.tries.length && !s.locked)
                .map((/** @type {any} */ s) => s.sid),
            )
          : [];
        if (waiting.length && n) G.Grader.returnGrades(m.cid, m.aid, waiting);
        if (typeof clearProfCache === 'function') clearProfCache();
        const f = _f(m.aid);
        f.said =
          (m.points ? 'Scores' : 'Levels') +
          ' updated for ' +
          plural(
            new Set(plan.cells.map((/** @type {any} */ c) => c.sid)).size || sp.changed.length,
            'student',
            'students',
          ) +
          (waiting.length && n ? ', and ' + plural(waiting.length, 'student', 'students') + ' returned.' : '.');
        G.QuizCardGrade.state(m.aid).done = n ? null : done;
        G.QuizCardGrade.redraw(m.aid, '.quiz-grade-views [aria-pressed="true"]');
      },
    );
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  /** Whatever the teacher does next clears the words left by the last Update and Return, and the Undo of a points
   * change in By Question. @param {HTMLElement} mount */
  function _quiet(mount) {
    const aid = mount.dataset.aid || '';
    _f(aid).said = '';
    G.QuizCardOverride.clearLast(aid);
    mount.querySelectorAll('.quiz-grade-said, .qq-gundo').forEach(el => el.remove());
  }

  /** Record an Observation for These N: the students who gave a row's answer, on the question's competency.
   * @param {any} v @param {HTMLElement} el */
  function _observe(v, el) {
    const z = G.QuizCardQuestion.read(v);
    const rows = z.layout.rows.concat(z.layout.once);
    z.layout.rows.forEach(
      (/** @type {any} */ r) => r.others && r.others.forEach((/** @type {any} */ o) => rows.push(o)),
    );
    const row = rows.find((/** @type {any} */ r) => r.id === el.dataset.row);
    if (!row) return;
    const text = 'Question ' + (z.at + 1) + ' of ' + v.m.a.title + ': answered “' + row.text + '”.';
    const sids = row.who.map((/** @type {any} */ x) => x.s.sid);
    G.QuizCardObserve.open(v.m.cid, v.m.a, z.q, sids, text, (/** @type {number} */ n) => {
      _f(v.m.aid).said = 'Observation recorded for ' + plural(n, 'student', 'students') + '.';
      G.QuizCardGrade.redraw(v.m.aid, '[data-qu="observe"][data-row="' + CSS.escape(row.id) + '"]');
    });
  }

  /** @param {Event} e */
  function _click(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const mount = t.closest ? /** @type {HTMLElement | null} */ (t.closest('.quiz-grade')) : null;
    if (!mount) return;
    const el = /** @type {HTMLElement | null} */ (t.closest('[data-qu]'));
    const aid = mount.dataset.aid || '';
    if (el && el.dataset.qu === 'gundo') {
      const back = G.QuizCardOverride.undo(aid);
      return void (back && back.then(() => G.QuizCardGrade.redraw(aid, '.quiz-grade-title')));
    }
    _quiet(mount);
    if (!el) return undefined;
    const v = G.QuizCardGrade.read(mount.dataset.cid || '', aid);
    if (!v) return undefined;
    if (el.dataset.qu === 'observe') return _observe(v, el);
    const d = el.dataset;
    const sp = split_(v);
    if (d.qu === 'all') {
      _f(aid).only = false;
      return G.QuizCardGrade.redraw(aid, '.quiz-grade-title');
    }
    if (d.qu === 'update') return _ask(v, /** @type {MouseEvent} */ (e));
    if (d.qu === 'mine') return _write(v, sp.update, d.sid || '', '.quiz-grade-title');
    if (d.qu === 'use') {
      const keep = (/** @type {any} */ c) => c.sid === d.sid && c.key === d.key;
      return _write(
        v,
        Object.assign({}, sp.update, { cells: sp.update.cells.filter(keep) }),
        d.sid || '',
        '.quiz-grade-title',
      );
    }
    return undefined;
  }

  /** The card line's "· N Changed" opens the card on By Student with only the changed students in the list. @param {Event} e */
  function _line(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const el = t.closest ? /** @type {HTMLElement | null} */ (t.closest('.quiz-card-line[data-changed]')) : null;
    if (!el || !G.QuizCardGrade.on()) return;
    const aid = el.dataset.aid || '';
    const v = G.QuizCardGrade.read(el.dataset.cid || '', aid);
    if (!v) return;
    const first = split_(v).changed[0];
    const st = G.QuizCardGrade.state(aid);
    st.view = 'student';
    if (first) st.sid = first;
    _f(aid).only = true;
    G.QuizCardGrade.redraw(aid, '');
  }

  document.addEventListener('click', _line);
  document.addEventListener('click', _click, true);

  /** The words by the Undo after Confirm or an update: "3 levels confirmed." @param {any} v */
  const undoText = v =>
    plural(v.undo.set, v.kind === 'levels' ? 'level' : 'score', v.kind === 'levels' ? 'levels' : 'scores') +
    ' ' +
    (v.undo.word || 'confirmed') +
    '.';

  return { undoText: undoText, split: split, bar: bar, only: only, shown: shown, cell: cell, student: student };
})();
