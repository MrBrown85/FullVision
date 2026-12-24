// A quiz's answers as its card reads them: each student's tries, how each answer is marked, and the levels or score they
// suggest beside what is saved. Everything is shared/quiz-model.ts's and calc.ts's. quizLoads.ts brings them.
//
// Nothing here saves. Whoever adds a save: shared/ gives a mark on an answer without a word to anyone, so call
// `noteChoice` (changes.ts) after each, or `readQuiz` goes on saying what it said.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId, QuestionId, StudentId } from './ids.ts';
import { toCompetencyId, toStudentId } from './ids.ts';
import './layer.ts';
import { quizCompetencyEvidence, studentPointsReading } from '../shared/calc.ts';
import { isCompletionScored, scoreLevelText } from '../shared/constants.ts';
import { quizLaterDay, quizLaterOn, quizLaterWord } from '../shared/data-quiz-later.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import type { Status } from './marks.ts';
import { statusFrom } from './marks.ts';
import { pieceOf } from './piece.ts';
import type { QuizAnswer } from './quizMarks.ts';
import { answersOf, outOf, questionsOf } from './quizMarks.ts';

type QuizScoring = 'levels' | 'points' | 'complete';
type TryThatCounts = 'best' | 'latest';
/** 'nothing', not 'none': Swift reads `.none` as no value. */
type PointsBack = 'nothing' | 'half' | 'all';
type QuizLevelState = 'notSent' | 'waiting' | 'tooFew' | 'level';
type QuizState = 'notSent' | 'waiting' | 'nothingCounts' | 'marked';

interface QuizTry {
  readonly number: number;
  /** "7 / 10". */
  readonly points: string;
  readonly answers: readonly QuizAnswer[];
}

/** Where a question is in the quiz as the teacher wrote it: "Question 3". */
interface QuizPlace {
  readonly id: QuestionId;
  readonly number: number;
}

interface LevelRead {
  /** 1 to 4. */
  readonly level: number;
  /** "Proficient +". */
  readonly words: string;
}

/** One competency. What is saved is the student's grade. What is suggested is not, and must never look like one. */
interface QuizLevel {
  readonly id: CompetencyId;
  readonly name: string;
  /** What the answers come to now. notSent: there are none. waiting: a written answer isn't assessed yet, so today's card
      shows the way to it in place of any level, a saved one too. tooFew: not enough questions to suggest a level. */
  readonly state: QuizLevelState;
  readonly saved: LevelRead | null;
  /** Null unless `state` is level. */
  readonly suggested: LevelRead | null;
  /** What the suggestion comes from: "3 / 4", "3 / 4 · Developing". */
  readonly evidence: string;
}

interface ScoreRead {
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
}

interface QuizScores {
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
  readonly status: Status | null;
  /** Missing or Excused. Today's card shows the status in place of their answers and grade, which are here all the same,
      and still shows the `total` of a Missing one who sent it. */
  readonly isSetAside: boolean;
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
  /** In the class's own order. */
  readonly students: readonly QuizStudent[];
}

function evidenceOf(cell: Fields): string {
  const { points, levels } = fieldsOf(quizCompetencyEvidence(cell));
  const { earned, possible } = fieldsOf(points);
  const words = listOf(levels).map(level => scoreLevelText(level));
  return [...(points ? [outOf(earned, possible)] : []), ...words].join(' · ');
}

const levelFrom = (given: unknown): LevelRead | null => {
  const { level, mod } = fieldsOf(given);
  return given ? { level: numberOf(level) ?? 0, words: scoreLevelText(level, mod) } : null;
};

const LEVEL_STATES = { not_sent: 'notSent', waiting: 'waiting', too_few: 'tooFew', level: 'level' } as const;

function levelOf(tags: readonly Fields[], cell: Fields): QuizLevel {
  const { tagId, state, held, suggested } = cell;
  return {
    id: toCompetencyId(tagId),
    name: textOf(tags.find(({ id }) => id === tagId)?.['name']),
    state: LEVEL_STATES[oneOf(state, ['not_sent', 'waiting', 'too_few', 'level']) ?? 'level'],
    saved: levelFrom(held),
    suggested: levelFrom(suggested),
    evidence: state === 'level' || (held && state !== 'too_few') ? evidenceOf(cell) : '',
  };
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

const isWaiting = ({ mark }: QuizAnswer): boolean => mark.result === 'waiting';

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
  return { tries, countedTry, firstTry };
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

function studentOf(classId: ClassId, model: Fields, scoring: QuizScoring, student: Fields): QuizStudent {
  const { sid, name, status, locked, row, sug, cells } = student;
  const tags = listOf(model['tags']).map(fieldsOf);
  const { reopened, in_progress: answering } = fieldsOf(row);
  const tried = triesOf(questionsOf(model), student);
  const answers = tried.tries.find(({ number }) => number === tried.firstTry)?.answers ?? [];
  const state = stateOf(student, answers);
  const first = state === 'waiting' && locked !== true ? answers.find(isWaiting) : null;
  const day =
    quizLaterOn(classId) && !tried.tries.length ? quizLaterDay(classId, textOf(model['aid']), textOf(sid)) : '';
  return {
    id: toStudentId(sid),
    name: textOf(name),
    status: statusFrom(status),
    writesLater: day && quizLaterWord(classId, day),
    isSetAside: locked === true,
    isReopened: reopened === true,
    isAnswering: answering === true,
    ...tried,
    state,
    toAssess: first ? { id: first.id, number: first.number } : null,
    total: status === 'EXC' || state === 'waiting' ? '' : totalOf(fieldsOf(sug)),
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
    pointsBack: corrections === 'none' ? 'nothing' : oneOf(corrections, ['half', 'all']),
    students: listOf(model['students']).map(student => studentOf(classId, model, scoring, fieldsOf(student))),
  };
});
