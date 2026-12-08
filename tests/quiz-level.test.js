/**
 * Text Assessed by Level (slice T8; docs/decisions/2026-12-08-quiz-text-by-level.md): the grade rules in
 * shared/calc.js, with the worked examples the pull request gives Colin. A level-assessed question is worth no
 * points; a competency's suggestion is the average of its given levels and, from three points questions, the level
 * their percent reaches, a half up; one level-assessed question is enough; a blank one gives no evidence; it waits
 * until assessed; By Level is offered on Competencies scoring outside a Letter class only.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const T1 = 'tag-1';
const T2 = 'tag-2';
const T3 = 'tag-3';
const SETTINGS = { tries: 1, counts: 'best', scoring: 'competencies', tagIds: [T1, T2, T3] };
const DESCRIPTORS = ['Is beginning to.', 'Partly.', 'Consistently.', 'With depth.'];

const choice = (id, tag) => ({
  id,
  kind: 'choice',
  tag_id: tag,
  points: 1,
  multiple: false,
  choices: [
    { id: id + '-a', text: 'A' },
    { id: id + '-b', text: 'B' },
  ],
  key: { answer: [id + '-a'], tolerance: null, why: null },
});
const level = (id, tag, points) => ({
  id,
  kind: 'text',
  tag_id: tag,
  points: points == null ? 0 : points,
  body: { long: true, levels: DESCRIPTORS.slice() },
  key: { answer: null },
});
const right = q => ({ question_id: q.id, answer: [q.id + '-a'] });
const wrong = q => ({ question_id: q.id, answer: [q.id + '-b'] });
const said = (q, given_level, extra) =>
  Object.assign({ question_id: q.id, answer: 'Short sentences build tension.', given_level }, extra || {});
let n = 0;
const sent = (answers, reviews) => ({
  attempt_id: 'att-' + ++n,
  try: 1,
  sent_at: '2026-12-08T10:00:00Z',
  answers,
  reviews: reviews || [],
});
const comp = (out, tag) => out.competencies.find(c => c.tagId === tag);
const run = (qs, t, settings) => quizSuggestions(qs, null, [t], Object.assign({}, SETTINGS, settings || {}));

describe('quizByLevel: a Text question with four descriptors', () => {
  it('reads the shape', () => {
    expect(quizByLevel(level('l', T1))).toBe(true);
    expect(quizByLevel({ kind: 'text', points: 3 })).toBe(false);
    expect(quizByLevel({ kind: 'text', body: { long: false } })).toBe(false);
    expect(quizByLevel({ kind: 'short', body: { levels: DESCRIPTORS } })).toBe(false);
    expect(quizByLevel({ kind: 'text', body: { levels: DESCRIPTORS.slice(0, 3) } })).toBe(false);
  });
});

describe('Rule 1: no points', () => {
  it('six 1-point questions and one by level is a 6-point quiz; 5 right is 5 / 6 either way', () => {
    const qs = [0, 1, 2, 3, 4, 5].map(i => choice('c' + i, T1)).concat([level('l', T2, 3)]);
    const answers = qs
      .slice(0, 5)
      .map(right)
      .concat([wrong(qs[5]), said(qs[6], 2)]);
    const out = run(qs, sent(answers), { scoring: 'points', maxPoints: 6 });
    expect(out.counted.possible).toBe(6);
    expect(out.counted.earned).toBe(5);
    expect(out.score).toBe(5);
    expect(out.outOf).toBe(null);
    const without = run(qs.slice(0, 6), sent(answers.slice(0, 6)), { scoring: 'points', maxPoints: 6 });
    expect([without.score, without.outOf, without.total.level]).toEqual([out.score, out.outOf, out.total.level]);
  });

  it('points given by hand or a points override never reach a level-assessed answer', () => {
    const l = level('l', T1, 3);
    const t = sent([said(l, 3, { given_points: 3 })], [{ question_id: 'l', reason: 'changed', points: 3 }]);
    expect(run([l], t).counted.questions.l).toEqual({ earned: 0, result: 'level', level: 3 });
    const full = Object.assign({}, l, { for_everyone: 'full_points' });
    expect(run([full], sent([said(l, 2)])).counted.questions.l).toEqual({ earned: 0, result: 'level', level: 2 });
  });

  it('marked, what Confirm stores, names the level with earned 0 and result level', () => {
    const l = level('l', T1);
    const c = choice('c', T1);
    const out = run([c, l], sent([right(c), said(l, 4)]));
    expect(out.marked).toEqual({
      earned: 1,
      possible: 1,
      questions: { c: { earned: 1, result: 'right' }, l: { earned: 0, result: 'level', level: 4 } },
    });
  });
});

describe('Rule 2: the average of the pieces, a half up (the worked examples)', () => {
  it('4 questions on a competency, 3 right (75%, Proficient), and the written answer Developing: 2.5, Proficient', () => {
    const qs = ['a', 'b', 'c', 'd'].map(id => choice(id, T1)).concat([level('l', T1)]);
    const t = sent([right(qs[0]), right(qs[1]), right(qs[2]), wrong(qs[3]), said(qs[4], 2)]);
    const c = comp(run(qs, t), T1);
    expect(c.state).toBe('level');
    expect(c.levels).toEqual([2]);
    expect(pointsToProf(3, 4)).toBe(3);
    expect(c.level).toBe(3);
  });

  it('only a written answer on a competency, Extending: Extending (one is enough)', () => {
    const l = level('l', T2);
    const c = comp(run([l], sent([said(l, 4)])), T2);
    expect([c.state, c.level, c.levels]).toEqual(['level', 4, [4]]);
  });

  it('2 points questions (too few to count) and a written answer Proficient: Proficient, the two left out', () => {
    const qs = [choice('a', T3), choice('b', T3), level('l', T3)];
    const c = comp(run(qs, sent([wrong(qs[0]), wrong(qs[1]), said(qs[2], 3)])), T3);
    expect([c.state, c.level]).toEqual(['level', 3]);
  });

  it('two written answers, Developing and Proficient, and 3 of 3 right (Extending): 3, Proficient', () => {
    const qs = [choice('a', T1), choice('b', T1), choice('c', T1), level('l1', T1), level('l2', T1)];
    const t = sent([right(qs[0]), right(qs[1]), right(qs[2]), said(qs[3], 2), said(qs[4], 3)]);
    expect(comp(run(qs, t), T1).level).toBe(3);
  });

  it('quizLevelAverage rounds a half up, on paper', () => {
    expect(quizLevelAverage([3, 2])).toBe(3);
    expect(quizLevelAverage([1, 2])).toBe(2);
    expect(quizLevelAverage([2, 2, 3])).toBe(2);
    expect(quizLevelAverage([2, 3, 3])).toBe(3);
    expect(quizLevelAverage([4])).toBe(4);
    expect(quizLevelAverage([])).toBe(0);
  });

  it('a competency with no level-assessed question is suggested exactly as before', () => {
    const qs = ['a', 'b', 'c', 'd'].map(id => choice(id, T1)).concat([level('l', T2)]);
    const t = sent([right(qs[0]), right(qs[1]), right(qs[2]), wrong(qs[3]), said(qs[4], 1)]);
    const c = comp(run(qs, t), T1);
    expect([c.state, c.level, c.questions, c.earned, c.possible]).toEqual(['level', 3, 4, 3, 4]);
    expect(c.levels).toBeUndefined();
  });
});

describe('Rule 3: waiting, blank and Doesn’t Count', () => {
  it('an answer not yet given a level waits, holds its competency and counts as waiting', () => {
    const qs = ['a', 'b', 'c'].map(id => choice(id, T1)).concat([level('l', T1)]);
    const out = run(qs, sent([right(qs[0]), right(qs[1]), right(qs[2]), said(qs[3], null)]));
    expect(out.counted.questions.l).toEqual({ earned: 0, result: 'waiting' });
    expect(out.waiting).toBe(1);
    expect(comp(out, T1).state).toBe('waiting');
  });

  it('a blank one gives no evidence: the points questions alone, or Too Few Questions', () => {
    const qs = ['a', 'b', 'c'].map(id => choice(id, T1)).concat([level('l', T1)]);
    const out = run(qs, sent([right(qs[0]), right(qs[1]), right(qs[2])]));
    expect(out.counted.questions.l).toEqual({ earned: 0, result: 'wrong' });
    expect([comp(out, T1).state, comp(out, T1).level]).toEqual(['level', 4]);
    const alone = comp(run([level('m', T2)], sent([])), T2);
    expect([alone.state, alone.level]).toEqual(['too_few', 0]);
  });

  it('Doesn’t Count for the student, or Dropped for everyone: out, no evidence', () => {
    const l = level('l', T2);
    const out = run([l], sent([said(l, 4)], [{ question_id: 'l', reason: 'out' }]));
    expect(out.counted.questions.l.result).toBe('out');
    expect(comp(out, T2).state).toBe('too_few');
    const dropped = Object.assign({}, l, { for_everyone: 'dropped' });
    expect(comp(run([dropped], sent([said(l, 4)])), T2).state).toBe('too_few');
  });

  it('not sent: not_sent', () => {
    const out = quizSuggestions([level('l', T1)], null, [], SETTINGS);
    expect(comp(out, T1).state).toBe('not_sent');
  });
});

describe('Rule 4: where By Level is offered; Points scoring reads the total', () => {
  it('Competencies scoring, outside a Letter class', () => {
    expect(quizLevelOffered('competencies', 'proficiency')).toBe(true);
    expect(quizLevelOffered('competencies', 'both')).toBe(true);
    expect(quizLevelOffered('competencies', 'letter')).toBe(false);
    expect(quizLevelOffered('points', 'proficiency')).toBe(false);
    expect(quizLevelOffered('complete', 'proficiency')).toBe(false);
  });

  it('on Points scoring a level feeds nothing: every competency reads the total', () => {
    const qs = [choice('a', T1), choice('b', T1), level('l', T1)];
    const out = run(qs, sent([right(qs[0]), wrong(qs[1]), said(qs[2], 4)]), { scoring: 'points', maxPoints: 2 });
    expect([out.score, out.total.level]).toEqual([1, pointsToProf(1, 2)]);
    expect(out.competencies.every(c => c.state === 'total' && c.level === out.total.level)).toBe(true);
  });

  it('on Points scoring a level-assessed answer not yet given a level holds no score: nothing waits', () => {
    const qs = [choice('a', T1), choice('b', T1), level('l', T1)];
    const t = sent([right(qs[0]), right(qs[1]), said(qs[2], null)]);
    const out = run(qs, t, { scoring: 'points', maxPoints: 2 });
    expect([out.waiting, out.total.state, out.score]).toEqual([0, 'level', 2]);
    expect(out.counted.questions.l.result).toBe('waiting');
    // On Competencies scoring the same answer waits.
    expect(run(qs, t).waiting).toBe(1);
  });
});

describe('what a competency’s suggestion is made of (quizCompetencyEvidence)', () => {
  it('points alone with no level-assessed question; levels alone with no points piece; both when mixed', () => {
    const qs = ['a', 'b', 'c', 'd'].map(id => choice(id, T1)).concat([level('l', T1), level('m', T2)]);
    const t = sent([right(qs[0]), right(qs[1]), right(qs[2]), wrong(qs[3]), said(qs[4], 2), said(qs[5], 4)]);
    const out = run(qs.concat([choice('e', T3)]), sent([...t.answers]));
    expect(quizCompetencyEvidence(comp(out, T1))).toEqual({ points: { earned: 3, possible: 4 }, levels: [2] });
    expect(quizCompetencyEvidence(comp(out, T2))).toEqual({ points: null, levels: [4] });
    expect(quizCompetencyEvidence(comp(out, T3))).toEqual({ points: { earned: 0, possible: 1 }, levels: [] });
    // Two points questions are too few to be a piece: the level alone.
    const few = [choice('a', T1), choice('b', T1), level('l', T1)];
    const c = comp(run(few, sent([right(few[0]), right(few[1]), said(few[2], 3)])), T1);
    expect(quizCompetencyEvidence(c)).toEqual({ points: null, levels: [3] });
  });
});
