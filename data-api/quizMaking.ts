// Making a quiz: whether the class takes one, opening one to change, and saving it after its assessment.
//
// A quiz changed on another computer or tab is never written over: the save is refused, the teacher's questions stay
// here, and they choose. What can't be sent yet waits on this device (shared/data-quizzes.ts), and a refusal shows when
// the quiz is next opened.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { readStudentsHavePage } from './classAssignments.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId, QuestionId } from './ids.ts';
import { toCompetencyId, toQuestionId } from './ids.ts';
import './layer.ts';
import { courseGradeMode, quizLevelOffered, quizShortResult } from '../shared/calc.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getAllTags, getSections } from '../shared/data-learning-map.ts';
import { quizFixesClosed } from '../shared/data-quiz-fix.ts';
import { getQuizTries, loadQuizTries } from '../shared/data-quiz-tries.ts';
import {
  _quizProbe,
  getQuiz,
  loadQuiz,
  probeQuizzes,
  QUIZ_STALE,
  quizDropUnsent,
  quizFactsKnown,
  quizLoadFacts,
  quizUnsent,
  quizzesOffered,
  saveQuiz,
} from '../shared/data-quizzes.ts';
import { getStudents } from '../shared/data-roster.ts';
import { hasScoreOrFeedback } from '../shared/data-scoring.ts';
import { getCourseSubmissions } from '../shared/data-student-work.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import { quizNumberFigure, quizNumberFractions } from '../shared/quiz-number.ts';
import { quizTryChoices } from '../shared/quiz-try-rules.ts';
import type { MadeChoice, MadeNumber, MadeQuestion, MadeQuiz, MadeShort } from './quizMade.ts';
import { madeFrom } from './quizMade.ts';
import { acceptedAnswers, questionSaved, quizSaved } from './quizMadeSave.ts';

/** Whether New Quiz is offered: the class's Student Page is on, and its server keeps quizzes. */
export const mayMakeQuiz = kept(
  (classId: ClassId): boolean => may(classId, 'edit') && Boolean(quizzesOffered(classId)),
);

/** Whether the class's page has New Quiz: until its server says it keeps none, or can't be reached. */
export const offersNewQuiz = kept(
  (classId: ClassId): boolean =>
    readStudentsHavePage(classId) && !['missing', 'failed'].includes(textOf(_quizProbe[classId]?.state)),
);

/** Asks the server whether it keeps quizzes, and for the scores a quiz can't go over. */
export async function lookForMaking(classId: ClassId): Promise<void> {
  // The scores may take a while. Until they are here quizBar says so, and nothing else waits for them.
  if (await probeQuizzes(classId)) quizLoadFacts(classId).then(noteChoice, noteChoice);
  noteChoice();
}

/** A new quiz starts on Points in a Letter class, or one with no competencies. */
export const quizStartsOnPoints = (classId: ClassId): boolean =>
  courseGradeMode(classId) === 'letter' || listOf(getSections(classId)).length === 0;

/** Whether an answer can be assessed by level on this scoring. */
export const takesByLevel = (classId: ClassId, isByCompetencies: boolean): boolean =>
  Boolean(quizLevelOffered(isByCompetencies ? 'competencies' : 'points', courseGradeMode(classId)));

/** A competency a question can count toward. */
export interface QuizCompetency {
  readonly id: CompetencyId;
  readonly name: string;
}

export const readQuizCompetencies = kept(
  (classId: ClassId, competencyIds: readonly string[]): readonly QuizCompetency[] => {
    const all = listOf(getAllTags(classId)).map(fieldsOf);
    return competencyIds.map(id => {
      const { label, name, text } = all.find(tag => tag['id'] === id) ?? {};
      return { id: toCompetencyId(id), name: textOf(label) || textOf(name) || textOf(text) || 'Competency' };
    });
  },
);

/** Why a quiz can't be put on an assessment. unknown: the class's scores aren't all here yet. */
export type QuizBar = 'none' | 'scores' | 'work' | 'unknown';

const isScored = (classId: ClassId, assessmentId: AssessmentId): boolean =>
  listOf(getStudents(classId)).some(student =>
    hasScoreOrFeedback(classId, textOf(fieldsOf(student)['id']), assessmentId),
  );

/** Whether a quiz on Points sets the piece's Max Points: only while it is known to have no scores, as a new Max Points
    changes every percent. */
export const quizSetsPoints = (classId: ClassId, assessmentId: AssessmentId | null): boolean =>
  quizFactsKnown(classId) && !(assessmentId && isScored(classId, assessmentId));

export function quizBar(classId: ClassId, assessmentId: AssessmentId | null): QuizBar {
  if (!quizFactsKnown(classId)) return 'unknown';
  if (!assessmentId) return 'none';
  if (isScored(classId, assessmentId)) return 'scores';
  const work = listOf(fieldsOf(getCourseSubmissions(classId))['submissions']);
  return work.some(each => fieldsOf(each)['assessment_id'] === assessmentId) ? 'work' : 'none';
}

/* ── Opening one ──────────────────────────────────────────────── */

export interface OpenedQuiz {
  /** Null for no quiz on it. */
  readonly quiz: MadeQuiz | null;
  /** The server has one. */
  readonly isSaved: boolean;
  readonly savedAt: string | null;
  /** Those a student has answered: their kind and choices can't change. */
  readonly answered: readonly QuestionId[];
  /** How many students have sent it. */
  readonly sent: number;
  /** "2026-12-09", when Show Answers to Everyone was pressed. '' if it wasn't. */
  readonly shownOn: string;
  /** What to say of its last save: refused, or not answered yet. '' when all is well. */
  readonly said: string;
  /** Changed somewhere else since: `theirs` is what the server has now, and nothing is saved until the teacher picks. */
  readonly isStale: boolean;
  readonly theirs: MadeQuiz | null;
  readonly theirsAt: string | null;
}

const NOT_SENT = 'These questions are kept on this computer and are not saved yet.';
const REFUSED = 'Your last change to this quiz was not saved.';

const savedAtOf = (reply: Fields): string | null => textOf(fieldsOf(reply['quiz'])['updated_at']) || null;
const madeOf = (reply: Fields): MadeQuiz | null =>
  reply['quiz'] ? madeFrom(fieldsOf(reply['quiz']), reply['questions'], reply['passages']) : null;

function openedFrom(classId: ClassId, assessmentId: AssessmentId, reply: Fields | null): OpenedQuiz {
  const server = reply ?? {};
  const [theirs, theirsAt] = [madeOf(server), savedAtOf(server)];
  const answered = listOf(server['questions']).map(fieldsOf);
  const base = {
    isSaved: theirs !== null,
    answered: answered.flatMap(({ id, answered: isAnswered }) => (isAnswered ? toQuestionId(id) : [])),
    sent: listOf(fieldsOf(getQuizTries(classId, assessmentId))['students']).filter(
      each => Number(fieldsOf(each)['sent']) > 0,
    ).length,
    shownOn: textOf(quizFixesClosed(classId, assessmentId)).slice(0, 10),
    theirs,
    theirsAt,
  };
  const unsent = quizUnsent(classId, assessmentId, theirsAt);
  if (!unsent) return { ...base, quiz: theirs, savedAt: theirsAt, said: '', isStale: false };
  const { payload, message, stale, waiting } = unsent;
  if (payload === null) {
    // Taking it off was refused, as a student had started: it stays on, and isn't asked again.
    if (message) quizDropUnsent(classId, assessmentId);
    return {
      ...base,
      quiz: message ? theirs : null,
      savedAt: theirsAt,
      said: message ? `${REFUSED} ${message}` : NOT_SENT,
      isStale: false,
    };
  }
  const refused = stale ? message : `${REFUSED} ${message}`;
  return { ...base, ...keptFrom(payload), said: message ? refused : waiting ? NOT_SENT : '', isStale: stale };
}

function keptFrom(payload: unknown) {
  const kept_ = fieldsOf(payload);
  return {
    quiz: madeFrom(kept_, kept_['questions'], kept_['passages']),
    savedAt: textOf(kept_['updated_at']) || null,
  };
}

/** The questions kept on this device, when the server can't be read. It has a quiz if they were made from a saved one. */
function openedUnread(classId: ClassId, assessmentId: AssessmentId): OpenedQuiz | null {
  const unsent = quizzesOffered(classId) ? quizUnsent(classId, assessmentId, undefined) : null;
  if (!unsent?.payload) return null;
  const { quiz, savedAt } = keptFrom(unsent.payload);
  const said = unsent.message ? `${REFUSED} ${unsent.message}` : NOT_SENT;
  const server = { answered: [], sent: 0, shownOn: '', theirs: null, theirsAt: savedAt };
  return { ...server, quiz, savedAt, isSaved: savedAt !== null, said, isStale: false };
}

/** Reads a saved quiz to change it. When it can't be read, the questions kept here. Null with none kept: saving the
    assessment then leaves its quiz alone. */
export async function openQuiz(classId: ClassId, assessmentId: AssessmentId): Promise<OpenedQuiz | null> {
  const reply: unknown = await loadQuiz(classId, assessmentId);
  if (!reply) return openedUnread(classId, assessmentId);
  const isAnswered = listOf(fieldsOf(reply)['questions']).some(each => fieldsOf(each)['answered']);
  if (isAnswered) await loadQuizTries(classId, assessmentId);
  return openedFrom(classId, assessmentId, fieldsOf(reply));
}

/** The quiz as the server has it now, when that isn't the one this was made from. */
export function newerQuiz(classId: ClassId, assessmentId: AssessmentId, opened: OpenedQuiz): OpenedQuiz | null {
  const now: unknown = getQuiz(classId, assessmentId);
  if (!now) return null;
  const at = savedAtOf(fieldsOf(now));
  if (at === opened.savedAt || (!opened.isSaved && !at)) return null;
  return { ...opened, isStale: true, said: QUIZ_STALE, theirs: madeOf(fieldsOf(now)), theirsAt: at };
}

/** The teacher chose between their questions and the other ones, so the save kept here is let go. */
export function forgetUnsentQuiz(classId: ClassId, assessmentId: AssessmentId): void {
  quizDropUnsent(classId, assessmentId);
}

/** Saves a quiz after its assessment, or with null takes it off. Answers when it was saved, to go on from. */
export function saveMadeQuiz(
  classId: ClassId,
  assessmentId: AssessmentId,
  quiz: MadeQuiz | null,
  savedAt: string | null,
): string | null {
  if (!may(classId, 'edit')) return savedAt;
  const competencies = competenciesOn(classId, assessmentId);
  const payload = quiz && quizSaved(classId, quiz, competencies, savedAt);
  const saved = fieldsOf(saveQuiz(classId, assessmentId, payload, [...competencies]));
  noteChoice();
  return savedAtOf(fieldsOf(saved['quiz'])) ?? savedAt;
}

const competenciesOn = (classId: ClassId, assessmentId: AssessmentId): readonly CompetencyId[] =>
  listOf(
    listOf(getAssessments(classId))
      .map(fieldsOf)
      .find(({ id }) => id === assessmentId)?.['tagIds'],
  ).map(toCompetencyId);

/* ── What a change does ───────────────────────────────────────── */

/** How many students' totals a new key or new points move. Null while their answers aren't here. */
export function scoresMoved(
  classId: ClassId,
  assessmentId: AssessmentId,
  before: readonly MadeQuestion[],
  after: readonly MadeQuestion[],
): number | null {
  const all = [...new Set([...before, ...after].flatMap(({ competencyId }) => competencyId ?? []))];
  const totals = (questions: readonly MadeQuestion[]): ReadonlyMap<string, number | null> | null => {
    const saved = questions.filter(({ id }) => id).map(question => questionSaved(classId, question, all));
    const model: unknown = QuizModel.model(classId, assessmentId, null, saved);
    if (!model) return null;
    const students = listOf(fieldsOf(model)['students']).map(fieldsOf);
    const earned = (sug: unknown) => numberOf(fieldsOf(fieldsOf(sug)['total'])['earned']);
    return new Map(students.map(({ sid, sug }) => [textOf(sid), earned(sug)]));
  };
  const [was, now] = [totals(before), totals(after)];
  return was && now ? [...now].filter(([id, earned]) => was.get(id) !== earned).length : null;
}

/** How many students have an answer to a question. Null while their answers aren't here. */
export function studentsWhoAnswered(
  classId: ClassId,
  assessmentId: AssessmentId,
  questionId: QuestionId,
): number | null {
  const tries: unknown = getQuizTries(classId, assessmentId);
  if (!tries) return null;
  const hasIt = (attempt: unknown) =>
    listOf(fieldsOf(attempt)['answers']).some(answer => fieldsOf(answer)['question_id'] === questionId);
  return listOf(fieldsOf(tries)['students']).filter(student => listOf(fieldsOf(student)['tries']).some(hasIt)).length;
}

/** How the key marks an answer typed in Test an Answer. */
export function testAnswer({ answers, spelling, others }: MadeShort, typed: string): 'right' | 'waiting' | 'wrong' {
  const rules = {
    ignore_caps: spelling.ignoresCapitals,
    ignore_spaces: spelling.ignoresSpaces,
    ignore_accents: spelling.ignoresAccents,
    others,
  };
  const result = quizShortResult({ answer: [...acceptedAnswers(answers)], rules }, typed);
  return result === 'right' || result === 'waiting' ? result : 'wrong';
}

/** The fractions a number's answer can be written as: "9/4", "2 1/4". None where it is no simple one, or has a Within. */
export function fractionsOf({ answer, within }: MadeNumber): readonly string[] {
  if (!answer.trim() || within.trim()) return [];
  const { improper, mixed } = fieldsOf(quizNumberFractions(Number(answer.trim())));
  return [improper, mixed].map(textOf).filter(Boolean);
}

/** A number as the teacher would write it: "2.25". */
export const numberWords = (value: number): string => textOf(quizNumberFigure(value));

/** "Dec 9". */
export const madeDayWords = (day: string): string => textOf(formatShortDate(day));

/** An Ordering's items as a new try mixes them, never already right. */
export function mixedItems(key: string, items: readonly MadeChoice[]): readonly MadeChoice[] {
  const choices = items.map(({ id, text }) => ({ id, text }));
  return quizTryChoices({ id: key, kind: 'order', choices }, { seed: 'preview' }) ?? items;
}
