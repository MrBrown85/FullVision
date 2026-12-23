/**
 * The quiz overrides' grade math (docs/decisions/2026-12-05-quiz-grading-math.md;
 * migrations 2026120501 and 2026120502; shared/calc.ts quizSuggestions):
 * one golden case per new rule, each worked out by hand on one ten-point quiz.
 *
 * The order for one answer, first that applies: Dropped for everyone or
 * Doesn't Count for this student (out); Change Points or Count As Right;
 * Give Everyone Full Points; on Text the points given by hand, then Points
 * for This Answer; on other kinds Points for This Answer, then the key and
 * its accepted answers. A competency still needs three questions that count.
 * Points scoring's score is the points earned, out of the student's own
 * total when a question is out for them (8 / 9 on a ten-point quiz; Colin,
 * Dec 5, docs/decisions/2026-12-05-quiz-grading-math.md), never scaled back
 * to ten. Points given by hand or by an override never go above what the
 * question is worth now. Complete/Incomplete is Complete with no blank answer. An Excused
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
    expect(out.outOf).toBe(null);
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
    // Points: dropping lowers the quiz's total for everyone (Schoology, Teams): the piece is now out of 9, so 9 of 9 is
    // the piece's own total, no own total of the student's.
    const dropped = { ...POINTS, maxPoints: 9 };
    expect(run(qs, [sent(ALL_RIGHT())], dropped)).toMatchObject({ score: 9, outOf: null });
    // Wrong on c2 too: 8 / 9 (88.9%, Extending), not 8.889 / 10.
    const wrong = run(qs, [sent(swap(ALL_RIGHT(), 'c2', ['c2-b']))], dropped);
    expect(wrong.total).toMatchObject({ earned: 8, possible: 9, level: 4 });
    expect(wrong).toMatchObject({ score: 8, outOf: null });
    // A student's Doesn't Count on top of the drop is the only thing that gives an own total: 7 of the 7 left.
    const own = run(qs, [sent(ALL_RIGHT(), [rv('n1', 'out')])], dropped);
    expect(own).toMatchObject({ score: 7, outOf: 7 });
    // Put back: the piece is 10 again and nothing is out.
    expect(run(quiz(), [sent(ALL_RIGHT())], { ...POINTS, maxPoints: 10 })).toMatchObject({ score: 10, outOf: null });
  });

  it('Doesn’t Count for one student: out of that student’s earned and possible only', () => {
    const answers = swap(ALL_RIGHT(), 'n1', 3);
    const out = run(quiz(), [sent(answers, [rv('n1', 'out')])], POINTS);
    expect(out.marked.questions.n1).toEqual({ earned: 0, result: 'out' });
    expect(out.total).toMatchObject({ earned: 8, possible: 8, state: 'level', level: 4 });
    // 8 / 8: that student's own total, unlike the rest of the class's 10.
    expect(out).toMatchObject({ score: 8, outOf: 8 });
    // Without it, the same answers are 8 of 10, the piece's total.
    expect(run(quiz(), [sent(answers)], POINTS)).toMatchObject({ score: 8, outOf: null });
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

  it('Short Answer (T1): right by its Spelling, To Assess waits, Other Answers Wrong, points by hand, accepted', () => {
    // c3 (T1, 1 point) as a Short Answer: chlorophyll, ignoring capitals and extra spaces, not accents.
    const rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' };
    const key = { answer: ['chlorophyll'], tolerance: null, why: null, rules };
    const short = (k = key) =>
      quiz().map(q => (q.id === 'c3' ? { id: 'c3', kind: 'short', tag_id: T1, points: 1, key: k } : q));
    const with3 = (answer, given) => swap(ALL_RIGHT(), 'c3', answer, given);
    // '  CHLOROPHYLL ' is spelled as the key reads it: 10 of 10, T1 level 4.
    const right = run(short(), [sent(with3('  CHLOROPHYLL '))], POINTS);
    expect(right.marked.questions.c3).toEqual({ earned: 1, result: 'right' });
    expect(right).toMatchObject({ score: 10, outOf: null });
    // 'chlorophyl' (To Assess): it waits, and so do the total and T1, until points are given.
    const waits = run(short(), [sent(with3('chlorophyl'))]);
    expect(waits.marked.questions.c3).toEqual({ earned: 0, result: 'waiting' });
    expect(waits.total).toMatchObject({ earned: 9, possible: 10, state: 'waiting' });
    expect(comp(waits, T1)).toMatchObject({ state: 'waiting' });
    // Given 0.5 by hand: 9.5 of 10 (95%, level 4).
    const half = run(short(), [sent(with3('chlorophyl', 0.5))], POINTS);
    expect(half.marked.questions.c3).toEqual({ earned: 0.5, result: 'partly' });
    expect(half).toMatchObject({ score: 9.5, outOf: null });
    // Other Answers Wrong: 9 of 10 at once, nothing waits.
    const wrong = run(short({ ...key, rules: { ...rules, others: 'wrong' } }), [sent(with3('chlorophyl'))]);
    expect(wrong.marked.questions.c3).toEqual({ earned: 0, result: 'wrong' });
    expect(wrong.total).toMatchObject({ earned: 9, possible: 10, state: 'level' });
    // Accents count: 'chlorophýll' is not the key. Counted As Right, its Spelling reads it: ' Chlorophýll ' is right.
    expect(run(short(), [sent(with3('chlorophýll'))]).marked.questions.c3.result).toBe('waiting');
    const accepted = short({ ...key, accepted: ['chlorophýll'] });
    expect(run(accepted, [sent(with3(' Chlorophýll '))]).marked.questions.c3).toEqual({ earned: 1, result: 'right' });
  });

  it('Fill in the Blanks (T2): a share of the points for each blank right by its Spelling, none for empty', () => {
    // m1 (T3, 2 points) as two blanks, each worth 1: [cell wall] (or wall) and [vacuole], ignoring capitals and extra
    // spaces, not accents.
    const B1 = '11111111-1111-4111-8111-111111111111';
    const B2 = '22222222-2222-4222-8222-222222222222';
    const rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
    const key = { answer: { [B1]: ['cell wall', 'wall'], [B2]: ['vacuole'] }, tolerance: null, why: null, rules };
    const body = { parts: ['A plant cell has a ', { id: B1 }, ' and a large ', { id: B2 }, '.'] };
    const blanks = (k = key, more) =>
      quiz().map(q => (q.id === 'm1' ? { id: 'm1', kind: 'blanks', tag_id: T3, points: 2, body, key: k, ...more } : q));
    const withM = answer => swap(ALL_RIGHT(), 'm1', answer);
    // Both right as the Spelling reads them, one by its other answer: 10 of 10.
    const right = run(blanks(), [sent(withM({ [B1]: '  WALL ', [B2]: 'Vacuole' }))], POINTS);
    expect(right.marked.questions.m1).toEqual({ earned: 2, result: 'right' });
    expect(right).toMatchObject({ score: 10, outOf: null });
    // One right, one the key does not take: 1 of 2 (Partly Right), 9 of 10, nothing waits.
    const half = run(blanks(), [sent(withM({ [B1]: 'cell wall', [B2]: 'nucleus' }))], POINTS);
    expect(half.marked.questions.m1).toEqual({ earned: 1, result: 'partly' });
    expect(half.total).toMatchObject({ earned: 9, possible: 10, state: 'level' });
    expect(half).toMatchObject({ score: 9, outOf: null });
    // A blank left empty earns nothing; accents count: 'vacuolé' is not the key.
    expect(run(blanks(), [sent(withM({ [B1]: 'cell wall' }))]).marked.questions.m1).toEqual({
      earned: 1,
      result: 'partly',
    });
    expect(run(blanks(), [sent(withM({ [B2]: 'vacuolé' }))]).marked.questions.m1).toEqual({
      earned: 0,
      result: 'wrong',
    });
    // Three blanks on 2 points: each earns a third of them, on paper.
    const three = { parts: [{ id: B1 }, ' and ', { id: B2 }, ' and ', { id: 'b3' }] };
    const k3 = { ...key, answer: { ...key.answer, b3: ['nucleus'] } };
    expect(run(blanks(k3, { body: three }), [sent(withM({ [B1]: 'wall' }))]).marked.questions.m1).toEqual({
      earned: 0.666666666667,
      result: 'partly',
    });
    // Counted As Right: that whole answer, as its Spelling reads it, earns all the points.
    const counted = blanks({ ...key, accepted: [{ [B1]: 'cell wall', [B2]: 'nucleus' }] });
    expect(run(counted, [sent(withM({ [B1]: 'Cell Wall', [B2]: 'nucleus ' }))]).marked.questions.m1).toEqual({
      earned: 2,
      result: 'right',
    });
    expect(run(counted, [sent(withM({ [B1]: 'cell wall' }))]).marked.questions.m1.earned).toBe(1);
    // Change Points for this student comes first, as on every kind.
    const changed = sent(withM({ [B1]: 'cell wall', [B2]: 'nucleus' }), [rv('m1', 'changed', 1.5)]);
    expect(run(blanks(), [changed]).marked.questions.m1).toEqual({ earned: 1.5, result: 'partly' });
  });

  it('Matching (T3): Each Pair shares the points among the items; All or Nothing gives them only with every item right', () => {
    // m1 (T3, 2 points) as four items to match, with one Extra Match (x5) that is no item's.
    const items = ['i1', 'i2', 'i3', 'i4'].map(id => ({ id, text: id }));
    const choices = ['x1', 'x2', 'x3', 'x4', 'x5'].map(id => ({ id, text: id }));
    const right = { i1: 'x1', i2: 'x2', i3: 'x3', i4: 'x4' };
    const key = score => ({ answer: right, tolerance: null, why: null, rules: { score } });
    const match = (k = key('each')) =>
      quiz().map(q =>
        q.id === 'm1'
          ? { id: 'm1', kind: 'match', tag_id: T3, points: 2, choices, body: { items, reuse: false }, key: k }
          : q,
      );
    const withM = answer => swap(ALL_RIGHT(), 'm1', answer);
    const mark = (k, answer, reviews) => run(match(k), [sent(withM(answer), reviews)], POINTS);
    // Every item right: all the points, 10 of 10.
    expect(mark(key('each'), right).marked.questions.m1).toEqual({ earned: 2, result: 'right' });
    expect(mark(key('each'), right)).toMatchObject({ score: 10, outOf: null });
    // Each Pair: three of four right, the Extra Match picked for the fourth: 1.5 of 2, 9.5 of 10.
    const three = { ...right, i4: 'x5' };
    expect(mark(key('each'), three).marked.questions.m1).toEqual({ earned: 1.5, result: 'partly' });
    expect(mark(key('each'), three)).toMatchObject({ score: 9.5, outOf: null });
    // An item left unmatched earns nothing; one item right of four is half a point.
    expect(mark(key('each'), { i2: 'x2' }).marked.questions.m1).toEqual({ earned: 0.5, result: 'partly' });
    // All or Nothing: three of four is nothing, all four is everything.
    expect(mark(key('all'), three).marked.questions.m1).toEqual({ earned: 0, result: 'wrong' });
    expect(mark(key('all'), right).marked.questions.m1).toEqual({ earned: 2, result: 'right' });
    // Three items on 2 points, Each Pair: each earns a third of them, on paper.
    const k3 = { ...key('each'), answer: { i1: 'x1', i2: 'x2', i3: 'x3' } };
    const m3 = quiz().map(q =>
      q.id === 'm1'
        ? {
            id: 'm1',
            kind: 'match',
            tag_id: T3,
            points: 2,
            choices,
            body: { items: items.slice(0, 3), reuse: false },
            key: k3,
          }
        : q,
    );
    expect(run(m3, [sent(withM({ i1: 'x1' }))]).marked.questions.m1).toEqual({
      earned: 0.666666666667,
      result: 'partly',
    });
    // Counted As Right, All or Nothing: that whole answer earns all the points; a part of it does not.
    const counted = { ...key('all'), accepted: [three] };
    expect(mark(counted, three).marked.questions.m1).toEqual({ earned: 2, result: 'right' });
    expect(mark(counted, { i1: 'x1', i2: 'x2', i3: 'x3' }).marked.questions.m1.earned).toBe(0);
    // Change Points for this student comes first, as on every kind.
    expect(mark(key('all'), three, [rv('m1', 'changed', 1)]).marked.questions.m1).toEqual({
      earned: 1,
      result: 'partly',
    });
  });

  it('Ordering (T4): Partial Credit shares the points among the right order’s neighbouring pairs; All or Nothing only in order', () => {
    // m1 (T3, 2 points) as five items, saved in the right order a b c d e: four neighbouring pairs, 0.5 points each.
    const choices = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, text: id.toUpperCase() }));
    const right = ['a', 'b', 'c', 'd', 'e'];
    const key = score => ({ answer: right, tolerance: null, why: null, rules: { score } });
    const order = (k = key('steps'), items = choices) =>
      quiz().map(q => (q.id === 'm1' ? { id: 'm1', kind: 'order', tag_id: T3, points: 2, choices: items, key: k } : q));
    const mark = (k, answer, reviews) =>
      run(order(k), [sent(swap(ALL_RIGHT(), 'm1', answer), reviews)], POINTS).marked.questions.m1;
    // The right order: all the points, 10 of 10.
    expect(mark(key('steps'), right)).toEqual({ earned: 2, result: 'right' });
    expect(run(order(), [sent(swap(ALL_RIGHT(), 'm1', right))], POINTS)).toMatchObject({ score: 10, outOf: null });
    // Two neighbours swapped (a c b d e): only d→e is kept, 0.5 of 2.
    expect(mark(key('steps'), ['a', 'c', 'b', 'd', 'e'])).toEqual({ earned: 0.5, result: 'partly' });
    // The last moved to the front (e a b c d): a→b, b→c, c→d kept, 1.5 of 2; a pair is a pair wherever it stands.
    expect(mark(key('steps'), ['e', 'a', 'b', 'c', 'd'])).toEqual({ earned: 1.5, result: 'partly' });
    // Reversed: no pair is in its order, nothing.
    expect(mark(key('steps'), ['e', 'd', 'c', 'b', 'a'])).toEqual({ earned: 0, result: 'wrong' });
    // All or Nothing: only the right order earns anything.
    expect(mark(key('all'), ['e', 'a', 'b', 'c', 'd'])).toEqual({ earned: 0, result: 'wrong' });
    expect(mark(key('all'), right)).toEqual({ earned: 2, result: 'right' });
    // No answer (left as the try showed it) earns nothing.
    expect(run(order(), [sent(drop(ALL_RIGHT(), 'm1'))], POINTS).marked.questions.m1).toEqual({
      earned: 0,
      result: 'wrong',
    });
    // Four items on 2 points: three pairs, each two thirds of a point, on paper.
    const four = order({ ...key('steps'), answer: ['a', 'b', 'c', 'd'] }, choices.slice(0, 4));
    expect(run(four, [sent(swap(ALL_RIGHT(), 'm1', ['a', 'b', 'd', 'c']))]).marked.questions.m1).toEqual({
      earned: 0.666666666667,
      result: 'partly',
    });
    // Counted As Right, All or Nothing: that order earns all the points; another does not.
    const counted = { ...key('all'), accepted: [['a', 'c', 'b', 'd', 'e']] };
    expect(mark(counted, ['a', 'c', 'b', 'd', 'e'])).toEqual({ earned: 2, result: 'right' });
    expect(mark(counted, ['e', 'a', 'b', 'c', 'd']).earned).toBe(0);
    // Change Points for this student comes first, as on every kind.
    expect(mark(key('all'), ['e', 'a', 'b', 'c', 'd'], [rv('m1', 'changed', 1)])).toEqual({
      earned: 1,
      result: 'partly',
    });
  });

  it('Number With a Unit (T5): the number within the tolerance, fractions with Fractions, the unit with Unit Required', () => {
    // n1 (T2, 2 points) as 2.25 cups with Fractions Accepted, Unit Required, Missing Unit To Assess.
    const rules = { unit_required: true, missing_unit: 'assess' };
    const key = { answer: 2.25, tolerance: null, why: null, rules };
    const unit = (k = key, body = { unit: 'cups', fractions: true }) =>
      quiz().map(q => (q.id === 'n1' ? { id: 'n1', kind: 'number', tag_id: T2, points: 2, body, key: k } : q));
    const mark = (answer, k, body, given) =>
      run(unit(k, body), [sent(swap(ALL_RIGHT(), 'n1', answer, given))], POINTS).marked.questions.n1;
    const RIGHT = { earned: 2, result: 'right' };
    const WRONG = { earned: 0, result: 'wrong' };
    // The number as a decimal, a decimal comma, a fraction or a mixed number, with the unit (capitals, spaces and a
    // closing full stop ignored): all the points, 10 of 10.
    for (const said of ['2.25 cups', '2,25 cups', '9/4 cups', '2 1/4 cups', '  18/8Cups. '])
      expect(mark(said)).toEqual(RIGHT);
    expect(run(unit(), [sent(swap(ALL_RIGHT(), 'n1', '9/4 cups'))], POINTS)).toMatchObject({ score: 10, outOf: null });
    // A wrong number is wrong whatever its unit.
    expect(mark('2.5 cups')).toEqual(WRONG);
    // The right number with no unit, or another unit, waits To Assess, and so does the total, until points are given.
    expect(mark('2 1/4')).toEqual({ earned: 0, result: 'waiting' });
    expect(mark('2.25 mL')).toEqual({ earned: 0, result: 'waiting' });
    expect(run(unit(), [sent(swap(ALL_RIGHT(), 'n1', '2 1/4'))], POINTS).total).toMatchObject({ state: 'waiting' });
    // Given 1 by hand: 9 of 10.
    expect(mark('2 1/4', key, undefined, 1)).toEqual({ earned: 1, result: 'partly' });
    expect(run(unit(), [sent(swap(ALL_RIGHT(), 'n1', '2 1/4', 1))], POINTS)).toMatchObject({ score: 9, outOf: null });
    // Missing Unit Wrong: no unit or another is wrong at once.
    const strict = { ...key, rules: { unit_required: true, missing_unit: 'wrong' } };
    expect(mark('2 1/4', strict)).toEqual(WRONG);
    expect(mark('2.25 mL', strict)).toEqual(WRONG);
    // Unit Required off: the unit is not marked.
    const loose = { ...key, rules: { unit_required: false, missing_unit: 'assess' } };
    expect(mark('2 1/4', loose)).toEqual(RIGHT);
    expect(mark('2.25 mL', loose)).toEqual(RIGHT);
    // Without Fractions a fraction is not a number the question takes: wrong.
    expect(mark('9/4 cups', key, { unit: 'cups' })).toEqual(WRONG);
    // Fractions with no unit: words after the number are not one.
    expect(mark('9/4', { ...key, rules: undefined }, { fractions: true })).toEqual(RIGHT);
    expect(mark('9/4 cups', { ...key, rules: undefined }, { fractions: true })).toEqual(WRONG);
    // Within: the tolerance holds on a typed number as on a plain one (2.2 to 2.3).
    expect(mark('2.3 cups', { ...key, tolerance: 0.05 })).toEqual(RIGHT);
    expect(mark('2.31 cups', { ...key, tolerance: 0.05 })).toEqual(WRONG);
    // Counted As Right: that number with that unit (one with none counts only for none).
    expect(mark('2 1/4', { ...key, accepted: ['2.25'] })).toEqual(RIGHT);
    expect(mark('2.25 mL', { ...key, accepted: ['2.25'] })).toEqual({ earned: 0, result: 'waiting' });
    expect(mark('9/4 cup', { ...key, accepted: ['2.25 Cup'] })).toEqual(RIGHT);
    // Change Points for this student comes first, as on every kind.
    expect(
      run(unit(), [sent(swap(ALL_RIGHT(), 'n1', '2 1/4'), [rv('n1', 'changed', 1.5)])]).marked.questions.n1,
    ).toEqual({ earned: 1.5, result: 'partly' });
    // A plain Number (no body) is marked as it always was: a number within 0.1 of 12.5; text is not one.
    expect(run(quiz(), [sent(swap(ALL_RIGHT(), 'n1', 12.59))]).marked.questions.n1).toEqual(RIGHT);
    expect(run(quiz(), [sent(swap(ALL_RIGHT(), 'n1', '12.5'))]).marked.questions.n1).toEqual(WRONG);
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
    // 7 / 8 (87.5%) is written as it is: 7 out of the student's own 8.
    expect(out).toMatchObject({ score: 7, outOf: 8 });
  });

  it("a student's own total reads the same level as the percent; nothing out is the piece's total", () => {
    // Doesn't Count on c1 and c2, wrong on c3: 7 / 8. Scaled to the piece it would be the same 87.5%, so a
    // proficiency class sees no difference.
    const answers = swap(ALL_RIGHT(), 'c3', ['c3-b']);
    const out = run(quiz(), [sent(answers, [rv('c1', 'out'), rv('c2', 'out')])], POINTS);
    expect(out).toMatchObject({ score: 7, outOf: 8 });
    expect(out.total.level).toBe(pointsToProf(7, 8));
    expect(out.total.level).toBe(pointsToProf(8.75, 10));
    // Wrong on c3 with nothing out: 9 / 10, the piece's total (outOf null).
    expect(run(quiz(), [sent(answers)], POINTS)).toMatchObject({ score: 9, outOf: null });
    // A piece whose total differs from the quiz's (the form keeps them equal): the student's own is what was
    // taken off the piece's, 20 - 2 = 18.
    const wide = run(quiz(), [sent(answers, [rv('c1', 'out'), rv('c2', 'out')])], { ...POINTS, maxPoints: 20 });
    expect(wide).toMatchObject({ score: 7, outOf: 18 });
  });

  it('points are capped at what the question is worth now, when its points were lowered after marking', () => {
    // t1 and m1 lowered to 1 point each after the teacher marked them: the quiz is now 8 points.
    const qs = quiz().map(q => (q.id === 't1' || q.id === 'm1' ? { ...q, points: 1 } : q));
    // A Text answer given 2 by hand earns 1.
    const text = run(qs, [sent(swap(ALL_RIGHT(), 't1', 'Light.', 2))]);
    expect(text.marked.questions.t1).toEqual({ earned: 1, result: 'right' });
    // Points for This Answer of 2, on a Text answer with none given and on m1: 1 each.
    const waiting = swap(ALL_RIGHT(), 't1', 'Light.', null);
    const group = run(qs, [sent(waiting, [rv('t1', 'answer', 2), rv('m1', 'answer', 2)])]);
    expect(group.marked.questions.t1).toEqual({ earned: 1, result: 'right' });
    expect(group.marked.questions.m1).toEqual({ earned: 1, result: 'right' });
    // Change Points of 2 on m1: 1.
    const changed = run(qs, [sent(ALL_RIGHT(), [rv('m1', 'changed', 2)])], POINTS);
    expect(changed.marked.questions.m1).toEqual({ earned: 1, result: 'right' });
    // Never more than the whole: 8 of 8, written as 8 with the piece's total (nothing is out).
    expect(changed.total).toMatchObject({ earned: 8, possible: 8 });
    expect(changed).toMatchObject({ score: 8, outOf: null });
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
