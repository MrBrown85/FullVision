// One student's grade and answers, as the Mac shows them By Student.
import { classToday } from '../../../data-api/quizGrading.ts';
import type { AssessmentId, AttemptId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { QuizPlan } from '../../../data-api/quizConfirm.ts';
import { LAST_STEP, stepOf, stepRead } from '../../../data-api/quizConfirm.ts';
import type { AnswerResult, QuizAnswer } from '../../../data-api/quizMarks.ts';
import type { QuizLevel, QuizPlace } from '../../../data-api/quizTries.ts';
import type { PointsBack, Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import { fixWords, namesOn, overWords, saidWords, signOf } from '../model/answers.ts';
import { ownUpdateWords } from '../model/asks.ts';
import {
  afterMark,
  besides,
  canReopen,
  statusesFor,
  tagsOf,
  totalOf,
  triesWords,
  tryName,
  whyNoAnswers,
} from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import type { QuizLevelButton, QuizPointsBox } from './levels.ts';
import { levelButtons, pointsBox } from './levels.ts';
import type { QuizAsked } from './page.ts';

interface QuizChoice {
  readonly id: string;
  readonly name: string;
  readonly isOn: boolean;
}

/** A competency's level, or on a Complete/Incomplete quiz the one mark. */
interface QuizGradeLine {
  /** The competency. '' for the whole quiz. */
  readonly id: string;
  readonly name: string;
  readonly spoken: string;
  readonly buttons: readonly QuizLevelButton[];
  /** Beside it: "3 / 4", or Too Few Questions. */
  readonly evidence: string;
  /** In place of the levels, the answer they wait on. */
  readonly assess: QuizPlace | null;
  /** Step Down and Step Up are there. */
  readonly canStep: boolean;
  readonly step: number;
  readonly isStepped: boolean;
  /** The step the suggestion itself is at. */
  readonly plainStep: number;
  readonly lastStep: number;
  /** "Now Proficient". '' where it stands. */
  readonly now: string;
}

interface QuizScoreShown {
  readonly spoken: string;
  readonly text: string;
  /** "/ 10" and "80%". '' for none. */
  readonly outOf: string;
  readonly percent: string;
  readonly isSaved: boolean;
  readonly assess: QuizPlace | null;
}

interface QuizFixShown {
  readonly said: string;
  readonly why: string;
}

export interface QuizAnswerShown {
  readonly id: string;
  readonly number: number;
  readonly attemptId: AttemptId;
  readonly prompt: string;
  /** Its mark, by sign and by name. '' on a Complete/Incomplete quiz. */
  readonly sign: string;
  readonly signName: string;
  readonly result: AnswerResult;
  readonly level: number;
  readonly said: string;
  readonly rightAnswer: string;
  readonly tags: readonly string[];
  /** "2 / 2", a level's name, or To Assess. */
  readonly figure: string;
  readonly isToAssess: boolean;
  readonly isBeforeChange: boolean;
  readonly fix: QuizFixShown | null;
  /** The points only the teacher can give, or this student's own. */
  readonly points: QuizPointsBox | null;
  /** Points of their own can be given: the box Change Points opens. */
  readonly ownPoints: QuizPointsBox | null;
  readonly isChanged: boolean;
  readonly levels: readonly QuizLevelButton[];
  readonly levelSpoken: string;
  readonly descriptor: string;
  readonly over: string;
  readonly note: string;
  readonly isOnlyMe: boolean;
  readonly noteSpoken: string;
  readonly isOut: boolean;
  /** "Doesn’t Count for Kim". '' where it isn't offered. */
  readonly count: string;
}

export interface StudentShown {
  readonly id: StudentId;
  readonly name: string;
  readonly first: string;
  readonly total: string;
  readonly tags: readonly string[];
  readonly canReopen: boolean;
  readonly previous: StudentId | null;
  readonly next: StudentId | null;
  /** After C or I, which mark a Complete/Incomplete quiz. Null where they do nothing. */
  readonly afterMark: StudentId | null;
  readonly lines: readonly QuizGradeLine[];
  readonly score: QuizScoreShown | null;
  /** "Update 2 Levels". '' for none. */
  readonly update: string;
  readonly statuses: readonly QuizChoice[];
  /** The day they write it, "2026-12-09", and the first it can be. '' for none. */
  readonly day: string;
  readonly firstDay: string;
  readonly tries: string;
  readonly tryChoices: readonly QuizChoice[];
  readonly answers: readonly QuizAnswerShown[];
  /** Why there are none. */
  readonly why: string;
  /** The Overall Comment, the Grader's own. */
  readonly comment: string;
  readonly commentHint: string;
}

interface Of {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly quiz: Quiz;
  readonly plan: QuizPlan;
  readonly students: readonly QuizStudent[];
  readonly asked: QuizAsked;
}

function levelLine({ plan, asked }: Of, student: QuizStudent, level: QuizLevel): QuizGradeLine {
  const { id, name, state, saved, suggested, evidence, waitsOn } = level;
  const at = asked.steps.find(each => each.studentId === student.id && each.competencyId === id)?.at;
  const plainStep = stepOf(suggested?.level ?? 0);
  const canStep = !saved && suggested !== null;
  const shown = saved ?? (canStep && at !== undefined ? stepRead(at) : suggested);
  const move = plan.moves.find(each => each.studentId === student.id && each.competencyId === id);
  return {
    id,
    name,
    spoken: `${name} for ${student.name}`,
    buttons: levelButtons(shown?.level ?? 0, saved !== null, shown?.words),
    evidence: state === 'tooFew' ? LABELS.tooFew : evidence,
    assess: state === 'waiting' ? waitsOn : null,
    canStep,
    step: at ?? plainStep,
    isStepped: canStep && at !== undefined,
    plainStep,
    lastStep: LAST_STEP,
    now: move ? `Now ${move.to}` : '',
  };
}

/** Complete has the colour of Proficient, and Incomplete of Emerging. */
function completeLine({ complete }: QuizStudent): readonly QuizGradeLine[] {
  if (!complete) return [];
  const now = complete.saved ?? complete.suggested;
  const state = (is: boolean) => (now === is ? (complete.saved === null ? 'suggested' : 'saved') : 'off');
  const buttons = [
    { level: 3, name: LABELS.complete, state: state(true) },
    { level: 1, name: LABELS.incomplete, state: state(false) },
  ] as const;
  const still = { evidence: '', assess: null, canStep: false, step: 0, isStepped: false, plainStep: 0, lastStep: 0 };
  return [{ id: '', name: LABELS.score, spoken: LABELS.mark, buttons, now: '', ...still }];
}

function scoreOf({ score, name, toAssess }: QuizStudent): QuizScoreShown | null {
  if (!score) return null;
  const shown = score.saved ?? score.suggested;
  return {
    spoken: `${LABELS.score} for ${name}`,
    text: shown?.score ?? '',
    outOf: shown ? `/ ${shown.outOf}` : '',
    percent: shown?.percent ?? '',
    isSaved: score.saved !== null,
    assess: score.saved ? null : toAssess,
  };
}

function figureIn(answer: QuizAnswer, isMarked: boolean): string {
  const { result, points, levelName } = answer.mark;
  if (!isMarked) return '';
  if (result === 'waiting') return LABELS.toAssess;
  if (result === 'level') return levelName;
  return result === 'out' ? '' : points;
}

const tagsIn = (answer: QuizAnswer, isMarked: boolean, back: PointsBack | null): readonly string[] =>
  isMarked
    ? [
        fixWords(answer, back),
        answer.mark.isFullPoints ? LABELS.fullPointsForAll : '',
        answer.mark.result === 'out' ? signOf('out', 0).name : '',
      ].filter(Boolean)
    : [];

/** What the teacher can give it by hand. */
function byHand({ mark, work, number }: QuizAnswer, name: string, isMarked: boolean) {
  const box = pointsBox(`Points for Question ${number}, ${name}`, work.given, work.worth);
  const isLevel = isMarked && work.takes === 'level';
  return {
    points: isMarked && !isLevel && (work.takes === 'points' || work.isChanged) ? box : null,
    ownPoints: isMarked && work.canChange ? box : null,
    isChanged: isMarked && work.isChanged,
    levels: isLevel ? levelButtons(mark.level, true) : [],
    descriptor: (isLevel && work.descriptors[mark.level - 1]) || '',
  };
}

function answerShown({ quiz }: Of, { name, first }: QuizStudent, answer: QuizAnswer): QuizAnswerShown {
  const { id, number, prompt, mark, work, fix } = answer;
  // Nothing is right or wrong on a Complete/Incomplete quiz.
  const isMarked = quiz.scoring !== 'complete';
  const sign = signOf(mark.result, mark.level);
  const names = namesOn(number, name, first);
  const isOut = mark.result === 'out';
  return {
    id,
    number,
    attemptId: work.attemptId,
    prompt,
    sign: isMarked ? sign.sign : '',
    signName: isMarked ? sign.name : '',
    result: mark.result,
    level: mark.level,
    said: saidWords(answer, isMarked),
    rightAnswer: isMarked ? mark.rightAnswer : '',
    tags: tagsIn(answer, isMarked, quiz.pointsBack),
    figure: figureIn(answer, isMarked),
    isToAssess: isMarked && mark.result === 'waiting',
    isBeforeChange: work.isBeforeChange,
    fix: fix && { said: fix.said || LABELS.noAnswer, why: fix.why },
    ...byHand(answer, name, isMarked),
    levelSpoken: names.level,
    over: isMarked ? overWords(answer) : '',
    note: work.note.text,
    isOnlyMe: work.note.onlyMe,
    noteSpoken: names.commentBox,
    isOut,
    count: isMarked && work.canLeaveOut ? names.count(isOut) : '',
  };
}

const laterOn = (student: QuizStudent): boolean => Boolean(student.writesLater) && !student.isSetAside;

function statusesOf(quiz: Quiz, student: QuizStudent): readonly QuizChoice[] {
  const chosen = laterOn(student) ? 'later' : student.status;
  return statusesFor(student, quiz).map(({ id, name }) => ({ id, name, isOn: id === chosen }));
}

function triesIn({ quiz, asked }: Of, student: QuizStudent) {
  const { tries, isSetAside, firstTry } = student;
  const number = asked.tryPicked || firstTry;
  const shown = isSetAside ? undefined : tries.find(each => each.number === number);
  const hasSeveral = tries.length > 1 && shown !== undefined;
  const choice = (each: QuizStudent['tries'][number]) => ({
    id: String(each.number),
    name: tryName(each, quiz.scoring),
    isOn: each.number === number,
  });
  return {
    tries: hasSeveral ? triesWords(student) : '',
    tryChoices: hasSeveral ? tries.map(choice) : [],
    answers: shown?.answers ?? [],
  };
}

export function studentShown(of: Of, student: QuizStudent): StudentShown {
  const { quiz, plan, students } = of;
  const { id, name, first, tries, isSetAside } = student;
  const { previous, next } = besides(students, student);
  const isGraded = tries.length > 0 && !isSetAside;
  // One who never sent it can be given a grade too.
  const canGrade = !isSetAside;
  const { answers, ...several } = triesIn(of, student);
  return {
    id,
    name,
    first,
    total: totalOf(student, quiz.scoring),
    tags: tagsOf(student, quiz.counts, plan),
    canReopen: canReopen(student),
    previous: previous?.id ?? null,
    next: next?.id ?? null,
    afterMark: isGraded && student.complete ? afterMark(students, student).id : null,
    lines: canGrade ? [...student.levels.map(each => levelLine(of, student, each)), ...completeLine(student)] : [],
    score: canGrade ? scoreOf(student) : null,
    update: isGraded ? ownUpdateWords(plan, student, quiz.scoring) : '',
    statuses: statusesOf(quiz, student),
    day: laterOn(student) ? student.laterDay : '',
    firstDay: classToday(of.classId),
    ...several,
    answers: answers.map(each => answerShown(of, student, each)),
    why: whyNoAnswers(student),
    comment: readMark({ classId: of.classId, assessmentId: of.assessmentId, studentId: id }).comment,
    commentHint: `Add an overall comment for ${first}`,
  };
}
