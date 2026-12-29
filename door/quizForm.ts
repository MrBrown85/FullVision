// A quiz between how it is kept and how the maker takes it, both ways. What the maker doesn't show of a question stays with
// it: what the teacher did for everyone who answered, and the answers they have counted as right since.
import type { MadeQuiz } from '../data-api/quizMade.ts';
import { madeFrom } from '../data-api/quizMade.ts';
import { questionSaved } from '../data-api/quizMadeSave.ts';
import { quizWords } from '../data-api/quizSentence.ts';
import type { Json } from '../layer/change.ts';
import type { Fields } from '../layer/fields.ts';
import type { PassageId } from '../layer/ids.ts';
import { whole } from '../layer/reads.ts';
import type { ClassId, CompetencyId, QuestionId } from './ids.ts';
import { toQuestionId } from './ids.ts';
import type { layer } from './parts.ts';

type Questions = ReturnType<ReturnType<typeof layer>['work']['questions']>;
type Question = Questions['questions'][number];
type Settings = NonNullable<Fields<'assessment'>['quiz']>;
export interface KeptQuiz extends Questions {
  readonly quiz: Settings;
}

/** A question as `madeFrom` reads one. */
const rowOf = ({ passage, competency, isMultiple, answer, forEveryone: _all, ...question }: Question) => ({
  ...question,
  multiple: isMultiple,
  tag_id: competency,
  passage_id: passage,
  key: answer,
});

const settingsRow = ({ corrections, ...quiz }: Settings) => ({
  shuffle_questions: quiz.shufflesQuestions,
  shuffle_choices: quiz.shufflesChoices,
  tries: quiz.tries,
  counts: quiz.counts,
  shows: quiz.shows,
  add_total: quiz.showsTotal,
  after_due: quiz.afterDue,
  accept_until: quiz.openUntil,
  corrections: corrections === 'nothing' ? 'none' : corrections,
});

export const madeOf = ({ quiz, questions, passages }: KeptQuiz): MadeQuiz =>
  madeFrom(
    settingsRow(quiz),
    questions.map(rowOf),
    passages.map(({ id, title, words }) => ({ id, title, text: words })),
  );

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a passage goes by the id the maker gave it
const toPassageId = (id: string): PassageId => id as PassageId;
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it is made of lists, words, numbers and yes or no
const toJson = (put: unknown): Json => put as Json;

/** As the layer keeps it. `was`: the same question as it is now, if it is there. */
function questionFrom(saved: ReturnType<typeof questionSaved>, id: QuestionId, was: Question | undefined): Question {
  const { kind, prompt, points, multiple, tag_id: competency, passage_id: passage, key } = saved;
  const accepted = was?.kind === kind ? was.answer?.['accepted'] : null;
  return {
    id,
    kind,
    prompt,
    points,
    isMultiple: multiple,
    competency,
    passage: passage ? toPassageId(passage) : null,
    choices: 'choices' in saved ? toJson(saved.choices) : null,
    body: 'body' in saved ? whole(toJson(saved.body)) : null,
    answer: whole(toJson({ ...key, ...(accepted && { accepted }) })),
    forEveryone: was?.forEveryone ?? null,
  };
}

/** What to keep of a quiz the maker has. `was`: its questions as they are now. */
export function keptFrom(
  classId: ClassId,
  { settings, questions, passages }: MadeQuiz,
  competencies: readonly CompetencyId[],
  was: Questions['questions'],
): KeptQuiz {
  const { afterDue, openUntil } = settings;
  return {
    quiz: { ...settings, openUntil: afterDue === 'until' ? openUntil || null : null },
    passages: passages.map(({ id, title, text }) => ({
      id: toPassageId(id),
      title: quizWords(title),
      words: quizWords(text),
    })),
    questions: questions.map(question => {
      const id = question.id ?? toQuestionId(question.key);
      const now = was.find(each => each.id === id);
      return questionFrom(questionSaved(classId, question, competencies), id, now);
    }),
  };
}

const inOrder = (put: Json): Json =>
  typeof put === 'object' && put && !Array.isArray(put)
    ? Object.fromEntries(Object.entries(put).sort(([one], [other]) => (one < other ? -1 : 1)))
    : put;

/** What the maker shows of a quiz, in one line, to tell whether it has changed. */
export const lineOf = ({ quiz, questions, passages }: KeptQuiz): string =>
  JSON.stringify(
    [quiz, passages, questions.map(({ forEveryone: _all, ...question }) => question)],
    (key: string, put: Json) => (key === 'accepted' || put === null ? undefined : inOrder(put)),
  );
