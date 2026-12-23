// A quiz's answers as its card reads them: each student's tries, how each answer is marked, and the levels or score they
// suggest beside what is saved. Everything is shared/quiz-model.ts's and calc.ts's. Nothing here saves.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId, QuestionId, StudentId } from './ids.ts';
import { toCompetencyId, toStudentId } from './ids.ts';
import {
  getAssessments,
  isCompletionScored,
  loadQuiz,
  loadQuizTries,
  probeQuizzes,
  quizCompetencyEvidence,
  quizLaterDay,
  quizLaterOn,
  quizLaterWord,
  QuizModel,
  scoreLevelText,
  studentPointsReading,
} from './layer.ts';
import { pieceOf } from './piece.ts';
import type { QuizAnswer } from './quizMarks.ts';
import { answersOf, outOf, questionsOf } from './quizMarks.ts';

export interface QuizTry {
  readonly number: number;
  /** "7 / 10". */
  readonly points: string;
  readonly answers: readonly QuizAnswer[];
}

/** One competency. `waiting`: a written answer isn't assessed yet. `tooFew`: not enough questions to suggest a level. */
export interface QuizLevel {
  readonly id: CompetencyId;
  readonly name: string;
  readonly state: 'waiting' | 'tooFew' | 'level';
  /** 1 to 4, or 0 for none. Only a suggestion until `isSaved`. */
  readonly level: number;
  /** "Proficient +". */
  readonly words: string;
  readonly isSaved: boolean;
  /** What it comes from: "3 / 4", "3 / 4 · Developing". */
  readonly evidence: string;
}

/** Only a suggestion until `isSaved`. */
export interface QuizScore {
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
  readonly isSaved: boolean;
}

export interface QuizStudent {
  readonly id: StudentId;
  /** "Teddy Okafor". */
  readonly name: string;
  readonly status: 'NS' | 'EXC' | 'LATE' | null;
  /** "Writes Dec 9", for one given a later day to write it. */
  readonly writesLater: string;
  /** Given one more try, and not sent yet. */
  readonly isReopened: boolean;
  readonly isAnswering: boolean;
  /** The tries sent, the first one first. */
  readonly tries: readonly QuizTry[];
  /** Null when none is sent, and while the best can't be told yet. */
  readonly countedTry: number | null;
  /** The one to read first: the one that counts, or the one the best waits on. 0 with none. */
  readonly firstTry: number;
  /** The first answer to assess on that try. */
  readonly toAssess: { readonly id: QuestionId; readonly number: number } | null;
  /** The total of the try that counts, "8 / 10". '' while an answer waits. */
  readonly total: string;
  /** On a quiz scored by levels. */
  readonly levels: readonly QuizLevel[];
  /** On a quiz scored by points. Null while an answer waits. */
  readonly score: QuizScore | null;
  /** On a Complete/Incomplete quiz. Only a suggestion until `isSaved`. */
  readonly complete: { readonly isComplete: boolean; readonly blanks: number; readonly isSaved: boolean } | null;
}

export interface Quiz {
  readonly scoring: 'levels' | 'points' | 'complete';
  /** Which of several tries counts. */
  readonly counts: 'best' | 'latest';
  /** Students may fix what was not right once it is returned. */
  readonly hasCorrections: boolean;
  /** In the class's own order. */
  readonly students: readonly QuizStudent[];
}

/** Emerging to Extending. */
export const LEVEL_NAMES: readonly string[] = [1, 2, 3, 4].map(level => scoreLevelText(level));

type Fields = Readonly<Record<string, unknown>>;

function evidenceOf(cell: Fields): string {
  const { points, levels } = fieldsOf(quizCompetencyEvidence(cell));
  const { earned, possible } = fieldsOf(points);
  const words = listOf(levels).map(level => scoreLevelText(level));
  return [...(points ? [outOf(earned, possible)] : []), ...words].join(' · ');
}

/** While an answer waits no level shows, saved or not, as on today's card: the way to the answer takes its place. */
function levelOf(tags: readonly Fields[], cell: Fields): QuizLevel {
  const { tagId, state, held, suggested } = cell;
  const { level, mod } = fieldsOf(state === 'waiting' ? null : (held ?? suggested));
  return {
    id: toCompetencyId(tagId),
    name: textOf(tags.find(({ id }) => id === tagId)?.['name']),
    state: state === 'waiting' ? 'waiting' : state === 'too_few' ? 'tooFew' : 'level',
    level: numberOf(level) ?? 0,
    words: scoreLevelText(level, mod),
    isSaved: Boolean(held) && state !== 'waiting',
    evidence: state === 'level' || (held && state !== 'too_few') ? evidenceOf(cell) : '',
  };
}

const totalOf = ({ counted, total }: Fields): string => {
  const { earned, possible, state } = fieldsOf(total);
  return counted && state !== 'waiting' ? outOf(earned, possible) : '';
};

/** A saved score is out of the student's own total. A suggestion brings its own. */
function scoreOf(classId: ClassId, piece: Fields, { sid, sug, heldPoints }: Fields): QuizScore | null {
  const suggestion = fieldsOf(sug);
  const value = numberOf(heldPoints ? fieldsOf(heldPoints)['value'] : suggestion['score']);
  if (!totalOf(suggestion) || value === null) return null;
  const own = heldPoints ? undefined : numberOf(suggestion['outOf']);
  const { score, outOf: total, percent } = fieldsOf(studentPointsReading(classId, textOf(sid), piece, value, own));
  return { score: textOf(score), outOf: textOf(total), percent: textOf(percent), isSaved: Boolean(heldPoints) };
}

function completeOf({ sug, heldPoints }: Fields): QuizStudent['complete'] {
  const { tries, counted, complete } = fieldsOf(sug);
  if (!listOf(tries).length) return null;
  return {
    isComplete: heldPoints ? Number(fieldsOf(heldPoints)['value']) > 0 : complete === true,
    blanks: numberOf(fieldsOf(counted)['blank']) ?? 0,
    isSaved: Boolean(heldPoints),
  };
}

/** The tries sent, and which to read first: the one that counts; while the best waits on an answer, the latest that has
    one waiting; else the last. */
function triesOf(questions: readonly Fields[], { sug: suggestion, row }: Fields) {
  const { tries: marked, counted } = fieldsOf(suggestion);
  const sent = listOf(fieldsOf(row)['tries']).map(fieldsOf);
  const all = listOf(marked).map(fieldsOf);
  const tries = all.map(marks => ({
    number: Number(marks['try']),
    points: outOf(marks['earned'], marks['possible']),
    answers: answersOf(questions, fieldsOf(sent.find(each => each['attempt_id'] === marks['attempt_id'])), marks),
  }));
  const countedTry = numberOf(fieldsOf(counted)['try']);
  const waiting = all.filter(each => Number(each['waiting']) > 0).at(-1);
  const firstTry = countedTry ?? numberOf((waiting ?? all.at(-1))?.['try']) ?? 0;
  const answers = tries.find(({ number }) => number === firstTry)?.answers;
  const toAssess = answers?.find(({ mark }) => mark.result === 'waiting');
  return { tries, countedTry, firstTry, toAssess: toAssess ? { id: toAssess.id, number: toAssess.number } : null };
}

function studentOf(classId: ClassId, model: Fields, scoring: Quiz['scoring'], student: Fields): QuizStudent {
  const { sid, name, status, row, sug, cells } = student;
  const tags = listOf(model['tags']).map(fieldsOf);
  const { reopened, in_progress: answering } = fieldsOf(row);
  const tried = triesOf(questionsOf(model), student);
  const day =
    quizLaterOn(classId) && !tried.tries.length ? quizLaterDay(classId, textOf(model['aid']), textOf(sid)) : '';
  return {
    id: toStudentId(sid),
    name: textOf(name),
    status: oneOf(status, ['NS', 'EXC', 'LATE']),
    writesLater: day && quizLaterWord(classId, day),
    isReopened: reopened === true,
    isAnswering: answering === true,
    ...tried,
    total: totalOf(fieldsOf(sug)),
    levels: scoring === 'levels' ? listOf(cells).map(cell => levelOf(tags, fieldsOf(cell))) : [],
    score: scoring === 'points' ? scoreOf(classId, fieldsOf(model['a']), student) : null,
    complete: scoring === 'complete' ? completeOf(student) : null,
  };
}

/** Null until its answers are here (`loadQuizAnswers`), and for an assessment with no quiz. */
export const readQuiz = kept((classId: ClassId, assessmentId: AssessmentId): Quiz | null => {
  const found: unknown = pieceOf(classId, assessmentId) && QuizModel.model(classId, assessmentId);
  if (!found) return null;
  const model = fieldsOf(found);
  const { tries, counts, corrections } = fieldsOf(model['quiz']);
  const scoring = !model['points'] ? 'levels' : isCompletionScored(fieldsOf(model['a'])) ? 'complete' : 'points';
  return {
    scoring,
    counts: tries !== 1 && counts === 'best' ? 'best' : 'latest',
    hasCorrections: Boolean(corrections),
    students: listOf(model['students']).map(student => studentOf(classId, model, scoring, fieldsOf(student))),
  };
});

/** here: `readQuiz` has them. draft: not assigned yet. none: it has no quiz. gone: no such assessment in this class.
    failed: they could not be read. */
export type QuizAnswersCame = 'here' | 'draft' | 'none' | 'gone' | 'failed';

/** Asks for a quiz's answers afresh. The class has to be open. */
export async function loadQuizAnswers(classId: ClassId, assessmentId: AssessmentId): Promise<QuizAnswersCame> {
  if (!pieceOf(classId, assessmentId))
    return listOf(getAssessments(classId)).some(each => fieldsOf(each)['id'] === assessmentId) ? 'draft' : 'gone';
  await probeQuizzes(classId);
  const found: unknown = await loadQuiz(classId, assessmentId);
  if (!found) return 'failed';
  if (!fieldsOf(found)['quiz']) return 'none';
  if (!(await loadQuizTries(classId, assessmentId))) return 'failed';
  noteChoice(); // the data layer doesn't say that they came
  return 'here';
}
