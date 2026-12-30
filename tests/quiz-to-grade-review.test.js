/**
 * A quiz in To Grade, the review's cases (Quiz Answers Board, G6b): two tries under Best and Latest, a
 * reopened try, a returned student with and without a new try, a Text answer waiting on an earlier try, the
 * stack's counts agreeing with To Grade, and GraderQuiz.load's call count (offline, probe failed, Demo Mode,
 * the limits).
 *
 * Decided by call 2 ("until every sent answer is assessed and its levels confirmed"): a Text answer waiting
 * on ANY sent try keeps the student in To Grade, even when a later try counts. That is also what the results
 * screen's own toAssess adds up.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = 'quiz-review';

let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
});
afterEach(() => {
  window.isDemoMode = wasDemo;
  clearClass(CID);
  localStorage.clear();
  vi.useRealTimers();
});

/* ── GraderQuiz.load ─────────────────────────────────────────────── */

const CLASSES = ['la', 'lb', 'lc', 'ld', 'le'];
const PIECES = 30;
const pid = (c, i) => '1' + String(CLASSES.indexOf(c)) + String(i).padStart(6, '0') + '-0000-4000-8000-000000000000';

describe('GraderQuiz.load', () => {
  let loads;
  let tries;
  let quizzes; // aids that have a quiz
  let spies;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T09:00:00Z'));
    localStorage.clear();
    localStorage.setItem('fv-build-quizCard', '1');
    GraderQuiz.forget();
    loads = 0;
    tries = 0;
    quizzes = new Set([pid('la', 3), pid('lb', 4)]);
    CLASSES.forEach(c =>
      seedClass(c, {
        students: [],
        assessments: Array.from({ length: PIECES }, (_, i) => ({
          id: pid(c, i),
          title: 'P' + i,
          tagIds: [],
          date: '2026-10-' + String(i + 1).padStart(2, '0'),
          type: 'formative',
        })),
        courseConfigs: { student_page_enabled: true },
      }),
    );
    spies = [
      vi.spyOn(QuizData, 'onServer').mockReturnValue(true),
      vi.spyOn(QuizData, 'probe').mockResolvedValue(true),
      vi.spyOn(QuizData, 'load').mockImplementation(async (cid, aid) => {
        loads++;
        return { quiz: quizzes.has(aid) ? { tries: 1 } : null, questions: [], archived: [] };
      }),
      vi.spyOn(QuizTries, 'load').mockImplementation(async () => {
        tries++;
        return { students: [] };
      }),
    ];
  });
  afterEach(() => {
    spies.forEach(s => s.mockRestore());
    CLASSES.forEach(clearClass);
  });
  const settle = async () => {
    for (let i = 0; i < 400; i++) await Promise.resolve();
  };
  const sweep = async () => {
    CLASSES.forEach(c => GraderQuiz.load(c));
    await settle();
  };
  const minutes = m => vi.setSystemTime(new Date(Date.now() + m * 60000));

  it('first load asks the newest 20 pieces of each class, then the rest a minute later; nothing is asked twice', async () => {
    await sweep();
    expect(loads).toBe(5 * 20);
    await sweep();
    // Within the minute: nothing new, no pieces asked again.
    expect(loads).toBe(5 * 20);
    minutes(1.1);
    await sweep();
    expect(loads).toBe(5 * PIECES);
  });

  it('afterwards a sweep costs the 2 quizzes and a slow round of 5 pieces a class, never every piece', async () => {
    await sweep();
    minutes(1.1);
    await sweep();
    expect(loads).toBe(150);
    // Three minutes on: the two quizzes (and their tries), and a round of 5 pieces a class.
    minutes(3.1);
    loads = 0;
    tries = 0;
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
    expect(tries).toBe(2);
    // A minute later nothing is due.
    minutes(1);
    loads = 0;
    await sweep();
    expect(loads).toBe(0);
    // Two minutes after that the quizzes again, and the round once three minutes have passed.
    minutes(2.1);
    loads = 0;
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
  });

  it('is remembered across page loads: a new page asks the quizzes and one slow round, not every piece', async () => {
    await sweep();
    minutes(1.1);
    await sweep();
    GraderQuiz.forget();
    loads = 0;
    minutes(5);
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
  });

  it('keeps nothing from an offline read, and asks again', async () => {
    QuizData.load.mockImplementation(async () => {
      loads++;
      return null;
    });
    await sweep();
    expect(JSON.parse(localStorage.getItem('fv-quiz-seen-la') || '{}')).toEqual({});
    minutes(1.1);
    loads = 0;
    await sweep();
    expect(loads).toBe(5 * 20);
  });

  it('asks nothing where the probe says the server keeps no quizzes, or the class is in Demo Mode', async () => {
    QuizData.probe.mockResolvedValue(false);
    await sweep();
    expect(loads).toBe(0);
    QuizData.probe.mockResolvedValue(true);
    QuizData.onServer.mockReturnValue(false);
    await sweep();
    expect(loads).toBe(0);
  });

  it('asks nothing when the probe fails', async () => {
    QuizData.probe.mockRejectedValue(new Error('down'));
    await sweep();
    expect(loads).toBe(0);
  });

  it('is not started by the app icon’s count', async () => {
    const count = AppBadgeTeacher.toGrade();
    await settle();
    expect(loads).toBe(0);
    expect(count === null || typeof count === 'number').toBe(true);
  });
});
