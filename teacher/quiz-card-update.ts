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
import { esc } from '../shared/html.ts';
import { returnKeeps } from './take-back-ui.ts';

export const QuizCardUpdate = (function () {
  'use strict';

  const G = window;
  const F: Record<string, { only: boolean; said: string }> = {}; // aid → what this page has on that card: the Changed filter, and the words after an Update and Return
  const _f = (aid: string) => F[aid] || (F[aid] = { only: false, said: '' });
  const plural = G.QuizCardGradeDraw.kit.plural;
  /** @param c a plan cell */
  const _key = (c: QuizPlanCell) => c.sid + '|' + c.key;

  /* A confirm row with some of its cells left out: `drop` holds "sid|tag" and "sid|points". */
  const _cut = (r: QuizConfirmRow, drop: Set<string>): QuizConfirmRow =>
    Object.assign({}, r, {
      levels: (r.levels || []).filter(l => !drop.has(r.sid + '|' + l.tagId)),
      points: drop.has(r.sid + '|points') ? null : r.points,
    });

  /**
   * One quiz's plans: the full plan Confirm used to be, split into `confirm` (cells with no score yet) and `update`
   * (cells Confirm wrote that the suggestion has moved from), and who has changed: a moved cell, or a counted try
   * that marks differently from the one confirmed. A student whose cells are all up to date but whose confirmed
   * try is not the one that counts (a later identical try under Latest) is changed too, until it is confirmed.
   * @param m QuizResults.model
   */
  function quizPlan(m: QzResultsModel): QzPlanSplit {
    const rows = G.QuizResults.confirmRows(m);
    const full = G.GraderWork.quizConfirmPlan(m.cid, m.aid, rows) as QuizPlan;
    const stale = new Set<string>(),
      fresh = new Set<string>(),
      staleSids = new Set<string>(),
      freshSids = new Set<string>();
    full.cells.forEach(c => {
      (c.replaces ? stale : fresh).add(_key(c));
      (c.replaces ? staleSids : freshSids).add(c.sid);
    });
    const changed = m.students
      .filter(
        (s: QzResultsStudent) =>
          s.sug.tries.length && !s.locked && ((s.confirmed && s.changedSince) || staleSids.has(s.sid)),
      )
      .map((s: QzResultsStudent) => s.sid);
    const confirm = G.GraderWork.quizConfirmPlan(
      m.cid,
      m.aid,
      rows.filter(r => !((r.prior || staleSids.has(r.sid)) && !freshSids.has(r.sid))).map(r => _cut(r, stale)),
    ) as QuizPlan;
    const update = G.GraderWork.quizConfirmPlan(
      m.cid,
      m.aid,
      rows.filter(r => staleSids.has(r.sid) || changed.indexOf(r.sid) >= 0).map(r => _cut(r, fresh)),
    ) as QuizPlan;
    return { confirm: confirm, update: update, changed: changed };
  }

  /** Whether this class holds grades until Return, so an update waits as a draft.*/
  function _holds(cid: string) {
    const k = G.getReturnSettings(cid);
    return !!k.student_page && G.GradeState.holds(k);
  }

  /** The drafts an Update and Return would return now, among the students who sent it.*/
  function _drafts(m: QzResultsModel) {
    const sent = m.students
      .filter((s: QzResultsStudent) => s.sug.tries.length && !s.locked)
      .map((s: QzResultsStudent) => s.sid);
    return _holds(m.cid) ? G.GraderWork.draftsReturned(m.cid, m.aid, sent) : [];
  }

  /** Who an Update and Return would return: the drafts waiting, and the returned students whose grade the update
   * makes a draft: a level or score it moves, or the marks it writes (the quiz is in the grade's copy, so a fix's
   * half point back on a level that stays is a change to return too; Corrections, H3).*/
  function _returning(m: QzResultsModel, sp: QzPlanSplit) {
    if (!_holds(m.cid)) return [];
    const out = _drafts(m).slice();
    const returned = (sid: string) => G.GradeState.stateOf(m.cid, sid, m.aid) === G.GradeState.RETURNED;
    sp.update.cells
      .map(c => c.sid)
      .concat(sp.update.marks.map(mk => mk.sid).filter(returned))
      .forEach((sid: string) => {
        if (out.indexOf(sid) < 0) out.push(sid);
      });
    return out;
  }

  /**
   * What a level reads as.
   **/
  const _word = (level: number, mod?: number) => String(G.scoreLevelText(level, mod || 0));

  /**
   * One move of an update, in words: "Sam, Data Patterns: Developing to Proficient".
   **/
  function _move(m: QzResultsModel, c: QuizPlanCell) {
    const who = m.students.find(x => x.sid === c.sid)!.first;
    if (!m.points) {
      const tag = m.tags.find(t => t.id === c.key)!;
      return (
        who + ', ' + tag.name + ': ' + _word(c.replaces!.score!, c.replaces!.mod) + ' to ' + _word(c.level!, c.mod)
      );
    }
    if (G.isCompletionScored(m.a))
      return (
        who +
        ': ' +
        (c.replaces!.score! > 0 ? 'Complete' : 'Incomplete') +
        ' to ' +
        (c.points! > 0 ? 'Complete' : 'Incomplete')
      );
    return who + ': ' + G.formatPoints(c.replaces!.score!) + ' to ' + G.formatPoints(c.points!);
  }

  /** The unit a card's words use.*/
  const _unit = (m: QzResultsModel) => (m.points ? ['Score', 'Scores'] : ['Level', 'Levels']);

  /* ── What the card draws ───────────────────────────────────── */

  /** The Update button of the card's bar: Update and Return N where the class holds grades, else Update N Levels.
   **/
  function bar(v: QzCardView) {
    const m = v.m;
    const sp = v.split;
    const f = _f(m.aid);
    const said = f.said
      ? '<div class="quiz-undo quiz-grade-said" role="status"><span>' + esc(f.said) + '</span></div>'
      : '';
    if (m.a.isDraft || !sp.changed.length) return said;
    const { btn } = G.QuizCardGradeDraw.kit;
    const cells = sp.update.cells.length;
    const back = _returning(m, sp).length;
    const word = cells
      ? back
        ? 'Update and Return ' + back
        : 'Update ' + plural(cells, _unit(m)[0], _unit(m)[1])
      : 'Update ' + plural(sp.changed.length, 'Student', 'Students');
    return said + btn('quiz-grade-btn', 'data-qu="update"', back ? 'send' : 'check', word);
  }

  /** The list's "N Changed Students" line with Show All, while the filter is on.*/
  function only(v: QzCardView) {
    const f = _f(v.m.aid);
    const list = G.QuizCardFix.listed(v.m, v.split.changed); // the changed grades and who sent fixes
    const n = list.length;
    if (!f.only || !n) return '';
    return (
      '<li class="quiz-grade-only"><span>' +
      esc(G.QuizCardFix.onlyWords(v.m, list)) + // N Changed Students, or N Students Sent Fixes
      '</span><button type="button" class="quiz-grade-link" data-qu="all">' +
      G.QuizCardGradeDraw.kit.icons.list +
      'Show All</button></li>'
    );
  }

  /** The students the list shows: the card's (QuizCardKit.listed), or the changed ones among them.*/
  function shown(v: QzCardView) {
    const f = _f(v.m.aid);
    const ch = G.QuizCardFix.listed(v.m, v.split.changed);
    return f.only && ch.length ? v.list.filter((s: QzResultsStudent) => ch.indexOf(s.sid) >= 0) : v.list;
  }

  /**
   * A level whose confirmed score has moved: what it is now, and Use It.
   *@param c a cell of the student
   */
  function cell(v: QzCardView, c: QzCell) {
    const sp = v.split;
    const x = sp.update.cells.find(y => y.sid === v.s.sid && y.key === c.tagId);
    if (!x) return '';
    return (
      '<span class="quiz-grade-nowrow"><span class="quiz-grade-now">Now ' +
      esc(_word(x.level!, x.mod)) +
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

  /** On one student: Update N Levels when two or more have moved, or Update to 8 / 10 on a score.*/
  function student(v: QzCardView) {
    const sp = v.split;
    const mine = sp.update.cells.filter(c => c.sid === v.s.sid);
    if (!mine.length || v.m.a.isDraft) return '';
    const m = v.m;
    if (!m.points && mine.length < 2) return '';
    const word = !m.points
      ? 'Update ' + plural(mine.length, 'Level', 'Levels')
      : G.isCompletionScored(m.a)
        ? 'Update to ' + (mine[0].points! > 0 ? 'Complete' : 'Incomplete')
        : 'Update to ' + G.studentPointsReading(m.cid, v.s.sid, m.a, mine[0].points!, mine[0].want.outOf || null).text;
    return (
      '<div class="quiz-grade-update">' +
      G.QuizCardGradeDraw.kit.btn('quiz-grade-btn', 'data-qu="mine" data-sid="' + esc(v.s.sid) + '"', 'check', word) +
      '</div>'
    );
  }

  /* ── Acting ────────────────────────────────────────────────── */

  /**
   * Write some of the update's cells now, and say how many in the bar, with Undo.
   *
   */
  function _write(v: QzCardView, plan: QuizPlan, sid: string, focus: string) {
    const done = G.Grader.confirmQuiz(
      v.m.cid,
      v.m.aid,
      Object.assign({}, plan, { marks: plan.marks.filter(mk => mk.sid === sid) }),
    );
    done.word = 'updated';
    G.QuizCardUndo.keep(v.m, done);
    G.QuizCardGrade.redraw(v.m.aid, focus || '[data-qg="undo"]');
  }

  /** The students an Update and Return would return that need no ask, and the words that list the moves.
   **/
  function _askText(v: QzCardView, sp: QzPlanSplit, back: number) {
    const m = v.m;
    const moves = sp.update.cells.map(c => _move(m, c));
    if (!moves.length)
      return (
        _unit(m)[1] +
        ' stay as they are; only the marks on each question change. ' +
        (_holds(m.cid)
          ? 'Students see the new marks the next time you return their grade.'
          : 'Students see them at once.')
      );
    const list =
      moves.length > 4
        ? moves.slice(0, 4).join('. ') + '. And ' + (moves.length - 4) + ' more.'
        : moves.join('. ') + '.';
    return (
      list +
      ' ' +
      (back
        ? 'Then return ' + m.a.title + ' to ' + plural(back, 'student', 'students') + '?'
        : 'Students see the update at once.') +
      (m.points ? '' : ' Levels you picked yourself stay as they are.')
    );
  }

  /**
   * Update, or Update and Return, asking first with every move.
   **/
  function _ask(v: QzCardView, e: MouseEvent) {
    const m = v.m;
    const sp = v.split;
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
        const plan = after.split.update;
        const done = G.Grader.confirmQuiz(m.cid, m.aid, plan);
        const waiting = _drafts(m);
        if (waiting.length && n) returnKeeps(m.aid, G.Grader.returnGrades(m.cid, m.aid, waiting).enrollment_ids);
        const said =
          (n ? _unit(m)[1] : 'Marks') +
          ' updated for ' +
          plural(new Set(plan.cells.map(c => c.sid)).size || sp.changed.length, 'student', 'students') +
          (waiting.length && n ? ', and ' + plural(waiting.length, 'student', 'students') + ' returned.' : '.');
        // One bar: the words alone after an update that moved a grade, else with the Undo of the marks.
        if (n) _f(m.aid).said = said;
        G.QuizCardUndo.keep(m, n ? null : Object.assign(done, { said: said }));
        G.QuizCardGrade.redraw(m.aid, '.quiz-grade-views [aria-pressed="true"]');
      },
    );
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  /** Whatever the teacher does next clears the words left by the last Update and Return, and the Undo of a points
   * change in By Question.*/
  function _quiet(mount: HTMLElement) {
    const aid = mount.dataset.aid || '';
    _f(aid).said = '';
    G.QuizCardOverride.clearLast(aid);
    mount.querySelectorAll('.quiz-grade-said, .qq-gundo').forEach(el => el.remove());
  }

  /** Record an Observation for These N: the students who gave a row's answer, on the question's competency.
   **/
  function _observe(v: QzCardView, el: HTMLElement) {
    const z = G.QuizCardQuestion.read(v);
    const row = G.QuizCardQuestion.find(z, el.dataset.row || '');
    if (!row) return;
    const text = 'Question ' + (z.at + 1) + ' of ' + v.m.a.title + ': answered “' + row.text + '”.';
    const sids = row.who.map(x => x.s.sid);
    const done = (n: number) => {
      _f(v.m.aid).said = 'Observation recorded for ' + plural(n, 'student', 'students') + '.';
      G.QuizCardGrade.redraw(v.m.aid, '[data-qu="observe"][data-row="' + CSS.escape(row.id) + '"]');
    };
    G.QuizCardObserve.open(v.m.cid, v.m.a, z.q, sids, text, done, el);
  }

  function _click(e: Event) {
    const t = e.target as HTMLElement;
    const mount = t.closest ? (t.closest('.quiz-grade') as HTMLElement | null) : null;
    if (!mount) return;
    const el = t.closest('[data-qu]') as HTMLElement | null;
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
    const sp = v.split;
    if (d.qu === 'all') {
      _f(aid).only = false;
      return G.QuizCardGrade.redraw(aid, '.quiz-grade-title');
    }
    if (d.qu === 'update') return _ask(v, e as MouseEvent);
    if (d.qu === 'mine') return _write(v, sp.update, d.sid || '', '.quiz-grade-title');
    if (d.qu === 'use') {
      const keep = (c: QuizPlanCell) => c.sid === d.sid && c.key === d.key;
      return _write(
        v,
        Object.assign({}, sp.update, { cells: sp.update.cells.filter(keep) }),
        d.sid || '',
        '.quiz-grade-title',
      );
    }
    return undefined;
  }

  /** The card line's "· N Changed" opens the card on By Student with only the changed students in the list.*/
  function _line(e: Event) {
    const t = e.target as HTMLElement;
    const el = t.closest ? (t.closest('.quiz-card-line[data-changed]') as HTMLElement | null) : null;
    if (!el || !G.QuizCardGrade.on()) return;
    const aid = el.dataset.aid || '';
    const v = G.QuizCardGrade.read(el.dataset.cid || '', aid);
    if (!v) return;
    const first = G.QuizCardFix.listed(v.m, v.split.changed)[0];
    const st = G.QuizCardGrade.state(aid);
    st.view = 'student';
    if (first) st.sid = first;
    _f(aid).only = true;
    G.QuizCardGrade.redraw(aid, '');
  }

  document.addEventListener('click', _line);
  document.addEventListener('click', _click, true);

  return { quizPlan: quizPlan, bar: bar, only: only, shown: shown, cell: cell, student: student };
})();

window.QuizCardUpdate = QuizCardUpdate; // bridge until the classic files that read it import it
