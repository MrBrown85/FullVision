// Making a quiz: whether the class takes one, opening one to change, and saving it after its assessment.
//
// Everything a quiz has comes with its class, and a save sends only what differs. A quiz changed on another device while its
// form is open is still never written over: the teacher chooses.
import type { MadeQuestion, MadeQuiz } from './quizMade.ts';
import { canAskByLevel } from '../layer/grades/quiz.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { quizFor } from '../layer/grades/for-class.ts';
import { isBlank } from '../layer/grades/quiz-key.ts';
import { may } from './access.ts';
import { scoredOn } from './assessmentEdit.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, ClassId, QuestionId, StudentId, CompetencyId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { keptFrom, lineOf, madeOf } from './quizForm.ts';
import { savePictures } from './quizPictures.ts';
import { markOn } from './separate.ts';

const STALE =
  'This quiz was changed somewhere else, in another tab or on another device, so your changes below were not saved.';

/** A competency a question can count toward. */
export interface QuizCompetency {
  readonly id: CompetencyId;
  readonly name: string;
}

/** Why a quiz can't be put on an assessment. unknown: the class's scores aren't all here yet. */
export type QuizBar = 'none' | 'scores' | 'work' | 'unknown';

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

const classOf = (classId: ClassId) => layer().things.read(classId, 'class', classId);

/** The class's Student Page is on. */
export const offersNewQuiz = kept((classId: ClassId): boolean => Boolean(classOf(classId)?.studentPage));

export const mayMakeQuiz = kept((classId: ClassId): boolean => may(classId, 'edit') && offersNewQuiz(classId));

/** All of it comes with the class. */
export const lookForMaking = (_classId: ClassId): Promise<void> => Promise.resolve();

/** A new quiz starts on Points in a Letter class, or one with no competencies. */
export const quizStartsOnPoints = (classId: ClassId): boolean =>
  classOf(classId)?.gradingStyle === 'letter' || !layer().things.list(classId, 'competency').length;

/** Whether an answer can be assessed by level on this scoring. */
export const takesByLevel = (classId: ClassId, isByCompetencies: boolean): boolean =>
  canAskByLevel(isByCompetencies ? 'levels' : 'points', classOf(classId)?.gradingStyle ?? 'proficiency');

export const readQuizCompetencies = kept(
  (classId: ClassId, competencyIds: readonly string[]): readonly QuizCompetency[] =>
    competencyIds.map(toCompetencyId).map(id => {
      const own = layer().things.read(classId, 'competency', id);
      return { id, name: own?.name || own?.heading || own?.words || 'Competency' };
    }),
);

/** Whether a quiz on Points sets the piece's Max Points: only while it has no scores, as a new Max Points changes every
    percent. */
export const quizSetsPoints = (classId: ClassId, assessmentId: AssessmentId | null): boolean =>
  isHere(classId) && !(assessmentId && scoredOn(classId, assessmentId));

export function quizBar(classId: ClassId, assessmentId: AssessmentId | null): QuizBar {
  if (!isHere(classId)) return 'unknown';
  if (!assessmentId) return 'none';
  if (scoredOn(classId, assessmentId)) return 'scores';
  const work = layer().things.list(classId, 'handin');
  return work.some(each => each.work === assessmentId) ? 'work' : 'none';
}

/* ── Opening one ──────────────────────────────────────────────── */

const keptOn = (classId: ClassId, id: AssessmentId) => {
  const { work } = layer();
  const quiz = work.read(classId, id)?.quiz;
  return quiz ? { quiz, ...work.questions(classId, id) } : null;
};

const triesOn = (classId: ClassId, id: AssessmentId) =>
  layer()
    .things.list(classId, 'try')
    .filter(({ work }) => work === id);

const hasAnswer = ({ answers }: ReturnType<typeof triesOn>[number], id: QuestionId): boolean => !isBlank(answers?.[id]);

/** Null: the assessment is not in the class. */
export function openQuiz(classId: ClassId, assessmentId: AssessmentId): Promise<OpenedQuiz | null> {
  const work = layer().work.read(classId, assessmentId);
  if (!work) return Promise.resolve(null);
  const now = keptOn(classId, assessmentId);
  const [quiz, savedAt] = [now && madeOf(now), now && lineOf(now)];
  const tries = triesOn(classId, assessmentId);
  return Promise.resolve({
    quiz,
    isSaved: quiz !== null,
    savedAt,
    answered: (now?.questions ?? []).flatMap(({ id }) => (tries.some(each => hasAnswer(each, id)) ? id : [])),
    sent: new Set(tries.filter(({ sentAt }) => sentAt).map(({ student }) => student)).size,
    shownOn: work.fixesClosed ?? '',
    said: '',
    isStale: false,
    theirs: quiz,
    theirsAt: savedAt,
  });
}

/** The quiz as the class has it now, when that isn't the one this was made from. */
export function newerQuiz(classId: ClassId, assessmentId: AssessmentId, opened: OpenedQuiz): OpenedQuiz | null {
  const now = keptOn(classId, assessmentId);
  const at = now && lineOf(now);
  if (at === opened.savedAt || !layer().work.read(classId, assessmentId)) return null;
  return { ...opened, isStale: true, said: STALE, theirs: now && madeOf(now), theirsAt: at };
}

/** A save is never kept aside: it is made, and waits with every other. */
export const forgetUnsentQuiz = (_classId: ClassId, _assessmentId: AssessmentId): void => undefined;

/** Saves a quiz after its assessment, or with null takes it off. Answers what is saved, to go on from. */
export function saveMadeQuiz(
  classId: ClassId,
  assessmentId: AssessmentId,
  quiz: MadeQuiz | null,
  savedAt: string | null,
): string | null {
  const { work } = layer();
  const on = work.read(classId, assessmentId);
  if (!on || !may(classId, 'edit')) return savedAt;
  const was = work.questions(classId, assessmentId).questions;
  if (quiz) {
    const { quiz: settings, ...asked } = keptFrom(classId, quiz, on.competencies, was);
    work.set(classId, assessmentId, { quiz: settings }, asked);
  } else work.set(classId, assessmentId, { quiz: null }, { questions: [], passages: [] });
  const pictures = quiz?.questions.flatMap(({ picture }) => picture?.id ?? []) ?? [];
  savePictures(classId, assessmentId, pictures).catch(reportError);
  const now = keptOn(classId, assessmentId);
  return now && lineOf(now);
}

/* ── What a change does ───────────────────────────────────────── */

/** How many students' totals a new key or new points move. Null while the class isn't here. */
export function scoresMoved(
  classId: ClassId,
  assessmentId: AssessmentId,
  before: readonly MadeQuestion[],
  after: readonly MadeQuestion[],
): number | null {
  const grades = classGrades(classId);
  const quiz = grades && quizFor(grades, layer().work, classId, assessmentId);
  const now = keptOn(classId, assessmentId);
  if (!quiz || !now) return null;
  const tries = triesOn(classId, assessmentId);
  const earned = (asked: readonly MadeQuestion[], studentId: StudentId): number | null => {
    const saved = { ...madeOf(now), questions: asked.filter(({ id }) => id) };
    const { questions } = keptFrom(classId, saved, quiz.piece.competencies, now.questions);
    const own = tries.filter(({ student }) => student === studentId);
    return suggest({ ...quiz, questions }, own, markOn({ classId, studentId, assessmentId })).counted?.earned ?? null;
  };
  return [...new Set(tries.flatMap(({ student }) => student ?? []))].filter(
    student => earned(before, student) !== earned(after, student),
  ).length;
}

/** How many students have an answer to a question. */
export const studentsWhoAnswered = (
  classId: ClassId,
  assessmentId: AssessmentId,
  questionId: QuestionId,
): number | null =>
  new Set(
    triesOn(classId, assessmentId)
      .filter(each => hasAnswer(each, questionId))
      .map(({ student }) => student),
  ).size;
