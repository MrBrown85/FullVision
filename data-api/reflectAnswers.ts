// What students wrote in a class's reflections. These are their own words and self-ratings: none is a grade, and none
// is averaged.
import { kept, noteChoice } from './changes.ts';
import { fieldsIfAny, fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import type { ReflectQuestion } from './reflectQuestions.ts';
import { getStudents } from '../shared/data-roster.ts';
import { StudentVoice } from '../shared/student-voice.ts';

/** The step chosen for a Core Competency, 1 Beginning to 4 Leading, 0 for none, and why. */
interface StepGiven {
  /** '' for a question about none. */
  readonly core: string;
  readonly step: number;
  readonly why: string;
}

/** An answer, read each way a question can be asked. */
export interface Given {
  /** As it was stored, or a choice's one pick. */
  readonly words: string;
  /** A rating's step, or how a goal is going, from 1. */
  readonly number: number | null;
  /** A choice's picks, or several short answers in their order. */
  readonly picks: readonly string[];
  /** A ranking, first to last. */
  readonly order: readonly string[];
  /** A Likert's column for each statement. */
  readonly columns: Readonly<Record<string, string>>;
  readonly steps: readonly StepGiven[];
}

export interface Sent {
  readonly studentId: StudentId;
  /** The moment it was. */
  readonly at: string;
  /** By question. One left blank is not there. */
  readonly answers: ReadonlyMap<string, Given>;
}

const reasonOf = (why: unknown, core: string): string => (typeof why === 'string' ? why : textOf(fieldsOf(why)[core]));

function stepsOf(answer: Readonly<Record<string, unknown>>): readonly StepGiven[] {
  const { levels, why } = fieldsIfAny(answer['json']);
  const cores = Object.keys(fieldsOf(levels));
  if (!cores.length)
    return [{ core: '', step: numberOf(answer['num']) ?? 0, why: reasonOf(why, '') || textOf(answer['text']) }];
  return cores.map(core => ({ core, step: Number(fieldsOf(levels)[core]) || 0, why: reasonOf(why, core) }));
}

function givenOf(value: unknown): Given {
  const answer = fieldsOf(value);
  const { json } = answer;
  const words = textOf(answer['text']).trim();
  const list = Array.isArray(json) ? listOf(json).map(each => textOf(each).trim()) : null;
  const asText = { num: numberOf(answer['num']), text: words, json: null };
  const table = list || !json ? StudentVoice.likertOf(asText) : json;
  const columns = Object.entries(fieldsOf(table)).map(
    // What isn't one word a statement is another kind of question's answer.
    ([statement, column]) => [statement, typeof column === 'object' ? '' : textOf(column).trim()] as const,
  );
  return {
    words: words || (list ?? []).filter(Boolean).join(', '),
    number: StudentVoice.ratingOf(asText),
    picks: list ?? (words ? [words] : []),
    order: list?.filter(Boolean) ?? StudentVoice.rankingOf(asText),
    columns: Object.fromEntries(columns),
    steps: stepsOf(answer),
  };
}

const hasAnswer = (value: unknown): boolean => {
  const { num, text, json } = fieldsOf(value);
  if (numberOf(num) !== null || textOf(text).trim()) return true;
  return Array.isArray(json) ? json.some(each => textOf(each).trim()) : Object.keys(fieldsOf(json)).length > 0;
};

/** What was sent, by question. One left blank is not there. */
export const answersIn = (sent: unknown): ReadonlyMap<string, Given> =>
  new Map(
    Object.entries(fieldsOf(sent))
      .filter(([, value]) => hasAnswer(value))
      .map(([id, value]) => [id, givenOf(value)]),
  );

/** Each student's newest, for those in the class now. */
export const readSent = kept((classId: ClassId, reflectionId: string): readonly Sent[] => {
  const responses = fieldsOf(StudentVoice.responses(classId, reflectionId));
  return listOf(getStudents(classId)).flatMap(student => {
    const studentId = toStudentId(fieldsOf(student)['id']);
    if (!responses[studentId]) return [];
    const { submitted_at: at, answers } = fieldsOf(responses[studentId]);
    return [{ studentId, at: textOf(at), answers: answersIn(answers) }];
  });
});

/** An answer in words: "4 of 5 (Could Teach It)", "November 20, 2026". */
export const answerSaid = (question: ReflectQuestion, given: Given): string => {
  if (question.kind === 'date') return StudentVoice.dateWords(given.words);
  if (question.kind !== 'rating' || !given.number) return given.words;
  const { levels, low, high } = question;
  const end = given.number === levels ? high : given.number === 1 ? low : '';
  return `${given.number} of ${levels}${end && ` (${end})`}`;
};

export const areAnswersRead = kept((classId: ClassId): boolean => Boolean(StudentVoice.loaded(classId)));

const FRESH = 15_000;

/** Reads them, and again when they are older than 15 seconds. */
export function askForAnswers(classId: ClassId): void {
  if (StudentVoice.loaded(classId)) StudentVoice.refreshIfStale(classId, FRESH, noteChoice);
  else StudentVoice.load(classId).then(noteChoice, reportError);
}
