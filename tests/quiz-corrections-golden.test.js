/**
 * Corrections' grade math (docs/decisions/2026-12-08-quiz-corrections.md; migration 2026120802;
 * docs/decisions/2026-12-08-quiz-corrections.md; shared/calc.ts _quizFixed): one golden case per rule, each worked
 * out by hand on the overrides' ten-point quiz.
 *
 * A fix the student sent for an answer marked Not Right earns back a share of the points the answer missed when the
 * fix is right by the key (or one of its accepted answers): None 0, Half 0.5, All 1 (Points Back; Half is the
 * default, call 6). A fix that is not right changes nothing. Never a Text answer, an answer that does not count, one
 * already full, Change Points or Count As Right for this student, or Full Points for Everyone. With Corrections off a
 * fix counts for nothing, and with no fix every suggestion is what it was.
 *
 * Every number here is a suggestion: nothing is written (rule 1 of the plan). A confirmed score moves only by Update
 * and Return.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const T1 = 'tag-1';
const T2 = 'tag-2';
const T3 = 'tag-3';
const COMP = { tries: 1, counts: 'best', scoring: 'competencies', tagIds: [T1, T2, T3] };
const POINTS = { ...COMP, scoring: 'points', maxPoints: 10 };

const choice = (id, tag, points, right, multiple) => ({
  id,
  kind: 'choice',
  tag_id: tag,
  points,
  multiple: !!multiple,
  choices: ['a', 'b', 'c'].map(x => ({ id: id + '-' + x, text: x })),
  key: { answer: right || [id + '-a'], tolerance: null, why: null },
});
/* Ten points. T1: c1, c2, c3 (1 point each). T2: n1 (a Number, 2 points, 12.5 within 0.1), t1 (Text, 2), f1 (True
   or False, 1, false). T3: m1 (two right of three, 2 points). */
const quiz = () => [
  choice('c1', T1, 1),
  choice('c2', T1, 1),
  choice('c3', T1, 1),
  { id: 'n1', kind: 'number', tag_id: T2, points: 2, key: { answer: 12.5, tolerance: 0.1, why: null } },
  { id: 't1', kind: 'text', tag_id: T2, points: 2, key: { answer: null } },
  { id: 'f1', kind: 'true_false', tag_id: T2, points: 1, key: { answer: false } },
  choice('m1', T3, 2, ['m1-a', 'm1-b'], true),
];
const a = (question_id, answer, given_points) => ({ question_id, answer, given_points: given_points ?? null });
/* Seven of ten: c3 Not Right (1 point), n1 Not Right (2 points), everything else right. */
const SEVEN = () => [
  a('c1', ['c1-a']),
  a('c2', ['c2-a']),
  a('c3', ['c3-b']),
  a('n1', 11.5),
  a('t1', 'Light.', 2),
  a('f1', false),
  a('m1', ['m1-a', 'm1-b']),
];
const fx = (question_id, answer, why) => ({ question_id, answer, why: why ?? null, sent_at: '2026-12-08T10:00:00Z' });
let n = 0;
const sent = (answers, fixes, reviews, t) => ({
  attempt_id: 'att-' + ++n,
  try: t || 1,
  sent_at: '2026-12-05T10:0' + (t || 1) + ':00Z',
  answers,
  reviews: reviews || [],
  fixes: fixes || [],
});
const rv = (question_id, reason, points) => ({
  question_id,
  reason,
  points: points ?? null,
  note: null,
  note_only_me: false,
});
const sug = (tries, set, back) => quizSuggestions(quiz(), null, tries, back === undefined ? set : { ...set, back });
const q = (s, id) => s.counted.questions[id];

describe('Corrections: a right fix earns back None, Half or All of what the answer missed', () => {
  it('the brief’s example: a 2-point question, Not Right, fixed right, Half gives 1 back', () => {
    const s = sug([sent(SEVEN(), [fx('n1', 12.5)])], POINTS, 'half');
    expect(q(s, 'n1')).toEqual({ earned: 1, result: 'partly' });
    expect(s.counted.fixed).toEqual({ n1: 'back' });
    expect(s.total.earned).toBe(8);
    expect(s.score).toBe(8);
  });

  it('All gives all of it back: 2 of 2, Right', () => {
    const s = sug([sent(SEVEN(), [fx('n1', 12.45)])], POINTS, 'all');
    expect(q(s, 'n1')).toEqual({ earned: 2, result: 'right' });
    expect(s.score).toBe(9);
  });

  it('None gives nothing back: the fix is kept as right, the points stay', () => {
    const s = sug([sent(SEVEN(), [fx('n1', 12.5)])], POINTS, 'none');
    expect(q(s, 'n1')).toEqual({ earned: 0, result: 'wrong' });
    expect(s.counted.fixed).toEqual({ n1: 'back' });
    expect(s.score).toBe(7);
  });

  it('a 1-point choice fixed right under Half is half a point, Partly Right', () => {
    const s = sug([sent(SEVEN(), [fx('c3', ['c3-a'])])], POINTS, 'half');
    expect(q(s, 'c3')).toEqual({ earned: 0.5, result: 'partly' });
    expect(s.score).toBe(7.5);
  });

  it('both fixed right under Half: 7 + 0.5 + 1 = 8.5', () => {
    const s = sug([sent(SEVEN(), [fx('c3', ['c3-a']), fx('n1', 12.5)])], POINTS, 'half');
    expect(s.score).toBe(8.5);
    expect(s.counted.fixed).toEqual({ c3: 'back', n1: 'back' });
  });

  it('a fix that is not right changes nothing: Fix Not Right', () => {
    const s = sug([sent(SEVEN(), [fx('n1', 13), fx('c3', ['c3-c'])])], POINTS, 'half');
    expect(q(s, 'n1')).toEqual({ earned: 0, result: 'wrong' });
    expect(q(s, 'c3')).toEqual({ earned: 0, result: 'wrong' });
    expect(s.counted.fixed).toEqual({ n1: 'not_right', c3: 'not_right' });
    expect(s.score).toBe(7);
  });

  it('a fix matching an accepted answer is right', () => {
    const qs = quiz().map(x => (x.id === 'n1' ? { ...x, key: { ...x.key, accepted: [25] } } : x));
    const s = quizSuggestions(qs, null, [sent(SEVEN(), [fx('n1', 25)])], { ...POINTS, back: 'half' });
    expect(s.counted.questions.n1).toEqual({ earned: 1, result: 'partly' });
  });

  it('Points for This Answer gave 0.5 of 2 after the fix was sent, and the fix was right, under Half: 0.5 + 1.5 x 0.5 = 1.25', () => {
    const s = sug([sent(SEVEN(), [fx('n1', 12.5)], [rv('n1', 'answer', 0.5)])], POINTS, 'half');
    expect(q(s, 'n1')).toEqual({ earned: 1.25, result: 'partly' });
  });
});

describe('what a fix never moves', () => {
  it('with Corrections off a fix counts for nothing, and the try marks as it did', () => {
    const tries = [sent(SEVEN(), [fx('n1', 12.5), fx('c3', ['c3-a'])])];
    const off = sug(tries, POINTS);
    expect(off.score).toBe(7);
    expect(off.counted.fixed).toEqual({});
    expect(off.marked).toEqual(sug([sent(SEVEN())], POINTS).marked);
  });

  it('with no fix every suggestion is what it was, whatever Points Back says', () => {
    for (const set of [POINTS, COMP]) {
      const before = sug([sent(SEVEN())], set);
      for (const back of ['none', 'half', 'all']) {
        const now = sug([sent(SEVEN())], set, back);
        expect(now.marked).toEqual(before.marked);
        expect(now.score).toEqual(before.score);
        expect(now.competencies).toEqual(before.competencies);
      }
    }
  });

  it('a Text answer: its points are the teacher’s', () => {
    const answers = SEVEN().map(x => (x.question_id === 't1' ? a('t1', 'Nope.', 0) : x));
    const s = sug([sent(answers, [fx('t1', 'Light is energy.')])], POINTS, 'all');
    expect(q(s, 't1')).toEqual({ earned: 0, result: 'wrong' });
    expect(s.counted.fixed).toEqual({});
  });

  it('Change Points for this student and Count As Right stand as the teacher set them', () => {
    const changed = sug([sent(SEVEN(), [fx('n1', 12.5)], [rv('n1', 'changed', 0.5)])], POINTS, 'all');
    expect(q(changed, 'n1')).toEqual({ earned: 0.5, result: 'partly' });
    expect(changed.counted.fixed).toEqual({});
    const right = sug([sent(SEVEN(), [fx('n1', 13)], [rv('n1', 'right')])], POINTS, 'all');
    expect(q(right, 'n1')).toEqual({ earned: 2, result: 'right' });
    expect(right.counted.fixed).toEqual({});
  });

  it('a Short Answer given points by hand is the teacher’s, as a Text answer is (the server offers no fix for it)', () => {
    const sq = {
      id: 's1',
      kind: 'short',
      tag_id: T2,
      points: 2,
      key: { answer: ['cm'], rules: { ignore_caps: true } },
    };
    const by = (given, fix) =>
      quizSuggestions([sq], null, [sent([a('s1', 'cn', given)], fix ? [fx('s1', 'cm')] : [])], {
        ...POINTS,
        back: 'all',
      });
    expect(by(0, true).counted.questions.s1).toEqual({ earned: 0, result: 'wrong' });
    expect(by(0, true).counted.fixed).toEqual({});
    // Marked by the key (Other Answers Wrong), it is fixed like any other.
    const keyed = { ...sq, key: { ...sq.key, rules: { ignore_caps: true, others: 'wrong' } } };
    const s = quizSuggestions([keyed], null, [sent([a('s1', 'cn')], [fx('s1', 'cm')])], { ...POINTS, back: 'all' });
    expect(s.counted.questions.s1).toEqual({ earned: 2, result: 'right' });
  });

  it('a question that does not count, Full Points for Everyone, and an answer already right', () => {
    const out = sug([sent(SEVEN(), [fx('n1', 12.5)], [rv('n1', 'out')])], POINTS, 'all');
    expect(q(out, 'n1')).toEqual({ earned: 0, result: 'out' });
    const qs = quiz().map(x => (x.id === 'n1' ? { ...x, for_everyone: 'full_points' } : x));
    const full = quizSuggestions(qs, null, [sent(SEVEN(), [fx('n1', 13)])], { ...POINTS, back: 'all' });
    expect(full.counted.questions.n1).toEqual({ earned: 2, result: 'right' });
    const ok = sug([sent(SEVEN(), [fx('c1', ['c1-b'])])], POINTS, 'all');
    expect(q(ok, 'c1')).toEqual({ earned: 1, result: 'right' });
    expect(ok.counted.fixed).toEqual({});
  });
});

describe('a fix moves the total and the levels the suggestion reads', () => {
  it('Points: 7 of 10 to 10 of 10 under All (1 + 2 back) moves the suggested level', () => {
    const before = sug([sent(SEVEN())], POINTS, 'all');
    const after = sug([sent(SEVEN(), [fx('c3', ['c3-a']), fx('n1', 12.5)])], POINTS, 'all');
    expect([before.score, after.score]).toEqual([7, 10]);
    expect(after.total.level).toBeGreaterThan(before.total.level);
  });

  it('Competencies: T1 two of three right becomes three of three under All', () => {
    const before = sug([sent(SEVEN())], COMP, 'all');
    const after = sug([sent(SEVEN(), [fx('c3', ['c3-a'])])], COMP, 'all');
    const t1 = s => s.competencies.find(c => c.tagId === T1);
    expect([t1(before).earned, t1(after).earned]).toEqual([2, 3]);
    expect(t1(after).level).toBeGreaterThanOrEqual(t1(before).level);
  });

  it('Best compares each try with its own fixes', () => {
    const first = sent(SEVEN(), [fx('n1', 12.5), fx('c3', ['c3-a'])], [], 1);
    const second = sent(
      SEVEN().map(x => (x.question_id === 'c3' ? a('c3', ['c3-a']) : x)),
      [],
      [],
      2,
    );
    const s = sug([first, second], { ...POINTS, tries: 2 }, 'all');
    expect(s.counted.attempt_id).toBe(first.attempt_id);
    expect(s.score).toBe(10);
  });
});
