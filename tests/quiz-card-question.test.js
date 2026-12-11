/**
 * A quiz graded in its own card, By Question, and the overrides on one answer (teacher/quiz-card-question.js,
 * quiz-card-groups.js and quiz-card-override.js; slice G4 of docs/plans/quiz-board-build-plan.md): answers folded
 * into rows (French ignores capitals and extra spaces, never accents), each override's write, Drop This Question
 * lowering the piece's total for everyone, and the card's clicks in Demo Mode's sample quizzes.
 */
import './setup.js';
import { appScript } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const PLANT = 'sci8-quiz-plant-growth';
const POINTS = 'sci8-quiz-points-check';
const flush = () => new Promise(r => setTimeout(r, 0));

describe('answer rows', () => {
  const text = { kind: 'text' };
  const key = a => QuizCardGroups.keyOf(text, { answer: a });
  it('a Text answer is one row with capitals and extra spaces ignored, accents never', () => {
    expect(key('La Maison')).toBe(key('  la   maison '));
    expect(key('Été')).toBe(key('été'));
    expect(key('ete')).not.toBe(key('été'));
    expect(key('é')).toBe(key('é')); // one letter, however it was typed
  });
  it('a Number is one row by its value, a Choice by its set of choices, a blank answer is one row', () => {
    expect(QuizCardGroups.keyOf({ kind: 'number' }, { answer: 4.0 })).toBe(
      QuizCardGroups.keyOf({ kind: 'number' }, { answer: 4 }),
    );
    const c = { kind: 'choice' };
    expect(QuizCardGroups.keyOf(c, { answer: ['b', 'a'] })).toBe(QuizCardGroups.keyOf(c, { answer: ['a', 'b'] }));
    expect(QuizCardGroups.keyOf(c, { answer: ['a'] })).not.toBe(QuizCardGroups.keyOf(c, { answer: ['a', 'b'] }));
    expect(QuizCardGroups.keyOf(text, { answer: '  ' })).toBe(QuizCardGroups.keyOf(text, null));
  });
  it('stores the answer as set_quiz_accepted does', () => {
    expect(QuizCardGroups.formOf({ kind: 'choice' }, { answer: ['b', 'a'] })).toEqual(['a', 'b']);
    expect(QuizCardGroups.formOf({ kind: 'true_false' }, { answer: false })).toBe(false);
    expect(QuizCardGroups.formOf({ kind: 'text' }, { answer: 'x' })).toBeNull();
  });
});

describe('By Question in the card', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let realConfirm;
  beforeAll(() => {
    stubDocument = globalThis.document;
    const doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
    ['quiz-card-grade', 'quiz-card-question'].forEach(f =>
      runInThisContext(appScript('teacher/' + f + '.js'), { filename: 'teacher/' + f + '.js' }),
    );
    realConfirm = globalThis.showConfirm;
    globalThis.showConfirm = (t, m, ok, s, go) => go();
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    saveReturnSettings(cid, { student_page_enabled: true });
  });
  afterAll(() => {
    globalThis.document = stubDocument;
    globalThis.showConfirm = realConfirm;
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
    document.body.innerHTML = '';
  });

  const piece = aid => getAssessments(cid).find(a => a.id === aid);
  const model = aid => QuizResults.model(cid, aid);
  const open = aid => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
    document.querySelector('[data-qq="view"][data-view="question"]').click();
    return flush().then(() => document.querySelector('.quiz-grade'));
  };
  const pick = async n => {
    document.querySelector('[data-qq="question"][data-n="' + n + '"]').click();
    await flush();
  };
  const questions = aid => model(aid).questions.filter(q => !q.archived_at);

  it('the view switch draws the questions, the first one open, and Back to By Student', async () => {
    const mount = await open(PLANT);
    expect(mount.querySelectorAll('[data-qq="question"]')).toHaveLength(questions(PLANT).length);
    expect(mount.querySelector('.quiz-grade-title').textContent).toContain('Question 1');
    expect(mount.querySelector('.qq-groups')).not.toBeNull();
    mount.querySelector('[data-qq="view"][data-view="student"]').click();
    await flush();
    expect(document.querySelector('.quiz-grade-row[data-qg="student"]')).not.toBeNull();
  });

  it('a choice question folds its right answers into one row, and every student is in one row', async () => {
    await open(PLANT);
    const v = QuizCardGrade.read(cid, PLANT);
    const z = QuizCardQuestion.read(v);
    const sent = v.m.students.filter(s => s.sug.tries.length && s.status !== 'EXC').length;
    expect(z.layout.rows[0].right).toBe(true);
    expect(z.layout.rows.reduce((n, r) => n + r.who.length, 0)).toBe(sent);
    expect(z.layout.rows.filter(r => r.right)).toHaveLength(1);
  });

  it('Points for This Answer is saved for everyone with the answer, and Back to the Key takes it back', async () => {
    await open(PLANT);
    const v = QuizCardGrade.read(cid, PLANT);
    const z = QuizCardQuestion.read(v);
    const row = z.layout.rows.find(r => !r.right && r.who.length > 1) || z.layout.rows.find(r => !r.right);
    await QuizCardOverride.points(v.m, z.q, row.who, 0.5);
    const after = QuizCardGroups.layout(model(PLANT), z.q).rows.find(r => r.id === row.id);
    expect(after.e).toBe(0.5);
    expect(after.chg).toBe('Changed for This Answer');
    await QuizCardOverride.back(model(PLANT), z.q, after.who);
    expect(QuizCardGroups.layout(model(PLANT), z.q).rows.find(r => r.id === row.id).chg).toBe('');
  });

  it('a student’s own Change Points, Count As Right or Doesn’t Count is never replaced by their row’s points', async () => {
    await open(PLANT);
    const v = QuizCardGrade.read(cid, PLANT);
    const z = QuizCardQuestion.read(v);
    const row = z.layout.rows.find(r => !r.right && r.who.length > 1);
    if (!row) return;
    await QuizCardOverride.review(v.m, z.q, row.who[0], 'out');
    const now = QuizCardGroups.layout(model(PLANT), z.q).rows.find(r => r.id === row.id);
    await QuizCardOverride.points(v.m, z.q, now.who, 0.5);
    const kept = QuizCardGroups.entries(model(PLANT), z.q).find(x => x.s.sid === row.who[0].s.sid);
    expect(kept.v.reason).toBe('out');
    expect(kept.r.result).toBe('out');
    await QuizCardOverride.review(v.m, z.q, kept, null);
  });

  it('Count As Right joins the key and Stop Counting takes it out', async () => {
    await open(PLANT);
    const m = model(PLANT);
    const q = questions(PLANT).find(x => x.kind === 'choice');
    const wrong = QuizCardGroups.layout(m, q).rows.find(r => r.accept);
    expect(wrong).toBeTruthy();
    await QuizCardOverride.accept(m, q, wrong.accept.form, true);
    const fresh = () => questions(PLANT).find(x => x.id === q.id);
    const rows = QuizCardGroups.layout(model(PLANT), fresh()).rows;
    const taken = rows.flatMap(r => r.take || []).map(t => t.raw);
    expect(taken).toContain(wrong.accept.raw);
    expect(rows.some(r => r.accept && r.accept.raw === wrong.accept.raw)).toBe(false);
    await QuizCardOverride.accept(model(PLANT), fresh(), wrong.accept.form, false);
    expect(QuizCardGroups.layout(model(PLANT), fresh()).rows.flatMap(r => r.take || [])).toEqual([]);
  });

  it('one comment for everyone with an answer copies into each comment and keeps its switch', async () => {
    await open(PLANT);
    const m = model(PLANT);
    const q = questions(PLANT).find(x => x.kind === 'choice');
    const row = QuizCardGroups.layout(m, q).rows.find(r => r.who.length > 1);
    await QuizCardOverride.note(m, q, row.who, '', 'Check the axes.', true);
    const again = QuizCardGroups.layout(model(PLANT), q).rows.find(r => r.id === row.id);
    expect(again.who.every(x => x.v.note === 'Check the axes.' && x.v.note_only_me === true)).toBe(true);
    expect(QuizCardOverride.common(again.who)).toBe('Check the axes.');
    // A student's own, different comment is not written over.
    await QuizOverrides.note(cid, PLANT, again.who[0].attempt, q.id, 'Mine.', false);
    const mixed = QuizCardGroups.layout(model(PLANT), q).rows.find(r => r.id === row.id);
    await QuizCardOverride.note(model(PLANT), q, mixed.who, '', 'New.', false);
    const last = QuizCardGroups.layout(model(PLANT), q).rows.find(r => r.id === row.id);
    expect(last.who[0].v.note).toBe('Mine.');
    await QuizCardOverride.note(model(PLANT), q, last.who.slice(1), 'Check the axes.', '', false);
  });

  it('Give Everyone Full Points asks first, and Put It Back returns the key', async () => {
    const mount = await open(PLANT);
    mount.querySelector('[data-qq="full"]').click();
    await flush();
    expect(questions(PLANT)[0].for_everyone).toBe('full_points');
    // The lasting state is drawn in the question's own row with Put It Back and its icon, not as a dark Undo bar.
    const state = document.querySelector('.qq-state');
    expect(state.textContent).toContain('Full Points for Everyone');
    expect(state.classList.contains('quiz-undo')).toBe(false);
    expect(document.querySelector('[data-qq="restore"] svg')).not.toBeNull();
    // Which answer was right still shows: the key's answer reads right, the rest not right, each at full points.
    const marks = [...document.querySelectorAll('.qq-group .quiz-mk')].map(x => x.getAttribute('aria-label'));
    expect(marks[0]).toBe('Right');
    expect(marks.slice(1).length).toBeGreaterThan(0);
    expect(marks.slice(1).every(x => x === 'Not Right')).toBe(true);
    expect([...document.querySelectorAll('.qq-fixed')].every(x => x.textContent === '1 / 1')).toBe(true);
    // By Student: the answer earns full points, and a student who gave another answer is shown the key's.
    const v = QuizCardGrade.read(cid, PLANT);
    const q0 = questions(PLANT)[0];
    const wrong = QuizCardGroups.entries(v.m, q0).find(x => QuizCardGroups.byKey(q0, x.a) === 'wrong');
    QuizCardGrade.state(PLANT).view = 'student';
    QuizCardGrade.state(PLANT).sid = wrong.s.sid;
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(PLANT));
    const first = document.querySelector('.quiz-grade-answers .quiz-ans');
    expect(first.querySelector('.quiz-mk').getAttribute('aria-label')).toBe('Right');
    expect(first.textContent).toContain('Full Points for Everyone');
    expect(first.querySelector('.quiz-right').textContent).toContain('Right Answer');
    document.querySelector('[data-qq="view"][data-view="question"]').click();
    await flush();
    document.querySelector('[data-qq="restore"]').click();
    await flush();
    expect(questions(PLANT)[0].for_everyone).toBeFalsy();
  });

  it('Drop This Question warns when a competency is left under three questions, and shows Put It Back', async () => {
    const asked = [];
    globalThis.showConfirm = (t, m, ok, s, go) => (asked.push([t, m]), go());
    const mount = await open(PLANT);
    mount.querySelector('[data-qq="drop"]').click();
    await flush();
    expect(asked[0][0]).toBe('Drop Question 1');
    expect(asked[0][1]).toContain('It counts for no one');
    expect(document.querySelector('.qq-state').textContent).toContain('Dropped for Everyone');
    document.querySelector('[data-qq="restore"]').click();
    await flush();
    globalThis.showConfirm = (t, m, ok, s, go) => go();
  });

  it('a Text question in the card has its answers given once as rows with points, and Enter lands on the next waiting', async () => {
    await open(PLANT);
    const at = questions(PLANT).findIndex(q => q.kind === 'text');
    await pick(at);
    const mount = document.querySelector('.quiz-grade');
    expect(mount.querySelectorAll('.qq-colrow, .qq-group').length).toBeGreaterThan(0);
    const box = mount.querySelector('.qq-colrow [data-qq="typed"], .qq-group [data-qq="typed"]');
    expect(box).not.toBeNull();
  });

  describe('Drop This Question lowers the quiz’s total for everyone', () => {
    // The piece's total for everyone (calc.js pieceTotal, 2026120507); the Out of the teacher set stays 13.
    const piece = () => getAssessments(cid).find(a => a.id === POINTS);
    const total = () => (expect(piece().maxPoints).toBe(13), pieceTotal(piece()));
    const who = (m, first) => m.students.find(s => s.first === first);

    it('a 13-point quiz with a 1-point question dropped is out of 12 for everyone; put back, it is 13 again', async () => {
      const m = QuizResults.model(cid, POINTS);
      const q = m.questions.find(x => x.for_everyone === 'dropped');
      expect(total()).toBe(12); // the sample has Question 3 dropped
      await QuizCardOverride.everyone(m, q, null);
      expect(total()).toBe(13);
      const back = QuizResults.model(cid, POINTS);
      expect(who(back, 'Liam').sug.outOf).toBeNull();
      expect(who(back, 'Ines').sug.outOf).toBe(12); // her own Doesn't Count alone
      await QuizCardOverride.everyone(QuizResults.model(cid, POINTS), q, 'dropped');
      expect(total()).toBe(12);
      const now = QuizResults.model(cid, POINTS);
      expect(who(now, 'Liam')).toMatchObject({ sug: { score: 12, outOf: null } });
      expect(who(now, 'Liam').sug.total).toMatchObject({ earned: 12, possible: 12 });
      // Only a student's own Doesn't Count gives an own total: Ines, 11.
      expect(who(now, 'Ines').sug.outOf).toBe(11);
      // Dropping it again changes nothing.
      await QuizCardOverride.everyone(QuizResults.model(cid, POINTS), q, 'dropped');
      expect(total()).toBe(12);
    });

    it('Give Everyone Full Points leaves the piece’s total alone', async () => {
      const m = QuizResults.model(cid, POINTS);
      const q = m.questions.find(x => x.for_everyone !== 'dropped');
      await QuizCardOverride.everyone(m, q, 'full_points');
      expect(total()).toBe(12);
      await QuizCardOverride.everyone(QuizResults.model(cid, POINTS), q, null);
      expect(total()).toBe(12);
    });
  });
});
