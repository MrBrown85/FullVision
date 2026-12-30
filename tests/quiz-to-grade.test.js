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
});

/* G8: Assignments counts Returns after every click and key, asking every piece whether it is a quiz, and each ask parsed
   Demo Mode's quiz stores again (once per question for the answered flags): building a quiz by the keyboard took three
   times as long with the switch on. The stores are parsed once while their text is unchanged. */
describe('reading the quizzes for the counts', () => {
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
