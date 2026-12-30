// A quiz's settings and questions, between today's stored class and the new data layer's, both ways.
import { isSame } from './small.js';

const SETTINGS = [
  ['shuffle_questions', 'shufflesQuestions'],
  ['shuffle_choices', 'shufflesChoices'],
  ['tries', 'tries'],
  ['counts', 'counts'],
  ['shows', 'shows'],
  ['add_total', 'showsTotal'],
  ['after_due', 'afterDue'],
  ['accept_until', 'openUntil'],
  ['corrections', 'corrections'],
];
const QUESTION = [
  ['kind', 'kind'],
  ['prompt', 'prompt'],
  ['choices', 'choices'],
  ['multiple', 'isMultiple'],
  ['points', 'points'],
  ['tag_id', 'competency'],
  ['body', 'body'],
  ['passage_id', 'passage'],
];

const answerOf = ({ answer, tolerance, why, rules }) => ({
  answer: answer ?? null,
  tolerance: tolerance ?? null,
  why: why ?? null,
  ...(rules && { rules }),
});

/** @param {(name: string, none?: unknown) => any} ours @param {(kind: string, id: string, fields: object) => void} thing */
export function quizzesInto(ours, thing) {
  const keys = ours('quiz-keys');
  for (const [work, { quiz, questions, passages }] of Object.entries(ours('quizzes').quizzes ?? {})) {
    if (!quiz) continue;
    thing('assessment', work, {
      quiz: Object.fromEntries(SETTINGS.map(([name, own]) => [own, quiz[name] ?? null])),
    });
    for (const { id, title, text } of passages ?? []) thing('passage', id, { work, title, words: text });
    (questions ?? []).forEach((question, position) =>
      thing('question', question.id, {
        work,
        position,
        ...Object.fromEntries(QUESTION.map(([name, own]) => [own, question[name] ?? null])),
        answer: keys[question.id] && answerOf(keys[question.id]),
      }),
    );
  }
}

/** @param {object} at a class's own names @param {object} now @param {object | undefined} was */
export function patchQuizzes(at, now, was) {
  const of = (whole, kind) => (whole?.things ?? []).filter(({ thing, goneAt }) => thing === kind && !goneAt);
  const [mine, had] = [now, was].map(
    whole =>
      new Map(
        of(whole, 'assessment')
          .filter(({ fields }) => fields.quiz)
          .map(({ id, fields }) => [
            id,
            {
              quiz: fields.quiz,
              questions: of(whole, 'question')
                .filter(({ fields: { work } }) => work === id)
                .sort((one, other) => one.fields.position - other.fields.position),
              passages: of(whole, 'passage').filter(({ fields: { work } }) => work === id),
            },
          ]),
      ),
  );
  const kept = at.read('quizzes', { quizzes: {} });
  const keys = at.read('quiz-keys', {});
  let isChanged = false;
  for (const id of new Set([...mine.keys(), ...had.keys()])) {
    const own = mine.get(id);
    if (isSame(own, had.get(id))) continue;
    isChanged = true;
    if (!own) {
      delete kept.quizzes[id];
      continue;
    }
    for (const { id: question, fields } of own.questions) if (fields.answer) keys[question] = answerOf(fields.answer);
    const before = kept.quizzes[id];
    kept.quizzes[id] = {
      ...before,
      quiz: {
        ...before?.quiz,
        ...Object.fromEntries(SETTINGS.map(([name, field]) => [name, own.quiz[field] ?? null])),
      },
      questions: own.questions.map(({ id: question, fields }) => ({
        ...before?.questions?.find(each => each.id === question),
        id: question,
        ...Object.fromEntries(QUESTION.map(([name, field]) => [name, fields[field] ?? null])),
        multiple: fields.isMultiple === true,
      })),
      ...((own.passages.length || before?.passages) && {
        passages: own.passages.map(({ id: passage, fields: { title, words } }) => ({
          id: passage,
          title,
          text: words,
        })),
      }),
    };
  }
  if (!isChanged) return;
  at.write('quizzes', kept);
  at.write('quiz-keys', keys);
}
