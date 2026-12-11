/**
 * The quiz card's fixes before it turns on (batch A of the Dec 5 QA, .claude/quiz-qa-dec5.md), in Demo Mode with the
 * quizCard build switch on: a confirmed score read as a number, the Undo after a return, each student's own total,
 * Complete/Incomplete quizzes leaving To Grade, students with an answer still to assess left out of Confirm and
 * Return, a changed returned answer, Update with nothing moved, the comment saved as typed, and the Undo's words.
 */
import './setup.js';
import { appScript } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const LEVELS = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';
const COMPLETE = 'sci8-quiz-journal-check';
const flush = () => new Promise(r => setTimeout(r, 0));

describe('Quiz card fixes (batch A)', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let realConfirm;
  let doc;
  let asked;
  let realEvent;
  beforeAll(() => {
    stubDocument = globalThis.document;
    doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    // The card's own events (the comment's change after a pause) are made on the page's document.
    realEvent = globalThis.Event;
    globalThis.Event = doc.defaultView.Event;
    Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
    ['quiz-card-grade', 'quiz-card-question', 'quiz-card-update', 'quiz-card-override'].forEach(f =>
      runInThisContext(appScript('teacher/' + f + '.js'), { filename: 'teacher/' + f + '.js' }),
    );
    realConfirm = globalThis.showConfirm;
    globalThis.showConfirm = (title, message, ok, style, go) => {
      asked = { title, message, ok };
      go();
    };
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    saveReturnSettings(cid, { student_page_enabled: true });
    saveReturnSettings(cid, { return_grades: 'on_return' });
  });
  afterAll(() => {
    globalThis.document = stubDocument;
    globalThis.showConfirm = realConfirm;
    globalThis.Event = realEvent;
    delete globalThis.CSS;
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
    document.body.innerHTML = '';
  });
  beforeEach(() => {
    asked = null;
    document.body.innerHTML = '';
  });

  const piece = aid => getAssessments(cid).find(a => a.id === aid);
  const read = aid => QuizCardGrade.read(cid, aid);
  const who = (aid, first) => read(aid).m.students.find(s => s.first === first);
  const open = (aid, first) => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
    if (first) document.querySelector('[data-qg="student"][data-sid="' + who(aid, first).sid + '"]').click();
    return document.querySelector('.quiz-grade');
  };
  const sent = aid =>
    read(aid)
      .m.students.filter(s => s.sug.tries.length && !s.locked)
      .map(s => s.sid);

  it('calc.js marks an answer from its points and keeps given points to half points within the question', () => {
    expect([quizResult(null, 2), quizResult(2, 2), quizResult(1, 2), quizResult(0, 2)]).toEqual([
      'waiting',
      'right',
      'partly',
      'wrong',
    ]);
    expect([quizGivenPoints(2.3, 2), quizGivenPoints(1.3, 2), quizGivenPoints(1.2, 2), quizGivenPoints(-1, 2)]).toEqual(
      [2, 1.5, 1, 0],
    );
  });

  it('a Complete/Incomplete quiz has nothing to assess, so it leaves To Grade once confirmed', async () => {
    const v = read(COMPLETE);
    expect(v.m.students.every(s => s.sug.tries.every(t => t.waiting === 0))).toBe(true);
    await flush();
    const before = GraderQuiz.work(cid, COMPLETE);
    expect(before.toAssess).toBe(0);
    expect(before.sids.length).toBeGreaterThan(0);
    Grader.confirmQuiz(cid, COMPLETE, v.split.confirm);
    await flush();
    expect(GraderQuiz.work(cid, COMPLETE).sids).toEqual([]);
    expect(QuizCardLine.html(cid, piece(COMPLETE))).not.toContain('to Assess');
  });

  it('a confirmed Complete shows Complete, and Incomplete after it saves Incomplete', () => {
    const sid = who(COMPLETE, 'Priya').sid;
    open(COMPLETE, 'Priya');
    expect(getCompletionMark(cid, sid, COMPLETE)).toBe('complete');
    const on = () => document.querySelector('.cmp-btn.active').dataset.mark;
    expect(on()).toBe('complete');
    expect(document.querySelector('.quiz-grade-row[data-sid="' + sid + '"] .quiz-grade-fig').textContent).toBe(
      'Complete',
    );
    document.querySelector('[data-qg="mark"][data-mark="incomplete"]').click();
    expect(getCompletionMark(cid, sid, COMPLETE)).toBe('incomplete');
    expect(on()).toBe('incomplete');
    document.querySelector('[data-qg="mark"][data-mark="complete"]').click();
    expect(getCompletionMark(cid, sid, COMPLETE)).toBe('complete');
  });

  it('a confirmed points score reads out of the student’s own total, with no NaN', () => {
    Grader.confirmQuiz(cid, POINTS, read(POINTS).split.confirm);
    const ines = who(POINTS, 'Ines');
    expect(ines.heldPoints.outOf).toBe(ines.sug.outOf);
    const mount = open(POINTS, 'Ines');
    expect(mount.textContent).not.toContain('NaN');
    const own = formatPoints(ines.sug.outOf);
    expect(mount.querySelector('.quiz-grade-total').textContent).toBe(
      formatPoints(ines.heldPoints.value) +
        ' / ' +
        own +
        ' · ' +
        formatPointsPercent(ines.heldPoints.value, ines.sug.outOf),
    );
    expect(mount.querySelector('.quiz-grade-of').textContent).toBe('/ ' + own);
    expect(mount.querySelector('.quiz-grade-row[data-sid="' + ines.sid + '"] .quiz-grade-fig').textContent).toBe(
      formatPoints(ines.heldPoints.value) + ' / ' + own,
    );
  });

  it('a question dropped for everyone offers no Doesn’t Count or Count It for one student', () => {
    open(POINTS, 'Cece');
    const dropped = read(POINTS).m.questions.find(q => q.for_everyone === 'dropped');
    expect(document.querySelector('[data-qq="out"][data-q="' + dropped.id + '"]')).toBeNull();
    expect(document.querySelectorAll('[data-qq="out"]').length).toBeGreaterThan(0);
  });

  it('a Text answer with Change Points shows the points that count, and − steps from them', async () => {
    const q8 = read(LEVELS).m.questions[7];
    open(LEVELS, 'Liam');
    expect(document.querySelector('[data-qg="typed"][data-q="' + q8.id + '"]')).toBeNull();
    expect(document.querySelector('[data-qq="ctyped"][data-q="' + q8.id + '"]').value).toBe('1.5');
    const spy = vi.spyOn(QuizOverrides, 'review');
    document.querySelector('[data-qq="cpts"][data-by="-0.5"][data-q="' + q8.id + '"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0].slice(3)).toEqual([q8.id, 'changed', 1]);
    spy.mockRestore();
  });

  it('Confirm leaves out a student with an answer still to assess, and its count says so', () => {
    const v = read(LEVELS);
    const assessing = v.m.students.filter(s => s.sug.waiting > 0).map(s => s.first);
    expect(assessing.sort()).toEqual(['Fatima', 'Mateo']);
    const ids = v.m.students.filter(s => s.sug.waiting > 0).map(s => s.sid);
    expect(v.plan.cells.filter(c => ids.includes(c.sid))).toEqual([]);
    expect(v.plan.ask.message).toContain('2 students wait for a short answer to be assessed and are left out.');
  });

  it('Return leaves out a draft whose student has an answer to assess, and names them', async () => {
    const mateo = who(LEVELS, 'Mateo');
    const tag = mateo.cells[0].tagId;
    Grader.setLevel(cid, mateo.sid, LEVELS, tag, 3, 0);
    await flush();
    expect(GradeState.draftsIn(cid, LEVELS, sent(LEVELS))).toContain(mateo.sid);
    expect(GraderWork.draftsIn(cid, LEVELS, sent(LEVELS))).not.toContain(mateo.sid);
    expect(QuizPiece.leftOut(cid, LEVELS, sent(LEVELS))).toBe(
      ' Not returned: ' + GradeState.draftNames(cid, [mateo.sid])[0] + ', with an answer still to assess.',
    );
    // Demo Mode has no bundle: the reading is kept on the piece, so a page that reads no quiz (the phone) has it too.
    expect(piece(LEVELS).quizAssessing).toContain(mateo.sid);
    const work = GraderQuiz.work;
    GraderQuiz.work = () => null;
    try {
      expect(GraderWork.draftsIn(cid, LEVELS, sent(LEVELS))).not.toContain(mateo.sid);
      expect(QuizPiece.leftOut(cid, LEVELS, sent(LEVELS))).toContain('with an answer still to assess.');
    } finally {
      GraderQuiz.work = work;
    }
    Grader.setLevel(cid, mateo.sid, LEVELS, tag, 0, 0);
  });

  it('the Undo after Confirm goes once a draft it left is returned', async () => {
    open(LEVELS);
    document.querySelector('[data-qg="confirm"]').click();
    expect(read(LEVELS).undo).not.toBeNull();
    expect(document.querySelector('.quiz-undo span').textContent).toMatch(/^\d+ levels confirmed\.$/);
    Grader.returnGrades(cid, LEVELS, GraderWork.draftsReturned(cid, LEVELS, sent(LEVELS)));
    expect(read(LEVELS).undo).toBeNull();
    expect(QuizCardGrade.bodyHtml(cid, piece(LEVELS))).not.toContain('data-qg="undo"');
  });

  it('a returned student whose answer changes is to grade again, and the line keeps "to Assess"', async () => {
    const s = read(LEVELS).m.students.find(
      x => GradeState.stateOf(cid, x.sid, LEVELS) === GradeState.RETURNED && x.sug.counted,
    );
    const q = read(LEVELS).m.questions.find(x => x.kind !== 'text' && !x.for_everyone && Number(x.points) > 0);
    await flush();
    expect(GraderQuiz.work(cid, LEVELS).waiting[s.sid]).toBeUndefined();
    await QuizOverrides.review(cid, LEVELS, s.sug.counted.attempt_id, q.id, 'out', null);
    await flush();
    expect(read(LEVELS).m.students.find(x => x.sid === s.sid).changedSince).toBeTruthy();
    expect(GraderQuiz.work(cid, LEVELS).waiting[s.sid]).toBe(true);
    const line = QuizCardLine.html(cid, piece(LEVELS));
    expect(line).toContain(' Changed');
    expect(line).toMatch(/· \d+ to Assess/);
    await QuizOverrides.review(cid, LEVELS, s.sug.counted.attempt_id, q.id, null, null);
  });

  it('Update with no level moved says only the marks change, and leaves one bar', async () => {
    const v = read(LEVELS);
    // A half point off one right answer: the marks change and no level moves.
    let s;
    for (const x of v.m.students.filter(y => GradeState.stateOf(cid, y.sid, LEVELS) === GradeState.RETURNED)) {
      const q = v.m.questions.find(y => y.kind !== 'text' && !y.for_everyone && Number(y.points) >= 1);
      await QuizOverrides.review(cid, LEVELS, x.sug.counted.attempt_id, q.id, 'changed', Number(q.points) - 0.5);
      const sp = QuizCardUpdate.quizPlan(read(LEVELS).m);
      if (!sp.update.cells.length && sp.changed.length) {
        s = x;
        break;
      }
      await QuizOverrides.review(cid, LEVELS, x.sug.counted.attempt_id, q.id, null, null);
    }
    expect(s).toBeTruthy();
    const mount = open(LEVELS);
    mount.querySelector('[data-qu="update"]').click();
    expect(asked.message).toBe(
      'Levels stay as they are; only the marks on each question change. Students see the new marks the next time you return their grade.',
    );
    const bars = [...document.querySelectorAll('.quiz-grade [role="status"]')].map(b => b.textContent);
    expect(bars).toHaveLength(1);
    expect(bars[0]).toMatch(/^Marks updated for 1 student\.Undo$/);
  });

  it('a comment saves a moment after the last key, before it is left', async () => {
    open(LEVELS, 'Cece');
    document.querySelector('[data-qg="comment"]').click();
    const box = document.querySelector('.quiz-grade-note textarea');
    const spy = vi.spyOn(QuizOverrides, 'note');
    box.value = 'Check the units.';
    box.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
    expect(spy).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 2000 });
    expect(spy.mock.calls[0].slice(3, 5)).toEqual([box.dataset.q, 'Check the units.']);
    spy.mockRestore();
  });

  it('the Undo after a points change for a row says "1 student who" or "all N who"', async () => {
    const v = read(POINTS);
    const z = QuizCardQuestion.read(v);
    const many = z.layout.rows.find(r => r.who.length > 1);
    await QuizCardOverride.points(v.m, z.q, many.who.slice(0, 1), 0.5);
    expect(QuizCardOverride.undoBar(POINTS, z.q.id)).toContain(' for 1 student who wrote “');
    await QuizCardOverride.undo(POINTS);
    await QuizCardOverride.points(v.m, z.q, many.who, 0.5);
    expect(QuizCardOverride.undoBar(POINTS, z.q.id)).toContain(' for all ' + many.who.length + ' who wrote “');
    await QuizCardOverride.undo(POINTS);
  });
});
