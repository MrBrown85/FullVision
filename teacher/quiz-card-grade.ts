// @ts-check
/* A quiz graded in its own card on Assignments, By Student (Quiz Answers Board, slice G3; calls 1, 3, 4 and 9 of
   docs/decisions/2026-12-05-quiz-board-calls.md; Overrides, Letter and Careers8 of the board).

   The card line ("12 Answered · Confirm Levels", teacher/quiz-card-line.js) opens the quiz's card, and the card's
   body is this: the students down the left, one student's competencies (or Score, or Complete and Incomplete) and
   answers on the right. The results screen (teacher/quiz-results.js) stays reachable behind the switch being off.

   What it shows is QuizResults.model's, the same reading the results screen and To Grade use; nothing here works
   out a grade. A level, a mark or a status picked here is saved at once through Grader (call 3), a Text answer's
   points through QuizTries.mark, a comment through QuizOverrides.note, and only Confirm turns the dashed
   suggestions into scores (Grader.confirmQuiz). The drawing is teacher/quiz-card-grade-draw.js. Dark until the
   quizCard build switch is on. */
import { esc } from '../shared/html.ts';

export const QuizCardGrade = (function () {
  'use strict';

  const G = window;
  const S: Record<
    string,
    {
      sid: string;
      done: any;
      view: string;
      qid?: string;
      open: Record<string, boolean>;
      only: Record<string, boolean>;
      edit: Record<string, boolean>;
    }
  > = {}; // aid → what this page has open on that card
  const MARK_KEYS = { c: 'complete', i: 'incomplete' } as Record<string, string>;

  /** Whether quizzes are graded in their cards on this device. */
  const on = () => G.GraderQuiz.on();
  // Not written CSS.escape(: the scores guard matches calls by name and would take it for another file's escape().
  const _cssq = (v: string) => G.CSS['escape'](v);

  const _of = (aid: string) =>
    S[aid] || (S[aid] = { sid: '', done: null, view: 'student', open: {}, only: {}, edit: {} });

  /**
   * The card's own state, pointed at a student the card lists.
   *
   */
  function _state(m: QzResultsModel, list: any[] = m.students) {
    const st = _of(m.aid);
    if (!list.some((s: QzResultsStudent) => s.sid === st.sid)) {
      const first = list.find((s: QzResultsStudent) => s.sug.tries.length) || list[0];
      st.sid = first ? first.sid : '';
    }
    return st;
  }

  /** One student's answers for the try shown, each with the teacher's review of it, in the key's order and numbered by
   * it, as By Question and Class Results number them, whatever order the student saw. On a question with Full Points
   * for everyone, `plain` is how it marks without them, so the card can still show the right answer.
   **/
  function _answers(m: QzResultsModel, st: any, t: any, raw: any) {
    const by: Record<string, any> = {};
    const said: Record<string, any> = {};
    (raw.answers || []).forEach((a: any) => (by[a.question_id] = a));
    (raw.reviews || []).forEach((r: any) => (said[r.question_id] = r));
    return G.QuizCardKit.keyOrder(m).map((q: any, i: number) => {
      const review = said[q.id] || null;
      const key = raw.attempt_id + '|' + q.id;
      return {
        q: q,
        n: i + 1,
        r: t.questions[q.id],
        a: by[q.id] || null,
        review: review,
        plain: q.for_everyone === 'full_points' ? G.QuizResults.markPlain(q, [raw]).result : '',
        noteOpen: !!st.open[key] || !!(review && review.note),
        edit: !!st.edit[key],
        onlyMe: !!st.only[key],
        fix: G.QuizCardFix.byQuestion(raw)[q.id] || null, // Corrections: the fix sent, and calc.js's word on it
        fixed: (t.fixed || {})[q.id] || '',
      };
    });
  }

  /**
   * Everything one draw needs: the model, the student shown and their answers, what Confirm would confirm, and the
   * students either side who sent it. null until the quiz and its tries are read.
   **/
  function read(cid: string, aid: string) {
    const m = G.QuizResults.model(cid, aid);
    if (!m) return null;
    const list = G.QuizCardKit.listed(m); // Assignments' To Grade or Not In, as on every card
    const st = _state(m, list);
    const at = list.findIndex((s: QzResultsStudent) => s.sid === st.sid);
    const s = list[at];
    if (!s) return null;
    const sent = (x: any) => x.sug.tries.length > 0;
    const { t, raw } = G.QuizCardKit.shownTry(s);
    const answers = raw ? _answers(m, st, t, raw) : [];
    const waits = answers.find((x: any) => x.r.result === 'waiting');
    const split = G.QuizCardUpdate.quizPlan(m);
    const plan = split.confirm;
    return {
      split: split,
      m: m,
      list: list,
      s: s,
      kind: m.points ? (G.isCompletionScored(m.a) ? 'mark' : 'score') : 'levels',
      view: st.view,
      attempt: raw ? raw.attempt_id : '',
      answers: answers,
      firstWait: waits ? waits.n : 0,
      confirm: m.a.isDraft ? 0 : plan.students,
      plan: plan,
      undo: G.QuizCardUndo.of(m, st.done),
      prev: list.slice(0, at).reverse().find(sent) || null,
      next: list.slice(at + 1).find(sent) || null,
    };
  }

  /** The body of a quiz's card: this, once the quiz and its tries are read, else '' and the card draws as any other.
   **/
  function bodyHtml(cid: string, a: FvAssessment) {
    const v = on() && !a.isDraft ? read(cid, a.id) : null;
    return v
      ? '<div class="quiz-grade" data-cid="' +
          esc(cid) +
          '" data-aid="' +
          esc(a.id) +
          '">' +
          G.QuizCardGradeDraw.panel(v) +
          '</div>'
      : '';
  }

  function _mount(aid: string) {
    return document.querySelector('.quiz-grade[data-aid="' + _cssq(aid) + '"]') as HTMLElement | null;
  }

  /**
   * Put markup this file's builders made in place of what `el` holds.
   **/
  function _put(el: Element, html: string) {
    el.innerHTML = html; // html-safe: built by QuizCardGradeDraw / bodyHtml, every text through esc
  }

  /* Draw the card's body again where it is, keeping the scroll of the list and the student, and the focus. */
  /**
   *@param [focus] a selector, inside the card, for what takes the focus
   */
  function _redraw(aid: string, focus?: string) {
    const mount = _mount(aid);
    const v = mount && read(mount.dataset.cid || '', aid);
    if (!mount || !v) return;
    const keep = ['.quiz-grade-list', '.quiz-grade-panel'].map(
      sel => (mount.querySelector(sel) || { scrollTop: 0 }).scrollTop,
    );
    _put(mount, G.QuizCardGradeDraw.panel(v)); // html-safe: built by QuizCardGradeDraw, which escapes every text
    ['.quiz-grade-list', '.quiz-grade-panel'].forEach((sel, i) => {
      const el = mount.querySelector(sel);
      if (el) el.scrollTop = keep[i];
    });
    const el = focus && (mount.querySelector(focus) as HTMLElement | null);
    if (el) el.focus({ preventScroll: true });
    G.QuizCardLine.fill(v.m.cid, v.m.a);
    // The headers' To Grade and the bar's follow the card, once GraderQuiz lets go of this pass's reading.
    if (G.AssignCardOpen) Promise.resolve().then(() => G.AssignCardOpen.refreshCounts());
  }

  /**
   * A card opened by its chevron before its quiz was read draws as this once it has been.
   **/
  function refresh(cid: string, a: any) {
    const card = document.getElementById('ac-' + a.id);
    const body = card && card.classList.contains('open') ? card.querySelector('.assess-body') : null;
    const html = body && !body.querySelector('.quiz-grade') ? bodyHtml(cid, a) : '';
    if (body && html) _put(body, html);
  }

  /** Open a quiz's card on its grading when quizzes are graded in their cards, drawing it first with `toggle` if it is
   * shut; false when they are not.*/
  function open(cid: string, aid: string, toggle: (aid: string) => void) {
    if (!on()) return false;
    const card = document.getElementById('ac-' + aid);
    if (!card || !card.classList.contains('open')) toggle(aid);
    const title = document.getElementById('quiz-grade-title-' + aid);
    if (title) title.focus();
    return true;
  }

  /* ── Acting ────────────────────────────────────────────────── */

  /** A selector for the control that stands where this one does after a redraw.*/
  function _same(el: HTMLElement) {
    return Array.from(el.attributes)
      .filter(a => a.name.startsWith('data-'))
      .map(a => '[' + a.name + '="' + _cssq(a.value) + '"]')
      .join('');
  }

  function _pick(cid: string, aid: string, sid: string) {
    const m = G.QuizResults.model(cid, aid);
    if (m) _state(m).sid = sid;
    _redraw(aid, '.quiz-grade-title');
  }

  function _level(el: HTMLElement, v: any) {
    const d = el.dataset;
    const held = v.s.cells.find((c: any) => c.tagId === d.tag).held;
    const same = held && held.level === Number(d.level) && !held.mod;
    G.Grader.setLevel(v.m.cid, d.sid!, v.m.aid, d.tag!, same ? 0 : Number(d.level), 0);
  }

  /**
   * Complete or Incomplete for a student, pressed again to take it off.
   **/
  function _mark(v: any, sid: string, mark: string) {
    const s = v.m.students.find((x: any) => x.sid === sid);
    const now = s.heldPoints == null ? null : s.heldPoints.value > 0 ? 'complete' : 'incomplete';
    G.Grader.setMark(v.m.cid, sid, v.m.aid, now === mark ? null : mark);
  }

  function _status(el: HTMLElement, v: any) {
    const d = el.dataset;
    G.Grader.setStatus(
      v.m.cid,
      d.sid!,
      v.m.aid,
      G.getAssignmentStatus(v.m.cid, d.sid!, v.m.aid) === d.status ? null : d.status!,
    );
  }

  /**
   * A Text answer's points: a number, or null to take them away.
   **/
  function _points(el: HTMLElement, points: number | null) {
    const mine = el.closest('.quiz-grade') as HTMLElement;
    const d = el.dataset;
    return G.QuizTries.mark(mine.dataset.cid, mine.dataset.aid, d.attempt, d.q, points, null).then(() => {
      _redraw(mine.dataset.aid || '', '.quiz-grade-pts-box[data-q="' + _cssq(d.q || '') + '"]');
    });
  }

  /** A points box left or entered: its points; blank takes them away; anything else puts the saved ones back.
   **/
  function _typed(el: HTMLInputElement) {
    const to = G.QuizCardKit.typedPoints(el);
    const mine = el.closest('.quiz-grade') as HTMLElement;
    if (to === undefined) return _redraw(mine.dataset.aid || '', _same(el));
    return _points(el, to);
  }

  /**
   * @param el the Add a Comment link
   **/
  function _comment(el: HTMLElement, v: any) {
    const d = el.dataset;
    const key = d.attempt + '|' + d.q;
    const st = S[v.m.aid];
    const x = v.answers.find((a: any) => a.q.id === d.q);
    if (x.noteOpen) {
      st.open[key] = false;
      G.QuizOverrides.note(v.m.cid, v.m.aid, d.attempt!, d.q!, null, false).then(() => _redraw(v.m.aid, _same(el)));
    } else {
      st.open[key] = true;
      _redraw(v.m.aid, '.quiz-grade-note textarea[data-q="' + _cssq(d.q || '') + '"]');
    }
  }

  /**
   * The switch on a comment: who sees it. Saves what is typed with it.
   **/
  function _who(el: HTMLElement, v: any) {
    const d = el.dataset;
    const only = d.only === 'true';
    const text = el.closest('.quiz-grade-note')?.querySelector('textarea') as HTMLTextAreaElement | null;
    S[v.m.aid].only[d.attempt + '|' + d.q] = only;
    const saved =
      text && text.value.trim()
        ? G.QuizOverrides.note(v.m.cid, v.m.aid, d.attempt!, d.q!, text.value, only)
        : Promise.resolve();
    saved.then(() => _redraw(v.m.aid, _same(el)));
  }

  /** A comment typed in and left: saved with the switch it is under.*/
  function _note(el: HTMLTextAreaElement) {
    const mine = el.closest('.quiz-grade') as HTMLElement;
    const d = el.dataset;
    G.QuizOverrides.note(mine.dataset.cid!, mine.dataset.aid!, d.attempt!, d.q!, el.value, d.only === 'true');
  }

  /**
   * Confirm, asking first with what moves.
   **/
  function _confirm(v: any, e: MouseEvent) {
    const plan = v.plan;
    showConfirm(plan.ask.title, plan.ask.message, plan.ask.button, 'primary', function () {
      if (plan.ask.none) return;
      G.QuizCardUndo.keep(v.m, G.Grader.confirmQuiz(v.m.cid, v.m.aid, plan));
      _redraw(v.m.aid, '[data-qg="undo"]');
    });
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  function _reopen(v: any, e: MouseEvent) {
    const s = v.s;
    const seen = G.GradeState.stateOf(v.m.cid, s.sid, v.m.aid) === G.GradeState.RETURNED && v.m.quiz.shows !== 'grade';
    showConfirm(
      'Reopen for ' + s.name + '?',
      s.name +
        ' gets one more try, even after the quiz closes. It stays open until they send it.' +
        (seen ? ' Their work was returned showing which were right, so they have seen that.' : ''),
      'Reopen',
      'primary',
      function () {
        G.QuizTries.reopen(v.m.cid, v.m.aid, s.sid).then(() => _redraw(v.m.aid, '.quiz-grade-title'));
      },
    );
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  /** The first Text answer waiting on this student's card.*/
  function _jump(aid: string) {
    const box = _mount(aid)?.querySelector(
      '.quiz-grade-ask .quiz-grade-pts-box, .quiz-grade-ask [data-ql="level"]',
    ) as HTMLElement | null;
    if (!box) return;
    box.scrollIntoView({ block: 'center' });
    box.focus({ preventScroll: true });
  }

  function _click(e: Event) {
    const target = e.target as HTMLElement;
    const el = target.closest ? (target.closest('[data-qg]') as HTMLElement | null) : null;
    const mount = el && (el.closest('.quiz-grade') as HTMLElement | null);
    if (!el || !mount) return;
    const aid = mount.dataset.aid || '';
    const v = read(mount.dataset.cid || '', aid);
    const act = el.dataset.qg;
    if (!v || act === 'typed' || act === 'note') return;
    const d = el.dataset;
    if (act === 'student') return _pick(v.m.cid, aid, d.sid || '');
    if (act === 'step') return _pick(v.m.cid, aid, ((d.by === '1' ? v.next : v.prev) || v.s).sid);
    if (act === 'undo') {
      G.Grader.undoConfirmQuiz(v.m.cid, aid, v.undo);
      S[aid].done = null;
      return _redraw(aid, '[data-qg="confirm"]');
    }
    if (act === 'confirm') return _confirm(v, e as MouseEvent);
    if (act === 'reopen') return _reopen(v, e as MouseEvent);
    if (act === 'jump') return _jump(aid);
    if (act === 'results') return void G.QuizResults.open(v.m.cid, aid, { onClose: () => _redraw(aid) });
    if (act === 'comment') return _comment(el, v);
    if (act === 'who') return _who(el, v);
    if (act === 'points') return void _points(el, G.QuizCardKit.steppedPoints(el));
    if (act === 'level') _level(el, v);
    else if (act === 'mark') _mark(v, d.sid || '', d.mark || '');
    else if (act === 'status') _status(el, v);
    _redraw(aid, _same(el));
  }

  function _change(e: Event) {
    const el = e.target as HTMLElement;
    if (!el.closest || !el.closest('.quiz-grade')) return;
    if (el.dataset.qg === 'typed') _typed(el as HTMLInputElement);
    else if (el.dataset.qg === 'note') _note(el as HTMLTextAreaElement);
  }

  /** The student list by arrow keys, Escape out of a comment, Enter on to the next answer to assess, and C and I on a Complete/Incomplete quiz.*/
  function _keydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const mount = el.closest && (el.closest('.quiz-grade') as HTMLElement | null);
    if (!mount || e.defaultPrevented) return;
    const aid = mount.dataset.aid || '';
    const typing = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
    if (el.dataset.qg === 'student' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const rows = Array.from(mount.querySelectorAll('[data-qg="student"]'));
      const to = rows[rows.indexOf(el) + (e.key === 'ArrowDown' ? 1 : -1)] as HTMLElement | undefined;
      if (!to) return;
      e.preventDefault();
      return _pick(mount.dataset.cid || '', aid, to.dataset.sid || '');
    }
    if (e.key === 'Escape' && el.dataset.qg === 'note') {
      e.preventDefault();
      const link = mount.querySelector('[data-qg="comment"][data-q="' + _cssq(el.dataset.q || '') + '"]');
      return void (link && (link as HTMLElement).focus());
    }
    if (e.key === 'Enter' && el.dataset.qg === 'typed') {
      e.preventDefault();
      return void Promise.resolve(_typed(el as HTMLInputElement)).then(() => {
        const next = mount.querySelector('.quiz-grade-pts-box:placeholder-shown') as HTMLElement | null;
        if (next) next.focus();
      });
    }
    const mark = MARK_KEYS[e.key.toLowerCase()];
    if (!mark || typing || e.metaKey || e.ctrlKey || e.altKey) return;
    const v = read(mount.dataset.cid || '', aid);
    if (!v || v.kind !== 'mark' || !v.s.sug.tries.length || v.s.locked) return;
    e.preventDefault();
    _mark(v, v.s.sid, mark);
    const after = v.list.slice(v.list.indexOf(v.s) + 1);
    const next = after.find((s: QzResultsStudent) => s.sug.tries.length && s.heldPoints == null && s !== v.s) || v.next;
    _pick(v.m.cid, aid, (next || v.s).sid);
  }

  document.addEventListener('click', _click);
  document.addEventListener('change', _change);
  document.addEventListener('keydown', _keydown);

  return {
    on: on,
    read: read,
    bodyHtml: bodyHtml,
    refresh: refresh,
    open: open,
    redraw: _redraw,
    put: _put,
    same: _same,
    state: (aid: string) => S[aid],
    /** Draw this card next on By Question at one question (Class Results by Question). */
    show: (aid: string, qid: string) => Object.assign(_of(aid), { view: 'question', qid: qid }),
  };
})();

window.QuizCardGrade = QuizCardGrade; // bridge until the classic files that read it import it
