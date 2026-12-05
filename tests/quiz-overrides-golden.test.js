/**
 * The quiz overrides' grade math (G2 of docs/plans/quiz-board-build-plan.md;
 * migration 2026120501; shared/calc.js quizSuggestions): one golden case per
 * new rule, each worked out by hand on one ten-point quiz.
 *
 * The order for one answer, first that applies: Dropped for everyone or
 * Doesn't Count for this student (out); Change Points or Count As Right;
 * Give Everyone Full Points; on Text the points given by hand, then Points
 * for This Answer; on other kinds Points for This Answer, then the key and
 * its accepted answers. A competency still needs three questions that count.
 * Points scoring's score is scaled back to the whole quiz when a question is
 * out; Complete/Incomplete is Complete with no blank answer. An Excused
 * student who sent the quiz is in neither of the results screen's counts.
 *
 * Every number here is a suggestion: nothing is written (rule 1 of the plan).
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const T1 = 'tag-1';
const T2 = 'tag-2';
const T3 = 'tag-3';
const COMP = { tries: 1, counts: 'best', scoring: 'competencies', tagIds: [T1, T2, T3] };
const POINTS = { ...COMP, scoring: 'points' };

const choice = (id, tag, points, right, multiple) => ({
  id,
  kind: 'choice',
  tag_id: tag,
  points,
  multiple: !!multiple,
  choices: ['a', 'b', 'c'].map(x => ({ id: id + '-' + x, text: x })),
  key: { answer: right || [id + '-a'], tolerance: null, why: null },
});

/* The quiz: ten points, three competencies.
   T1: c1, c2, c3 (1 point each). T2: n1 (a Number, 2 points, 12.5 within 0.1), t1 (Text, 2), f1 (True or False,
   1, false). T3: m1 (two right of three, 2 points). */
function quiz() {
  return [
    choice('c1', T1, 1),
    choice('c2', T1, 1),
    choice('c3', T1, 1),
    { id: 'n1', kind: 'number', tag_id: T2, points: 2, key: { answer: 12.5, tolerance: 0.1, why: null } },
    { id: 't1', kind: 'text', tag_id: T2, points: 2, key: { answer: null } },
    { id: 'f1', kind: 'true_false', tag_id: T2, points: 1, key: { answer: false } },
    choice('m1', T3, 2, ['m1-a', 'm1-b'], true),
  ];
}
const a = (question_id, answer, given_points) => ({ question_id, answer, given_points: given_points ?? null });
/* The answers that earn all ten. */
const ALL_RIGHT = () => [
  a('c1', ['c1-a']),
  a('c2', ['c2-a']),
  a('c3', ['c3-a']),
  a('n1', 12.5),
  a('t1', 'Light.', 2),
  a('f1', false),
  a('m1', ['m1-a', 'm1-b']),
];
let n = 0;
const sent = (answers, reviews, t) => ({
  attempt_id: 'att-' + ++n,
  try: t || 1,
  sent_at: '2026-12-05T10:0' + (t || 1) + ':00Z',
  answers,
  reviews: reviews || [],
});
const rv = (question_id, reason, points, note, note_only_me) => ({
  question_id,
  reason: reason || null,
  points: points ?? null,
  note: note || null,
  note_only_me: !!note_only_me,
});
const swap = (list, id, answer, given) => list.map(x => (x.question_id === id ? a(id, answer, given) : x));
const drop = (list, id) => list.filter(x => x.question_id !== id);
const run = (qs, tries, settings) => quizSuggestions(qs, null, tries, settings || COMP);
const comp = (out, tag) => out.competencies.find(c => c.tagId === tag);

describe('quiz overrides: the golden cases', () => {
  it('no override: what it was (10 of 10, every level 4, score 10)', () => {
    const out = run(quiz(), [sent(ALL_RIGHT())], POINTS);
    expect(out.total).toEqual({ earned: 10, possible: 10, state: 'level', level: 4 });
    expect(out.score).toBe(10);
    expect(out.complete).toBe(null);
  });

  it('Drop This Question: out of everyone’s earned and possible, result out, and its competency’s count', () => {
    const qs = quiz().map(q => (q.id === 'c1' ? { ...q, for_everyone: 'dropped' } : q));
    // Right on c1, which no longer counts: 9 of 9.
    const out = run(qs, [sent(ALL_RIGHT())]);
    expect(out.total).toMatchObject({ earned: 9, possible: 9, state: 'level' });
    expect(out.marked.questions.c1).toEqual({ earned: 0, result: 'out' });
    expect(out.marked.possible).toBe(9);
    // T1 keeps two questions: too few for a level.
    expect(comp(out, T1)).toMatchObject({ questions: 2, state: 'too_few', level: 0 });
    // Points: 9 of 9 is the whole quiz's 10.
    expect(run(qs, [sent(ALL_RIGHT())], POINTS).score).toBe(10);
    // Wrong on c2 too: 8 of 9 scales to 8.889 of 10 (88.9%, Extending).
    const wrong = run(qs, [sent(swap(ALL_RIGHT(), 'c2', ['c2-b']))], POINTS);
    expect(wrong.total).toMatchObject({ earned: 8, possible: 9, level: 4 });
    expect(wrong.score).toBe(8.88888888889);
  });

  it('Doesn’t Count for one student: out of that student’s earned and possible only', () => {
    const answers = swap(ALL_RIGHT(), 'n1', 3);
    const out = run(quiz(), [sent(answers, [rv('n1', 'out')])], POINTS);
    expect(out.marked.questions.n1).toEqual({ earned: 0, result: 'out' });
    expect(out.total).toMatchObject({ earned: 8, possible: 8, state: 'level', level: 4 });
    expect(out.score).toBe(10);
    // Without it, the same answers are 8 of 10.
    expect(run(quiz(), [sent(answers)], POINTS).score).toBe(8);
    // T2 keeps t1 and f1: too few.
    expect(comp(run(quiz(), [sent(answers, [rv('n1', 'out')])]), T2)).toMatchObject({ questions: 2, state: 'too_few' });
  });

  it('Doesn’t Count beats every other override, Full Points and the key', () => {
    const qs = quiz().map(q => (q.id === 'c3' ? { ...q, for_everyone: 'full_points' } : q));
    const out = run(qs, [sent(ALL_RIGHT(), [rv('c3', 'out', null, 'Not counted: the picture was missing.')])]);
    expect(out.marked.questions.c3).toEqual({ earned: 0, result: 'out' });
    expect(out.total).toMatchObject({ earned: 9, possible: 9 });
  });

  it('Change Points: that many, never more than the question is worth; it beats Full Points', () => {
    const qs = quiz().map(q => (q.id === 'c2' ? { ...q, for_everyone: 'full_points' } : q));
    const answers = swap(ALL_RIGHT(), 'c1', ['c1-b']);
    const out = run(qs, [sent(answers, [rv('c1', 'changed', 0.5), rv('c2', 'changed', 0)])]);
    expect(out.marked.questions.c1).toEqual({ earned: 0.5, result: 'partly' });
    expect(out.marked.questions.c2).toEqual({ earned: 0, result: 'wrong' });
    expect(out.total).toMatchObject({ earned: 8.5, possible: 10 });
    // 5 on a 1-point question is 1.
    const capped = run(quiz(), [sent(answers, [rv('c1', 'changed', 5)])]);
    expect(capped.marked.questions.c1).toEqual({ earned: 1, result: 'right' });
  });

  it('Count As Right on a blank answer: full points', () => {
    const out = run(quiz(), [sent(drop(ALL_RIGHT(), 'f1'), [rv('f1', 'right')])]);
    expect(out.marked.questions.f1).toEqual({ earned: 1, result: 'right' });
    expect(out.total.earned).toBe(10);
  });

  it('Give Everyone Full Points: every student, blank or wrong, earns the question’s points', () => {
    const qs = quiz().map(q => (q.id === 'm1' ? { ...q, for_everyone: 'full_points' } : q));
    const blank = run(qs, [sent(drop(ALL_RIGHT(), 'm1'))]);
    const wrong = run(qs, [sent(swap(ALL_RIGHT(), 'm1', ['m1-c']))]);
    for (const out of [blank, wrong]) {
      expect(out.marked.questions.m1).toEqual({ earned: 2, result: 'right' });
      expect(out.total).toMatchObject({ earned: 10, possible: 10 });
    }
  });

  it('Text: the points given by hand beat Points for This Answer, which counts while none are given', () => {
    const given = swap(ALL_RIGHT(), 't1', 'More light.', 1);
    expect(run(quiz(), [sent(given, [rv('t1', 'answer', 2)])]).marked.questions.t1).toEqual({
      earned: 1,
      result: 'partly',
    });
    const waiting = swap(ALL_RIGHT(), 't1', 'More light.', null);
    expect(run(quiz(), [sent(waiting)]).marked.questions.t1).toEqual({ earned: 0, result: 'waiting' });
    const grouped = run(quiz(), [sent(waiting, [rv('t1', 'answer', 1.5)])]);
    expect(grouped.marked.questions.t1).toEqual({ earned: 1.5, result: 'partly' });
    expect(grouped.waiting).toBe(0);
    expect(grouped.total).toMatchObject({ earned: 9.5, state: 'level' });
  });

  it('Points for This Answer on any other kind beats the key, and loses to Full Points', () => {
    const answers = swap(ALL_RIGHT(), 'm1', ['m1-a']);
    expect(run(quiz(), [sent(answers, [rv('m1', 'answer', 1)])]).marked.questions.m1).toEqual({
      earned: 1,
      result: 'partly',
    });
    const right = run(quiz(), [sent(ALL_RIGHT(), [rv('m1', 'answer', 0)])]);
    expect(right.marked.questions.m1).toEqual({ earned: 0, result: 'wrong' });
    const qs = quiz().map(q => (q.id === 'm1' ? { ...q, for_everyone: 'full_points' } : q));
    expect(run(qs, [sent(answers, [rv('m1', 'answer', 1)])]).marked.questions.m1).toEqual({
      earned: 2,
      result: 'right',
    });
  });

  it('accepted answers: each kind, that answer exactly; a note alone changes nothing', () => {
    const qs = quiz().map(q =>
      q.id === 'n1'
        ? { ...q, key: { ...q.key, accepted: [12] } }
        : q.id === 'm1'
          ? { ...q, key: { ...q.key, accepted: [['m1-a', 'm1-c']] } }
          : q.id === 'f1'
            ? { ...q, key: { ...q.key, accepted: [true] } }
            : q,
    );
    const one = (id, answer) =>
      run(qs, [sent(swap(ALL_RIGHT(), id, answer), [rv(id, null, null, 'Only Me note', true)])]).marked.questions[id];
    expect(one('n1', 12)).toEqual({ earned: 2, result: 'right' });
    expect(one('n1', 12.05)).toEqual({ earned: 0, result: 'wrong' }); // within the key's 0.1 of neither 12.5 nor 12
    expect(one('n1', 12.45)).toEqual({ earned: 2, result: 'right' }); // the key's own tolerance
    expect(one('m1', ['m1-c', 'm1-a'])).toEqual({ earned: 2, result: 'right' });
    expect(one('m1', ['m1-c'])).toEqual({ earned: 0, result: 'wrong' });
    expect(one('f1', true)).toEqual({ earned: 1, result: 'right' });
  });

  it('Best compares tries by percent: 7 of 8 (one question out) beats 8 of 10', () => {
    const first = sent(swap(ALL_RIGHT(), 'm1', ['m1-c']), [], 1); // 8 of 10
    const second = sent(swap(swap(ALL_RIGHT(), 'n1', 3), 'c1', ['c1-b']), [rv('n1', 'out')], 2); // 7 of 8
    const out = run(quiz(), [first, second], { ...POINTS, tries: 2, counts: 'best' });
    expect(out.tries.map(t => [t.earned, t.possible])).toEqual([
      [8, 10],
      [7, 8],
    ]);
    expect(out.counted.try).toBe(2);
    expect(out.score).toBe(8.75);
  });

  it('every question out for a student: no suggestion and nothing to write', () => {
    const qs = quiz().map(q => ({ ...q, for_everyone: 'dropped' }));
    const out = run(qs, [sent(ALL_RIGHT())], POINTS);
    expect(out.total).toMatchObject({ earned: 0, possible: 0, state: 'none', level: 0 });
    expect(out.score).toBe(null);
    expect(out.competencies.map(c => c.state)).toEqual(['none', 'none', 'none']);
  });

  it('Complete/Incomplete: Complete with no blank answer among the questions that count', () => {
    const CI = { ...COMP, scoring: 'complete' };
    const full = run(quiz(), [sent(swap(ALL_RIGHT(), 'n1', 3))], CI);
    expect(full).toMatchObject({ complete: true, score: 1 });
    expect(full.total).toMatchObject({ state: 'level', level: 4 });
    expect(full.competencies.map(c => c.state)).toEqual(['total', 'total', 'total']);
    const blank = run(quiz(), [sent(swap(ALL_RIGHT(), 't1', '   '))], CI);
    expect(blank).toMatchObject({ complete: false, score: 0 });
    // A Text answer waiting does not hold it.
    expect(run(quiz(), [sent(swap(ALL_RIGHT(), 't1', 'Light.', null))], CI)).toMatchObject({ complete: true });
    // A blank on a dropped question, or one that doesn't count for the student, is not a blank.
    const qs = quiz().map(q => (q.id === 't1' ? { ...q, for_everyone: 'dropped' } : q));
    expect(run(qs, [sent(drop(ALL_RIGHT(), 't1'))], CI)).toMatchObject({ complete: true });
    expect(run(quiz(), [sent(drop(ALL_RIGHT(), 'f1'), [rv('f1', 'out')])], CI)).toMatchObject({ complete: true });
    // Best: any sent try with nothing blank.
    const two = [sent(ALL_RIGHT(), [], 1), sent(drop(ALL_RIGHT(), 'f1'), [], 2)];
    expect(run(quiz(), two, { ...CI, tries: 2, counts: 'best' })).toMatchObject({ complete: true });
    expect(run(quiz(), two, { ...CI, tries: 2, counts: 'latest' })).toMatchObject({ complete: false });
  });
});
