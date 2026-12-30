/**
 * Made-up quizzes, a student's tries at one and what a teacher did to them, for the tests that hold layer/grades/ to
 * shared/calc.ts. The same seed gives the same ones.
 */
import { droppedPoints } from '../../layer/grades/quiz.ts';

const flip = d => d.chance(50);
const WORDS = ['Élan vital', 'elan vital', ' Élan  vital ', 'élan vital', 'mitosis', 'Mitosis', ''];
const TYPED = [
  '2.25',
  '2,25 cups',
  '9/4',
  '2 1/4 Cups.',
  '2 1/4',
  '-9/4',
  '2.3 cups',
  '2.25 mL',
  '.5',
  'two',
  '9/0',
  '3 4',
];
/* What a student may correct: database/functions/student-quizzed.sql, quiz_fixable. */
const FIXED = ['choice', 'true_false', 'number', 'short'];
const IDS = ['a', 'b', 'c', 'd'];
const spelling = d => ({ ignore_spaces: flip(d), ignore_caps: flip(d), ignore_accents: flip(d) });
const shuffled = (d, ids) => ids.map(id => [d.below(99), id]).sort(([a], [b]) => a - b).map(([, id]) => id); // prettier-ignore
const some = (d, make, n) => (flip(d) ? Array.from({ length: 1 + d.below(n) }, make) : undefined);
const each = (d, make) => Object.fromEntries(IDS.filter(() => d.chance(85)).map(id => [id, make(id)]));

/* Each kind: what it shows, its key's rules, and an answer, one the key might hold too. */
const KINDS = {
  choice: d => ({ say: () => shuffled(d, d.of([['a'], ['b'], ['a', 'b'], ['a', 'c']])) }),
  true_false: d => ({ say: () => flip(d) }),
  text: d => ({ body: flip(d) ? { levels: ['1', '2', '3', '4'] } : null, say: () => d.of(WORDS) || ' ' }),
  short: d => ({
    rules: { ...spelling(d), others: d.of(['wrong', 'assess']) },
    say: () => d.of(WORDS) || ' ',
    list: true,
  }),
  number: d => {
    if (d.chance(40)) return { say: () => d.of([2, 2.35, 2.25, 2.3, 2.5]), key: 2.25 };
    const body = { ...(d.chance(70) && { unit: 'cups' }), fractions: d.chance(70) };
    const rules = { unit_required: flip(d), missing_unit: d.of(['assess', 'wrong']) };
    return { body, rules, say: () => d.of(TYPED), key: 2.25 };
  },
  blanks: d => ({
    body: { parts: ['The ', ...IDS.slice(0, 3).map(id => ({ id })), ' end'] },
    rules: spelling(d),
    say: () => each(d, () => d.of(WORDS)),
    key: each(d, () => (flip(d) ? [d.of(WORDS), d.of(WORDS)] : d.of(WORDS))),
  }),
  match: d => ({
    body: { items: IDS.slice(0, 3).map(id => ({ id, text: id })) },
    rules: { score: d.of(['all', 'each']) },
    say: () => each(d, id => (flip(d) ? id : d.of(IDS))),
  }),
  order: d => ({ rules: { score: d.of(['all', 'each']) }, say: () => shuffled(d, IDS), key: IDS }),
};

function questionOf(d, i, { worth }) {
  const kind = d.of(Object.keys(KINDS));
  const { body = null, rules, say, key, list } = KINDS[kind](d);
  const answer = {
    answer: kind === 'text' ? null : (key ?? (list ? [say(), say()] : say())),
    accepted: some(d, say, 2),
    tolerance: kind === 'number' ? d.of([null, 0.1, 0.25]) : null,
    rules,
  };
  const forEveryone = d.of([null, null, null, null, null, 'dropped', 'full_points']);
  const about = { points: d.of(worth), competency: d.of(['c1', 'c1', 'c1', 'c2', null]) };
  return { id: `q${i}`, kind, body, answer, forEveryone, ...about, say };
}

const reviewOf = d => d.of([{ reason: 'right' }, { reason: 'out' }, { reason: 'changed', points: d.of([0, 0.5, 1, 9]) }, { reason: 'answer', points: d.of([0, 0.5, 1]) }]); // prettier-ignore

/* What a teacher did to one answer. */
const handled = (d, { kind, body }, about) => [
  ...(body?.levels && d.chance(70) ? [{ part: 'assessed', ...about, put: { level: 1 + d.below(4) } }] : []),
  ...(!body?.levels && ['text', 'short', 'number'].includes(kind) && d.chance(kind === 'text' ? 80 : 20)
    ? [{ part: 'assessed', ...about, put: { points: d.of([0, 0.5, 1, 2]) } }]
    : []),
  ...(d.chance(15) ? [{ part: 'review', ...about, put: reviewOf(d) }] : []),
];

const WORTH = [1, 1, 2, 3, 0.5, 2.5];

export const oddQuestions = (d, { worth = WORTH } = {}) =>
  Array.from({ length: 1 + d.below(9) }, (_, i) => questionOf(d, i, { worth }));

/** One student's tries, and what the teacher did to them. `odd`: an answer in place of one the page would send, or none. */
export function oddTries(d, questions, { odd = (_question, said) => said } = {}) {
  const tries = Array.from({ length: d.below(4) }, (_, i) => ({
    id: `t${i}`,
    place: i + 1,
    sentAt: i < 2 || flip(d) ? `2026-12-0${i + 1}T10:00:00Z` : null,
    answers: Object.fromEntries(
      questions.filter(() => d.chance(85)).map(question => [question.id, odd(question, question.say())]),
    ),
    fixes: Object.fromEntries(
      questions
        .filter(({ kind }) => FIXED.includes(kind) && d.chance(40))
        .map(({ id, say }) => [id, { answer: say() }]),
    ),
  }));
  const parts = tries.flatMap(({ id, answers }) =>
    questions.flatMap(q =>
      handled(d, q, { try: id, question: q.id }).filter(({ part }) => part === 'review' || q.id in answers),
    ),
  );
  return { tries, parts };
}

export function oddSettings(d, questions) {
  const settings = { tries: d.of([0, 1, 2]), counts: d.of(['best', 'latest']), corrections: d.of([null, 'nothing', 'half', 'all']) }; // prettier-ignore
  const outOf = Math.max(1, questions.reduce((all, { points }) => all + points, 0) + d.of([0, 0, 0, 1]) - droppedPoints(questions)); // prettier-ignore
  const piece = { scoring: d.of(['levels', 'levels', 'points', 'complete']), outOf, competencies: ['c1', 'c2'] };
  return { settings, piece, boundaries: [86, 73, 50, 0].map((min, i) => ({ min, proficiency: 4 - i })) };
}

export function oddQuiz(d) {
  const questions = oddQuestions(d);
  return { questions, ...oddTries(d, questions), ...oddSettings(d, questions) };
}

/** The same, as shared/calc.ts reads a quiz: its questions, a student's tries and the settings. */
export function asCalcReads({ questions, tries, parts, settings, piece, boundaries }) {
  const did = (part, id, question) =>
    parts.find(each => each.part === part && each.try === id && each.question === question)?.put;
  const sent = tries.map(({ id, place, sentAt, answers, fixes }) => ({
    attempt_id: id,
    try: place,
    sent_at: sentAt,
    answers: questions.flatMap(({ id: question_id }) => {
      const { points, level } = did('assessed', id, question_id) ?? {};
      if (!(question_id in answers)) return [];
      return [{ question_id, answer: answers[question_id], given_points: points, given_level: level }];
    }),
    reviews: questions.map(({ id: question_id }) => ({ question_id, ...did('review', id, question_id) })),
    fixes: Object.entries(fixes).map(([question_id, { answer }]) => ({ question_id, answer })),
  }));
  const asked = questions.map(({ id, kind, body, answer, forEveryone, points, competency }) => ({
    ...{ id, kind, body, points, key: answer, for_everyone: forEveryone, tag_id: competency },
  }));
  const back = settings.corrections === 'nothing' ? 'none' : settings.corrections;
  const { scoring, outOf: maxPoints, competencies: tagIds } = piece;
  const set = { ...settings, back, maxPoints, tagIds, scoring: scoring === 'levels' ? 'competencies' : scoring };
  return { asked, sent, set, scale: { boundaries } };
}
