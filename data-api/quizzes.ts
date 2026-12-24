// A quiz's answers as its card reads them: each student's tries, how each answer is marked, and the levels or score they
// suggest beside what is saved. Everything is shared/quiz-model.ts's and calc.ts's. quizLoads.ts brings them.
//
// Nothing here saves. Whoever adds a save: shared/ gives a mark on an answer without a word to anyone, so call
// `noteChoice` (changes.ts) after each, or `readQuiz` goes on saying what it said.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { studentPointsReading } from '../shared/calc.ts';
import { isCompletionScored } from '../shared/constants.ts';
import { quizLaterDay, quizLaterOn, quizLaterWaiting, quizLaterWord } from '../shared/data-quiz-later.ts';
import { GradeState } from '../shared/grade-state.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import type { Status } from './marks.ts';
import { statusFrom } from './marks.ts';
import { pieceOf } from './piece.ts';
import type { QuizAnswer } from './quizMarks.ts';
import { outOf } from './quizMarks.ts';
import type { QuizLevel, QuizPlace, QuizTry } from './quizTries.ts';
import { isWaiting, triesOf } from './quizTries.ts';

export type QuizScoring = 'levels' | 'points' | 'complete';
export type TryThatCounts = 'best' | 'latest';
/** 'nothing', not 'none': Swift reads `.none` as no value. */
export type PointsBack = 'nothing' | 'half' | 'all';
type QuizState = 'notSent' | 'waiting' | 'nothingCounts' | 'marked';

interface ScoreRead {
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
}

export interface QuizScores {
  readonly saved: ScoreRead | null;
  /** Null unless `state` is marked and there are points to be out of. */
  readonly suggested: ScoreRead | null;
}

/** Whether a Complete/Incomplete quiz is complete. */
interface QuizCompletion {
  readonly saved: boolean | null;
  /** Null when none is sent. */
  readonly suggested: boolean | null;
  /** Answers left blank on the try that counts. */
  readonly blanks: number;
}

export interface QuizStudent {
  readonly id: StudentId;
  /** "Teddy Okafor". */
  readonly name: string;
  /** "Teddy". */
  readonly first: string;
  readonly status: Status | null;
  /** Missing or Excused. Today's card shows the status in place of their answers and grade, which are here all the same,
      and still shows the `total` of a Missing one who sent it. */
  readonly isSetAside: boolean;
  /** "Writes Dec 9", for one given a later day to write it. */
  readonly writesLater: string;
  /** That day, "2026-12-09", also under a Missing or Excused. '' for none, and for one who sent it. */
  readonly laterDay: string;
  /** Given one more try, and not sent yet. */
  readonly isReopened: boolean;
  readonly isAnswering: boolean;
  /** Their work came back showing which were right, so they have seen that. */
  readonly hasSeenMarks: boolean;
  /** Their grade is with them. */
  readonly isReturned: boolean;
  /** Sent fixes on the try that counts (Corrections). */
  readonly hasSentFixes: boolean;
  /** The tries sent, the first one first. */
  readonly tries: readonly QuizTry[];
  /** Null when none is sent, and while the best can't be told yet. */
  readonly countedTry: number | null;
  /** The one to read first: the one that counts, or the one the best waits on. 0 with none. */
  readonly firstTry: number;
  /** What the try that counts comes to. nothingCounts: every question on it is out for them, so it has no score. A
      marked one has none either when its questions are worth no points, by-level ones among them. */
  readonly state: QuizState;
  /** The first answer to assess on that try, shown in place of their grade. Null unless `state` is waiting, and for one
      set aside. */
  readonly toAssess: QuizPlace | null;
  /** The total of the try that counts, "8 / 10". '' while an answer waits, and for one Excused. */
  readonly total: string;
  /** On a quiz scored by levels. */
  readonly levels: readonly QuizLevel[];
  /** On a quiz scored by points. */
  readonly score: QuizScores | null;
  /** On a Complete/Incomplete quiz. */
  readonly complete: QuizCompletion | null;
}

export interface Quiz {
  readonly scoring: QuizScoring;
  /** Which of several tries counts. */
  readonly counts: TryThatCounts;
  /** The share of its points a right fix gives, once the quiz is returned (Corrections). Null when none can be sent. */
  readonly pointsBack: PointsBack | null;
  /** Show Answers to Everyone was not pressed yet, and there are fixes it would end. */
  readonly canShowAnswers: boolean;
  /** Whether a student who hasn't sent it can be given a later day. */
  readonly takesLater: boolean;
  /** Who the right answers wait for: still writing on a day of their own. */
  readonly waitsFor: readonly StudentId[];
  /** How many sent it, less those Excused, and how many of their answers wait to be assessed. */
  readonly sent: number;
  readonly toAssess: number;
  /** In the class's own order. */
  readonly students: readonly QuizStudent[];
}

const totalOf = ({ counted, total }: Fields): string => {
  const { earned, possible } = fieldsOf(total);
  return counted ? outOf(earned, possible) : '';
};

/** A saved score is out of the student's own total. A suggestion brings its own. */
function scoreOf(classId: ClassId, piece: Fields, { sid, sug, heldPoints }: Fields): QuizScores {
  const { score: suggested, outOf: own } = fieldsOf(sug);
  const read = (value: number | null, total?: number | null): ScoreRead | null => {
    if (value === null) return null;
    const { score, outOf: all, percent } = fieldsOf(studentPointsReading(classId, textOf(sid), piece, value, total));
    return { score: textOf(score), outOf: textOf(all), percent: textOf(percent) };
  };
  return { saved: read(numberOf(fieldsOf(heldPoints)['value'])), suggested: read(numberOf(suggested), numberOf(own)) };
}

function completeOf({ sug, heldPoints }: Fields): QuizCompletion {
  const { counted, complete } = fieldsOf(sug);
  return {
    saved: heldPoints ? Number(fieldsOf(heldPoints)['value']) > 0 : null,
    suggested: typeof complete === 'boolean' ? complete : null,
    blanks: numberOf(fieldsOf(counted)['blank']) ?? 0,
  };
}

/** calc.ts's `none` is no points to be out of, which is not no question left: its answers say which. A by-level answer
    holds up no score on a quiz scored by points, so there it waits only while nothing is saved. */
function stateOf({ sug, heldPoints }: Fields, answers: readonly QuizAnswer[]): QuizState {
  const { state } = fieldsOf(fieldsOf(sug)['total']);
  if (state === 'not_sent') return 'notSent';
  if (state !== 'none') return state === 'waiting' ? 'waiting' : 'marked';
  if (!heldPoints && answers.some(isWaiting)) return 'waiting';
  return answers.every(({ mark }) => mark.result === 'out') ? 'nothingCounts' : 'marked';
}

/** Fixes the student sent on the try that counts. */
function hasFixes(model: Fields, { sug, row }: Fields): boolean {
  if (!fieldsOf(model['quiz'])['corrections']) return false;
  const { attempt_id: counted } = fieldsOf(fieldsOf(sug)['counted']);
  const sent = listOf(fieldsOf(row)['tries']).map(fieldsOf);
  return listOf(sent.find(each => counted && each['attempt_id'] === counted)?.['fixes']).length > 0;
}

function studentOf(classId: ClassId, model: Fields, scoring: QuizScoring, student: Fields): QuizStudent {
  const { sid, name, first: firstName, status, locked, row, sug } = student;
  const { reopened, in_progress: answering } = fieldsOf(row);
  const { answers, ...tried } = triesOf(model, scoring === 'levels', student);
  const state = stateOf(student, answers);
  const first = state === 'waiting' && locked !== true ? answers.find(isWaiting) : null;
  const assessmentId = textOf(model['aid']);
  const laterDay =
    quizLaterOn(classId) && !tried.tries.length ? textOf(quizLaterDay(classId, assessmentId, textOf(sid))) : '';
  const isReturned = GradeState.stateOf(classId, textOf(sid), assessmentId) === GradeState.RETURNED;
  return {
    id: toStudentId(sid),
    name: textOf(name),
    first: textOf(firstName),
    status: statusFrom(status),
    writesLater: laterDay && quizLaterWord(classId, laterDay),
    laterDay,
    isSetAside: locked === true,
    isReopened: reopened === true,
    isAnswering: answering === true,
    isReturned,
    hasSeenMarks: isReturned && fieldsOf(model['quiz'])['shows'] !== 'grade',
    hasSentFixes: hasFixes(model, student),
    ...tried,
    state,
    toAssess: first ? { id: first.id, number: first.number } : null,
    total: status === 'EXC' || state === 'waiting' ? '' : totalOf(fieldsOf(sug)),
    score: scoring === 'points' ? scoreOf(classId, fieldsOf(model['a']), student) : null,
    complete: scoring === 'complete' ? completeOf(student) : null,
  };
}

/** Null until its answers are here (`loadQuizAnswers`), and for an assessment with no quiz. */
export const readQuiz = kept((classId: ClassId, assessmentId: AssessmentId): Quiz | null => {
  const found: unknown = pieceOf(classId, assessmentId) && QuizModel.model(classId, assessmentId);
  if (!found) return null;
  const model = fieldsOf(found);
  const { tries, counts, corrections, fixes_closed_at: fixesClosed } = fieldsOf(model['quiz']);
  const scoring = !model['points'] ? 'levels' : isCompletionScored(fieldsOf(model['a'])) ? 'complete' : 'points';
  const takesLater = Boolean(quizLaterOn(classId));
  return {
    scoring,
    counts: tries !== 1 && counts === 'best' ? 'best' : 'latest',
    pointsBack: corrections === 'none' ? 'nothing' : oneOf(corrections, ['half', 'all']),
    canShowAnswers: Boolean(corrections && !fixesClosed && model['sent']),
    takesLater,
    waitsFor: takesLater ? listOf(quizLaterWaiting(classId, assessmentId)).map(toStudentId) : [],
    sent: numberOf(model['sent']) ?? 0,
    toAssess: numberOf(model['toAssess']) ?? 0,
    students: listOf(model['students']).map(student => studentOf(classId, model, scoring, fieldsOf(student))),
  };
});
