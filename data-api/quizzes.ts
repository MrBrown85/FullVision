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

interface QuizTry {
  readonly number: number;
  /** "7 / 10". */
  readonly points: string;
  readonly answers: readonly QuizAnswer[];
}

interface Level {
  /** 1 to 4. */
  readonly level: number;
  /** "Proficient +". */
  readonly words: string;
}

/** One competency. What is saved is the student's grade. What is suggested is not, and must never look like one. */
interface QuizLevel {
  readonly id: CompetencyId;
  readonly name: string;
  /** What the answers come to now. waiting: a written answer isn't assessed yet, so today's card shows the way to it in
      place of any level, a saved one too. tooFew: not enough questions to suggest a level. */
  readonly state: 'waiting' | 'tooFew' | 'level';
  readonly saved: Level | null;
  /** Null unless `state` is level. */
  readonly suggested: Level | null;
  /** What the suggestion comes from: "3 / 4", "3 / 4 · Developing". */
  readonly evidence: string;
}

interface Score {
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
}

export interface QuizStudent {
  readonly id: StudentId;
  /** "Teddy Okafor". */
  readonly name: string;
  readonly status: 'NS' | 'EXC' | 'LATE' | null;
  /** Missing or Excused. Their answers and grade are here and are not to be shown: only the status is. */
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
  /** What the try that counts comes to. nothingCounts: every question on it is out for them, so it has no score. */
  readonly state: 'notSent' | 'waiting' | 'nothingCounts' | 'marked';
  /** The first answer to assess on that try. Null for one set aside, and on a Complete/Incomplete quiz. */
  readonly toAssess: { readonly id: QuestionId; readonly number: number } | null;
  /** The total of the try that counts, "8 / 10". '' while an answer waits, and for one Excused. */
  readonly total: string;
  /** On a quiz scored by levels. */
  readonly levels: readonly QuizLevel[];
  /** On a quiz scored by points. `suggested` is null unless `state` is marked. */
  readonly score: { readonly saved: Score | null; readonly suggested: Score | null } | null;
  /** On a Complete/Incomplete quiz: whether it is complete. `suggested` is null when none is sent. */
  readonly complete: {
    readonly saved: boolean | null;
    readonly suggested: boolean | null;
    /** Answers left blank on the try that counts. */
    readonly blanks: number;
  } | null;
}

export interface Quiz {
  readonly scoring: 'levels' | 'points' | 'complete';
  /** Which of several tries counts. */
  readonly counts: 'best' | 'latest';
  /** The share of its points a right fix gives, once the quiz is returned (Corrections). Null when none can be sent. */
  readonly pointsBack: 'none' | 'half' | 'all' | null;
  /** In the class's own order. */
  readonly students: readonly QuizStudent[];
}

type Fields = Readonly<Record<string, unknown>>;

function evidenceOf(cell: Fields): string {
  const { points, levels } = fieldsOf(quizCompetencyEvidence(cell));
  const { earned, possible } = fieldsOf(points);
  const words = listOf(levels).map(level => scoreLevelText(level));
  return [...(points ? [outOf(earned, possible)] : []), ...words].join(' · ');
}

const levelFrom = (given: unknown): Level | null => {
  const { level, mod } = fieldsOf(given);
  return given ? { level: numberOf(level) ?? 0, words: scoreLevelText(level, mod) } : null;
};

function levelOf(tags: readonly Fields[], cell: Fields): QuizLevel {
  const { tagId, state, held, suggested } = cell;
  return {
    id: toCompetencyId(tagId),
    name: textOf(tags.find(({ id }) => id === tagId)?.['name']),
    state: state === 'waiting' ? 'waiting' : state === 'too_few' ? 'tooFew' : 'level',
    saved: levelFrom(held),
    suggested: levelFrom(suggested),
    evidence: state === 'level' || (held && state !== 'too_few') ? evidenceOf(cell) : '',
  };
}

const totalOf = ({ counted, total }: Fields): string => {
  const { earned, possible, state } = fieldsOf(total);
  return counted && state !== 'waiting' ? outOf(earned, possible) : '';
};

/** A saved score is out of the student's own total. A suggestion brings its own. */
function scoreOf(classId: ClassId, piece: Fields, { sid, sug, heldPoints }: Fields): QuizStudent['score'] {
  const { score: suggested, outOf: own } = fieldsOf(sug);
  const read = (value: number | null, total?: number | null): Score | null => {
    if (value === null) return null;
    const { score, outOf: all, percent } = fieldsOf(studentPointsReading(classId, textOf(sid), piece, value, total));
    return { score: textOf(score), outOf: textOf(all), percent: textOf(percent) };
  };
  return { saved: read(numberOf(fieldsOf(heldPoints)['value'])), suggested: read(numberOf(suggested), numberOf(own)) };
}

function completeOf({ sug, heldPoints }: Fields): QuizStudent['complete'] {
  const { counted, complete } = fieldsOf(sug);
  return {
    saved: heldPoints ? Number(fieldsOf(heldPoints)['value']) > 0 : null,
    suggested: typeof complete === 'boolean' ? complete : null,
    blanks: numberOf(fieldsOf(counted)['blank']) ?? 0,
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
  const hasWaiting = (each: Fields) => Number(each['waiting']) > 0;
  const waiting = all.filter(hasWaiting).at(-1);
  const firstTry = countedTry ?? numberOf((waiting ?? all.at(-1))?.['try']) ?? 0;
  const first = all.findIndex(each => each['try'] === firstTry);
  const isWaiting = all.some((each, i) => i === first && hasWaiting(each));
  const toAssess = isWaiting && tries[first]?.answers.find(({ mark }) => mark.result === 'waiting');
  return { tries, countedTry, firstTry, toAssess: toAssess ? { id: toAssess.id, number: toAssess.number } : null };
}

const STATES = { not_sent: 'notSent', waiting: 'waiting', none: 'nothingCounts', level: 'marked' } as const;

function studentOf(classId: ClassId, model: Fields, scoring: Quiz['scoring'], student: Fields): QuizStudent {
  const { sid, name, status, locked, row, sug, cells } = student;
  const isSetAside = locked === true;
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
    isSetAside,
    isReopened: reopened === true,
    isAnswering: answering === true,
    ...tried,
    toAssess: isSetAside ? null : tried.toAssess,
    state:
      STATES[oneOf(fieldsOf(fieldsOf(sug)['total'])['state'], ['not_sent', 'waiting', 'none', 'level']) ?? 'waiting'],
    total: status === 'EXC' ? '' : totalOf(fieldsOf(sug)),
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
    pointsBack: oneOf(corrections, ['none', 'half', 'all']),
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
