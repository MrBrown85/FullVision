/**
 * A quiz counts in To Grade while an answer waits (Quiz Answers Board, G6;
 * docs/decisions/2026-12-05-quiz-board-calls.md, call 2), and the Inbox draws
 * its stack. Behind the quizCard build switch.
 *
 * Fixture: one Competencies quiz (three choices and one Text answer on one
 * competency). Ava sent, her Text answer assessed, nothing confirmed; Ben's
 * Text answer is not assessed; Cara is marked Missing; Dev Excused; Eli sent
 * and was confirmed; Gus sent nothing.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = 'quiz-tograde';
const T1 = 'qt-t1';
const QZ = 'qt-quiz';
const NAMES = ['Ava', 'Ben', 'Cara', 'Dev', 'Eli', 'Gus'];
const sid = n => 'qt-' + n.toLowerCase();

let n = 0;
const uuid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
const choice = () => {
  const choices = [0, 1, 2].map(() => ({ id: uuid(), text: 'Choice ' + n }));
  return {
    kind: 'choice',
    prompt: 'Pick one ' + n,
    multiple: false,
    points: 1,
    tag_id: T1,
    choices,
    key: { answer: [choices[0].id], tolerance: null, why: null },
  };
};
const textQ = () => ({
  kind: 'text',
  prompt: 'Why?',
  multiple: false,
  points: 2,
  tag_id: T1,
  key: { answer: null, tolerance: null, why: null },
});

const realOn = BuildFlags.on;
// On: as a device turns it on. Off: stubbed, the only way once the switch is on by default.
function seed(flag) {
  localStorage.clear();
  clearClass(CID);
  seedClass(CID, {
    students: NAMES.map((name, i) => ({
      id: sid(name),
      firstName: name,
      lastName: String.fromCharCode(65 + i) + 'ston',
    })),
    learningMaps: {
      subjects: [],
      sections: [
        { id: 'qt-s1', name: 'Questioning', tags: [{ id: T1, label: 'Questioning', code: 'QP1', text: 'Ask' }] },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: QZ, title: 'Light Check', tagIds: [T1], date: '2026-11-10', type: 'summative' }],
    scores: {},
    statuses: { [sid('Cara') + ':' + QZ]: 'NS', [sid('Dev') + ':' + QZ]: 'EXC' },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  if (flag) localStorage.setItem('fv-build-quizCard', '1');
  else BuildFlags.on = name => name !== 'quizCard' && realOn(name);
  const saved = _quizDemoSave(
    CID,
    QZ,
    Object.assign(quizDefaults(), {
      tries: 1,
      counts: 'best',
      updated_at: null,
      questions: [choice(), choice(), choice(), textQ()],
    }),
    [T1],
  );
  expect(saved.ok).toBe(true);
  const qs = saved.quiz.questions;
  const tryOf = (given, day) => ({
    attempt_id: uuid(),
    try: 1,
    started_at: '2026-11-1' + day + 'T18:00:00.000Z',
    sent_at: '2026-11-1' + day + 'T18:20:00.000Z',
    reopened_at: null,
    question_order: { questions: qs.map(x => x.id), choices: {} },
    marked: null,
    marked_at: null,
    answers: qs.map(q =>
      Object.assign(
        { question_id: q.id, saved_at: '2026-11-1' + day + 'T18:10:00.000Z', given_points: null, note: null },
        q.kind === 'text' ? { answer: 'Because.', given_points: given } : { answer: q.key.answer.slice() },
      ),
    ),
  });
  const tries = {
    [sid('Ava')]: { tries: [tryOf(2, 3)] },
    [sid('Ben')]: { tries: [tryOf(null, 4)] },
    [sid('Cara')]: { tries: [tryOf(1, 3)] },
    [sid('Dev')]: { tries: [tryOf(1, 3)] },
    [sid('Eli')]: { tries: [tryOf(1, 5)] },
  };
  expect(saveDemoQuizTriesSeed(CID, QZ, tries)).toBe(true);
}

const counts = () => GraderWork.classWorkCounts(CID);
const waiting = () => counts().tograde;
function confirm() {
  const m = QuizResults.model(CID, QZ);
  const plan = GraderWork.quizConfirmPlan(CID, QZ, QuizResults.confirmRows(m));
  return Grader.confirmQuiz(CID, QZ, plan);
}
const waitingIds = () => GraderWork.workCounts(CID, QZ).ids.tograde;
const triesOf = name => QuizTries.get(CID, QZ).students.find(s => s.enrollment_id === sid(name)).tries;
const textId = () => QuizData.get(CID, QZ).questions.find(q => q.kind === 'text').id;
// The page being idle between two reads, as it is between two draws.
const idle = () => Promise.resolve();

let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
});
afterEach(() => {
  BuildFlags.on = realOn;
  window.isDemoMode = wasDemo;
  clearClass(CID);
  localStorage.clear();
});

describe('a quiz in To Grade', () => {
  it('counts nothing while the quizCard switch is off', () => {
    seed(false);
    expect(waiting()).toBe(0);
    expect(GraderQuiz.work(CID, QZ)).toBe(null);
  });

  it('counts a sent try that is not confirmed or has a Text answer waiting, and no one else', () => {
    seed(true);
    // Ava (assessed, unconfirmed), Ben (Text waiting), Eli (unconfirmed). Not Cara (Missing), Dev (Excused), Gus (sent nothing).
    expect(waitingIds()).toEqual([sid('Ava'), sid('Ben'), sid('Eli')]);
    expect(waiting()).toBe(3);
    const w = GraderQuiz.work(CID, QZ);
    expect(w.sent).toBe(3);
    expect(w.toAssess).toBe(1);
    expect(counts().pieces).toEqual([{ aid: QZ, tograde: 3, toreturn: 0, notin: 0 }]);
  });

  it('leaves the count once the answer is assessed and the levels confirmed', async () => {
    seed(true);
    confirm();
    await idle();
    // Ben's Text answer still waits, so Confirm stores nothing for him.
    expect(waitingIds()).toEqual([sid('Ben')]);
    QuizTries.mark(CID, QZ, triesOf('Ben')[0].attempt_id, textId(), 1, null);
    await idle();
    // Assessed but not confirmed is still waiting.
    expect(waitingIds()).toEqual([sid('Ben')]);
    confirm();
    await idle();
    expect(waiting()).toBe(0);
  });

  it('counts a confirmed student again when their counted try has since changed', async () => {
    seed(true);
    QuizTries.mark(CID, QZ, triesOf('Ben')[0].attempt_id, textId(), 1, null);
    await idle();
    confirm();
    await idle();
    expect(waiting()).toBe(0);
    QuizTries.mark(CID, QZ, triesOf('Eli')[0].attempt_id, textId(), 2, null);
    await idle();
    expect(waitingIds()).toEqual([sid('Eli')]);
  });
});

describe('the Inbox quiz stack', () => {
  it('is one stack with its counts, and is not in the grader queue', () => {
    seed(true);
    const q = DashInboxQueue.build(CID, {});
    expect(q.on).toBe(true);
    expect(q.toGrade).toBe(3);
    expect(q.stacks).toHaveLength(1);
    expect(q.stacks[0]).toMatchObject({
      aid: QZ,
      title: 'Light Check',
      tograde: 3,
      quiz: { sent: 3, toAssess: 1, waiting: 3 },
    });
    expect(DashInboxQueue.order(CID)).toEqual([]);
  });

  it('draws as a quiz stack that opens the results, with the answers to assess in its caption', () => {
    seed(true);
    const html = DashInboxStacks.html(CID, null, DashInboxQueue.build(CID, {}));
    expect(html).toContain('data-dash-inbox="stack-quiz"');
    expect(html).toContain('qz-sheet');
    expect(html).toContain('1 to Assess');
    expect(html).toContain('Light Check, 3 to grade, 1 to assess. Open the results.');
  });

  it('says Ready to Confirm when only levels wait', async () => {
    seed(true);
    QuizTries.mark(CID, QZ, triesOf('Ben')[0].attempt_id, textId(), 1, null);
    await idle();
    const html = DashInboxStacks.html(CID, null, DashInboxQueue.build(CID, {}));
    expect(html).toContain('Ready to Confirm');
  });

  it('is not drawn with the switch off', () => {
    seed(false);
    expect(DashInboxQueue.build(CID, {}).stacks).toEqual([]);
  });

  // G8: a quiz stack had no dot, and was placed by its newest try where every other stack goes by its oldest work.
  it('has the new-work dot when a try came in since the last look, and none before', () => {
    seed(true);
    // Ava sent on the 13th, Ben on the 14th, Eli on the 15th.
    const since = seen => DashInboxQueue.build(CID, { seen }).stacks[0];
    expect(since('2026-11-14T00:00:00.000Z').isNew).toBe(true);
    expect(since('2026-11-16T00:00:00.000Z').isNew).toBe(false);
    expect(since(null).isNew).toBe(false);
    const html = DashInboxStacks.html(CID, null, DashInboxQueue.build(CID, { seen: '2026-11-14T00:00:00.000Z' }));
    expect(html).toContain('dash-inbox-stack-dot');
    expect(html).toContain('Light Check, 3 to grade, 1 to assess, new work. Open the results.');
    expect(DashInboxStacks.html(CID, null, DashInboxQueue.build(CID, {}))).not.toContain('dash-inbox-stack-dot');
  });

  it('is placed by its oldest waiting try, as every stack is by its oldest waiting work', () => {
    seed(true);
    expect(GraderQuiz.work(CID, QZ)).toMatchObject({
      at: '2026-11-15T18:20:00.000Z',
      from: '2026-11-13T18:20:00.000Z',
    });
    expect(DashInboxQueue.build(CID, {}).stacks[0].at).toBe('2026-11-13T18:20:00.000Z');
  });

  it('never goes ahead of a stack with late work; otherwise newest work first', () => {
    const at = d => '2026-11-' + d + 'T18:00:00.000Z';
    const stacks = [
      { title: 'Old Map', at: at(10), late: false },
      { title: 'Light Check', at: at(14), late: false, quiz: {} },
      { title: 'Lab Report', at: at(12), late: true },
      { title: 'Essay', at: at(16), late: false },
      { title: 'Poster', at: at(11), late: false, quiz: {} },
    ];
    DashInboxQuiz.order(stacks);
    // The late Lab Report (the 12th) comes before the newer quiz, which goes just after it; the older quiz keeps its place.
    expect(stacks.map(s => s.title)).toEqual(['Essay', 'Lab Report', 'Light Check', 'Poster', 'Old Map']);
    // With no late work, newest first, quiz or not.
    const plain = stacks.map(s => Object.assign({}, s, { late: false }));
    DashInboxQuiz.order(plain);
    expect(plain.map(s => s.title)).toEqual(['Essay', 'Light Check', 'Lab Report', 'Poster', 'Old Map']);
  });
});

/* G8: Assignments counts Returns after every click and key, asking every piece whether it is a quiz, and each ask parsed
   Demo Mode's quiz stores again (once per question for the answered flags): building a quiz by the keyboard took three
   times as long with the switch on. The stores are parsed once while their text is unchanged. */
describe('reading the quizzes for the counts', () => {
  it('reads no tries for a piece that is not a quiz', () => {
    seed(true);
    saveAssessments(
      CID,
      getAssessments(CID).concat([
        { id: 'qt-plain', title: 'Plain', tagIds: [T1], date: '2026-11-11', type: 'summative' },
      ]),
    );
    const read = vi.spyOn(QuizTries, 'get');
    try {
      expect(QuizResults.model(CID, 'qt-plain')).toBe(null);
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
    }
  });

  it('parses the stores once while they are unchanged, and reads a change at once', async () => {
    seed(true);
    const stores = () => ['gb-quiz-tries-' + CID, 'gb-quizzes-' + CID].map(k => localStorage.getItem(k));
    GraderQuiz.work(CID, QZ);
    await idle();
    const parse = vi.spyOn(JSON, 'parse');
    const parsed = () => parse.mock.calls.filter(c => stores().indexOf(c[0]) >= 0).length;
    try {
      for (let i = 0; i < 3; i++) {
        expect(GraderQuiz.work(CID, QZ).toAssess).toBe(1);
        await idle();
      }
      expect(parsed()).toBe(0);
      // A change is read at once: Ben's Text answer assessed.
      QuizTries.mark(CID, QZ, triesOf('Ben')[0].attempt_id, textId(), 1, null);
      await idle();
      expect(GraderQuiz.work(CID, QZ).toAssess).toBe(0);
    } finally {
      parse.mockRestore();
    }
  });
});
