/**
 * A confirmed grade whose suggestion moved, By Competency, and Record an Observation, in the quiz's card (slice G5 of
 * docs/plans/quizzes-plan.md): Confirm and Update are different cells of one plan; a level picked by hand is
 * never moved; Use It, Update N Levels and Update and Return N write through Grader; a returned grade that moves is a
 * draft again (re-return); the card line says "· N Changed"; a group points change has an Undo.
 */
import './setup.js';
import { appScript } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { QuizResultsSame } from '../shared/quiz-results-same.ts';
import { takeBackIds } from '../shared/data-take-back.ts';
import { returnKeeps, takeBackPressed } from '../teacher/take-back-ui.ts';

const LEVELS = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';
const flush = () => new Promise(r => setTimeout(r, 0));

describe('Update, Update and Return, By Competency and Observations in the card', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let realConfirm;
  let asked;
  beforeAll(() => {
    stubDocument = globalThis.document;
    const doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    globalThis.returnKeeps = returnKeeps; // the card's file is run as a script here, so its import is a global
    Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
    ['quiz-card-grade', 'quiz-card-question', 'quiz-card-update'].forEach(f =>
      runInThisContext(appScript('teacher/' + f + '.ts'), { filename: 'teacher/' + f + '.ts' }),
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
    delete globalThis.CSS;
    delete globalThis.returnKeeps;
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
    document.body.innerHTML = '';
  });

  const piece = aid => getAssessments(cid).find(a => a.id === aid);
  const open = aid => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
    return document.querySelector('.quiz-grade');
  };
  const read = aid => QuizCardGrade.read(cid, aid);
  const confirmAll = aid => {
    const v = read(aid);
    return Grader.confirmQuiz(cid, aid, v.split.confirm);
  };
  // Give everyone full points on the first question that has points: suggestions move for those who missed it.
  const moveSuggestions = async aid => {
    const v = read(aid);
    for (const q of v.m.questions.filter(x => Number(x.points) > 0)) {
      await QuizCardOverride.everyone(v.m, q, 'full_points');
      if (QuizCardUpdate.quizPlan(read(aid).m).update.cells.length) return q;
      await QuizCardOverride.everyone(read(aid).m, q, null);
    }
    return null;
  };
  beforeEach(() => {
    asked = null;
    document.body.innerHTML = '';
  });

  it('By Competency: a row a student, a cell a level, dashed until confirmed, a name opens the student', async () => {
    const mount = open(LEVELS);
    mount.querySelector('[data-qq="view"][data-view="competency"]').click();
    await flush();
    expect(mount.querySelector('.quiz-grade-views [aria-pressed="true"]').textContent).toContain('By Competency');
    const v = read(LEVELS);
    expect(mount.querySelectorAll('tbody tr')).toHaveLength(v.m.students.length);
    expect(mount.querySelectorAll('thead th')).toHaveLength(v.m.tags.length + 2);
    expect(mount.querySelector('.quiz-lv.is-suggested')).not.toBeNull();
    expect(mount.textContent).not.toContain('undefined');
    const sid = v.m.students.find(s => s.sug.tries.length).sid;
    mount.querySelector('.quiz-name [data-sid="' + sid + '"]').click();
    await flush();
    expect(mount.querySelector('.quiz-grade-title')).not.toBeNull();
    expect(read(LEVELS).s.sid).toBe(sid);
  });

  it('Confirm and Update are different cells: nothing moved means no update, then a moved one is an update only', async () => {
    const v = read(LEVELS);
    expect(v.split.update.cells).toHaveLength(0);
    expect(v.split.changed).toHaveLength(0);
    const done = confirmAll(LEVELS);
    expect(done.set).toBeGreaterThan(0);
    expect(read(LEVELS).split.confirm.cells).toHaveLength(0);
    // A level the teacher picks by hand afterwards is theirs: no update moves it.
    const mine = read(LEVELS).m.students.find(s => s.sug.tries.length && s.cells.some(c => c.held));
    const handKey = mine.cells.find(c => c.held).tagId;
    Grader.setLevel(cid, mine.sid, LEVELS, handKey, mine.cells.find(c => c.held).held.level === 4 ? 3 : 4, 0);
    const q = await moveSuggestions(LEVELS);
    expect(q).not.toBeNull();
    const after = read(LEVELS);
    expect(after.split.update.cells.length).toBeGreaterThan(0);
    expect(after.split.update.cells.every(c => c.replaces)).toBe(true);
    expect(after.split.confirm.cells.every(c => !c.replaces)).toBe(true);
    expect(after.split.changed.length).toBeGreaterThan(0);
    expect(after.split.update.cells.some(c => c.sid === mine.sid && c.key === handKey)).toBe(false);
    expect(after.confirm).toBe(after.split.confirm.students);
  });

  it('the card line says "· N Changed" and the list filters to those students', async () => {
    const v = read(LEVELS);
    const line = QuizCardLine.html(cid, v.m.a);
    expect(line).toContain(v.split.changed.length + ' Changed');
    expect(line).toContain('data-changed="1"');
    document.body.innerHTML = line + QuizCardGrade.bodyHtml(cid, piece(LEVELS));
    document.querySelector('.quiz-card-line').click();
    expect(document.querySelectorAll('.quiz-grade-row[data-qg="student"]')).toHaveLength(v.split.changed.length);
    expect(document.querySelector('.quiz-grade-only').textContent).toContain('Changed Student');
    document.querySelector('[data-qu="all"]').click();
    expect(document.querySelectorAll('.quiz-grade-row[data-qg="student"]').length).toBe(v.m.students.length);
  });

  it('Use It writes the one level, Update N Levels the student, each with an Undo', async () => {
    const v = read(LEVELS);
    const cell = v.split.update.cells[0];
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(LEVELS));
    document.querySelector('[data-qg="student"][data-sid="' + cell.sid + '"]').click();
    expect(document.querySelector('.quiz-grade-now').textContent).toContain('Now ');
    document.querySelector('[data-qu="use"][data-sid="' + cell.sid + '"][data-key="' + cell.key + '"]').click();
    const held = (getScores(cid)[cell.sid] || []).find(e => e.assessmentId === LEVELS && e.tagId === cell.key);
    expect(held.score).toBe(cell.level);
    expect(document.querySelector('.quiz-undo').textContent).toContain('updated');
    document.querySelector('[data-qg="undo"]').click();
    const back = (getScores(cid)[cell.sid] || []).find(e => e.assessmentId === LEVELS && e.tagId === cell.key);
    expect(back.score).toBe(cell.replaces.score);
  });

  it('Update and Return lists each move, writes them, and returns every draft; a returned grade that moves is a draft again', async () => {
    const v = read(LEVELS);
    const sids = v.m.students.filter(s => s.sug.tries.length).map(s => s.sid);
    Grader.returnGrades(cid, LEVELS, GraderWork.draftsReturned(cid, LEVELS, sids));
    const mover = read(LEVELS).split.update.cells[0];
    expect(mover).toBeTruthy();
    expect(GradeState.stateOf(cid, mover.sid, LEVELS)).toBe(GradeState.RETURNED);
    const mount = open(LEVELS);
    const btn = mount.querySelector('[data-qu="update"]');
    expect(btn.textContent).toMatch(/Update and Return \d+/);
    // Warm the proficiency caches, as a screen would have, so a stale read after the update shows.
    const was = getTagProficiency(cid, mover.sid, mover.key);
    btn.click();
    // The score writes clear the caches themselves (data-write-scores.js), so the read after reflects the update.
    const now = getTagProficiency(cid, mover.sid, mover.key);
    clearProfCache();
    expect(now).toEqual(getTagProficiency(cid, mover.sid, mover.key));
    expect(now).not.toEqual(was);
    expect(asked.title).toMatch(/^Update and Return \d+ Student/);
    expect(asked.message).toContain(' to ');
    expect(asked.message).toContain('Levels you picked yourself stay as they are.');
    expect(read(LEVELS).split.update.cells).toHaveLength(0);
    expect(GradeState.stateOf(cid, mover.sid, LEVELS)).toBe(GradeState.RETURNED);
    expect(document.querySelector('.quiz-grade-said').textContent).toMatch(/updated for \d+ student/);
    expect(read(LEVELS).split.changed).toHaveLength(0);
  });

  // Everyone returned, then a level moved: a student it moves (`mover`), one it doesn't (`other`), and the card's button.
  const returnedThenMoved = async () => {
    confirmAll(LEVELS);
    const sids = read(LEVELS)
      .m.students.filter(s => s.sug.tries.length)
      .map(s => s.sid);
    Grader.returnGrades(cid, LEVELS, GraderWork.draftsReturned(cid, LEVELS, sids));
    // The tests above gave a question full points: marking it as it was moves those students back.
    for (const q of read(LEVELS).m.questions.filter(x => Number(x.points) > 0)) {
      await QuizCardOverride.everyone(read(LEVELS).m, q, null);
      if (read(LEVELS).split.update.cells.length) break;
      await moveSuggestions(LEVELS);
      if (read(LEVELS).split.update.cells.length) break;
    }
    const moved = read(LEVELS).split.update.cells.map(c => c.sid);
    const other = sids.find(sid => !moved.includes(sid) && takeBackIds(cid, LEVELS, [sid]).length);
    expect(moved.length).toBeGreaterThan(0);
    expect(other).toBeTruthy();
    const button = open(LEVELS).querySelector('[data-qu="update"]');
    return { mover: moved[0], other, press: () => button.click() };
  };
  const stateOf = sid => GradeState.stateOf(cid, sid, LEVELS);
  const message = () => document.getElementById('undo-toast')?.textContent ?? '';

  it('Update and Return on a grade whose Take Back waits: it stays returned, and the message goes', async () => {
    const { mover, press } = await returnedThenMoved();
    takeBackPressed(cid, LEVELS, [mover], false);
    expect(message()).toContain('Taking back');
    press();
    expect(asked.ok).toBe('Update and Return');
    expect(stateOf(mover)).toBe(GradeState.RETURNED);
    dismissUndoToast(); // its six seconds are up
    expect(stateOf(mover)).toBe(GradeState.RETURNED);
    expect(message()).toBe('');
  });

  it("Update and Return on someone else's grade leaves the waiting Take Back to finish", async () => {
    const { mover, other, press } = await returnedThenMoved();
    takeBackPressed(cid, LEVELS, [other], false);
    press();
    expect(asked.ok).toBe('Update and Return');
    dismissUndoToast(); // its six seconds are up
    expect([stateOf(other), stateOf(mover)]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
  });

  it('without the return held, Update asks and says students see it at once', async () => {
    saveReturnSettings(cid, { return_grades: 'immediately' });
    confirmAll(POINTS);
    await moveSuggestions(POINTS);
    const v = read(POINTS);
    expect(v.split.update.cells.length).toBeGreaterThan(0);
    const mount = open(POINTS);
    expect(mount.querySelector('[data-qu="update"]').textContent).toMatch(/^Update \d+ Score/);
    mount.querySelector('[data-qu="update"]').click();
    expect(asked.message).toContain('Students see the update at once.');
    saveReturnSettings(cid, { return_grades: 'on_return' });
  });

  it('a group points change keeps what it replaced and Undo puts it back', async () => {
    const v = read(LEVELS);
    const z = QuizCardQuestion.read(v);
    const q = z.q;
    const row = z.layout.rows[0];
    const before = row.who.map(x => (x.v ? x.v.points : null));
    await QuizCardOverride.points(v.m, q, row.who, 0.5);
    expect(QuizCardOverride.undoBar(v.m.aid, q.id)).toContain('data-qu="gundo"');
    await QuizCardOverride.undo(v.m.aid);
    const after = QuizCardQuestion.read(read(LEVELS)).layout.rows.find(r => r.id === row.id);
    expect(after ? after.who.map(x => (x.v ? x.v.points : null)) : before).toEqual(before);
    expect(QuizCardOverride.undoBar(v.m.aid, q.id)).toBe('');
  });

  it('Record an Observation writes one private note on each student, linked to the quiz and the competency', () => {
    const v = read(LEVELS);
    const q = v.m.questions[0];
    const sids = v.m.students.slice(0, 3).map(s => s.sid);
    const spy = vi.spyOn(globalThis, 'addQuickOb');
    const n = QuizCardObserve.record(cid, v.m.a, q, sids, 'Question 1 of X: answered “a”.');
    expect(n).toBe(3);
    expect(spy).toHaveBeenCalledTimes(3);
    const call = spy.mock.calls[0];
    expect(call[4]).toBe('note');
    expect(call[6].assessmentId).toBe(LEVELS);
    spy.mockRestore();
    expect(getQuickObs(cid)[sids[0]].some(o => o.text.startsWith('Question 1 of X'))).toBe(true);
  });

  it('confirmed means the counted try was confirmed: an identical later try is changed until its own Confirm', () => {
    const marked = { earned: 2, possible: 2, questions: { q1: { earned: 2, result: 'right' } } };
    const sug = { counted: { attempt_id: 'b' }, marked: JSON.parse(JSON.stringify(marked)) };
    expect(QuizResultsSame.changed({ attempt_id: 'a', marked: marked }, sug)).toBe(true);
    expect(QuizResultsSame.changed({ attempt_id: 'b', marked: marked }, sug)).toBe(false);
    expect(
      QuizResultsSame.changed(
        { attempt_id: 'b', marked: marked },
        Object.assign({}, sug, { marked: { earned: 1, possible: 2, questions: {} } }),
      ),
    ).toBe(true);
    expect(QuizResultsSame.changed({ attempt_id: 'b', marked: marked }, { counted: null, marked: null })).toBe(true);
  });
});
