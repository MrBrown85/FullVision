// One quiz's answers in one answer for the Mac: its bar, who or what is down the left, and what is open beside them. Every
// word is the page's own rules' (../model), and every grade the door's.
import { readGivenTo } from '../../../data-api/blocks.ts';
import { readToReturn } from '../../../data-api/returns.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { LONGEST_NOTE } from '../../../data-api/quizGrading.ts';
import type { LastConfirm, QuizPlan, QuizStep } from '../../../data-api/quizConfirm.ts';
import { readLastConfirm, readQuizPlan, stepKeys } from '../../../data-api/quizConfirm.ts';
import { readQuizQuestions } from '../../../data-api/quizQuestions.ts';
import type { QuizAnswersCame } from '../../../data-api/quizLoads.ts';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import { readQuiz } from '../../../data-api/quizzes.ts';
import { readShowLists } from '../../../data-api/showLists.ts';
import { readStudents } from '../../../data-api/students.ts';
import { confirmedWords, returnAsk, updateWords, waitWords } from '../model/asks.ts';
import type { OnlyStudents, QuizFigure, QuizView } from '../model/card.ts';
import {
  changedOnly,
  figureOf,
  lineOf,
  noticeOf,
  openAt,
  plural,
  quizShowAt,
  sentWords,
  shownOnly,
  viewAt,
  viewsOf,
} from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { questionFigure } from '../model/questions.ts';
import type { QuestionShown } from './question.ts';
import { questionShown } from './question.ts';
import type { StudentShown } from './student.ts';
import { studentShown } from './student.ts';
import type { LevelsTable } from './table.ts';
import { levelsTable } from './table.ts';

/** What the page is on. */
export interface QuizAsked {
  readonly view: QuizView;
  /** Null for the first who sent it. */
  readonly student: StudentId | null;
  /** The try picked to read. 0 for the one that counts. */
  readonly tryPicked: number;
  /** Lists only those whose grade has changed, or who sent fixes. */
  readonly onlyChanged: boolean;
  /** Lists only those the Assignments page's Show means: submitted, toGrade or notIn. '' for everyone. */
  readonly show: string;
  /** Those it has meant since the page opened: grading one takes nobody off the list. */
  readonly held: readonly StudentId[];
  /** Levels moved from their suggestion, and not confirmed. */
  readonly steps: readonly QuizStep[];
}

/** A student or a question down the left. */
interface QuizPick {
  readonly id: string;
  /** "Question 3", for a question. '' for a student. */
  readonly over: string;
  readonly name: string;
  readonly figure: string;
  /** The figure asks for something, so it stands out. */
  readonly isChip: boolean;
}

interface QuizWay {
  /** missing, excused, off or open, then the student. */
  readonly id: string;
  readonly name: string;
}

interface QuizBarShown {
  /** "Answers Wait for Kim and Lee". '' for nobody. */
  readonly waits: string;
  readonly ways: readonly QuizWay[];
  /** What Confirm or an update did, while it can be taken back. */
  readonly did: string;
  /** Each of these is '' where there is nothing for it to do. */
  readonly update: string;
  readonly returns: boolean;
  readonly confirm: string;
  /** "Return 3 Graded": the drafts waiting on this quiz. */
  readonly giveBack: string;
  readonly canShowAnswers: boolean;
}

interface QuizViewChoice {
  readonly id: QuizView;
  readonly name: string;
}

export interface QuizPage {
  readonly title: string;
  /** "18 of 27 sent · 1 short answer to assess" */
  readonly sent: string;
  readonly view: QuizView;
  readonly views: readonly QuizViewChoice[];
  readonly bar: QuizBarShown;
  readonly picks: readonly QuizPick[];
  /** "3 Changed Students", or To Grade, while only those are listed. */
  readonly only: string;
  /** What `held` is to be the next time it asks. */
  readonly held: readonly StudentId[];
  readonly student: StudentShown | null;
  /** By Question, every question on one page. */
  readonly questions: readonly QuestionShown[];
  readonly table: LevelsTable | null;
  /** The most letters a comment holds. */
  readonly longestNote: number;
}

const pickOf = (id: string, over: string, name: string, { words, isChip }: QuizFigure): QuizPick => ({
  id,
  over,
  name,
  figure: words,
  isChip,
});

const waysFor = ({ id, first, tries }: QuizStudent): readonly QuizWay[] => [
  tries.length
    ? { id: `open|${id}`, name: `Show ${first}’s Answers` }
    : { id: `missing|${id}`, name: `Mark ${first} Missing` },
  { id: `excused|${id}`, name: `Excuse ${first}` },
  { id: `off|${id}`, name: `Take ${first}’s Day Off` },
];

/** The drafts waiting to go back, where the class holds its grades. */
export function toGiveBack(classId: ClassId, assessmentId: AssessmentId, holds: boolean) {
  const waiting = holds ? readToReturn(classId, assessmentId, readGivenTo(classId, assessmentId)) : null;
  return waiting && returnAsk(waiting);
}

function barOf(quiz: Quiz, plan: QuizPlan, last: LastConfirm | null, giveBack: string): QuizBarShown {
  const who = quiz.waitsFor.flatMap(id => quiz.students.find(student => student.id === id) ?? []);
  return {
    waits: who.length ? waitWords(who.map(({ first }) => first)) : '',
    ways: who.flatMap(waysFor),
    did: last ? confirmedWords(last, quiz.scoring) : '',
    update: updateWords(plan, quiz.scoring),
    returns: plan.returning > 0,
    confirm: plan.confirm ? `Confirm ${plural(plan.confirm.students, 'Student')}` : '',
    giveBack,
    canShowAnswers: quiz.canShowAnswers,
  };
}

/** What each way of grading has down the left, and beside it. */
type Beside = Pick<QuizPage, 'picks' | 'only' | 'student' | 'questions' | 'table'>;
const NOTHING: Beside = { picks: [], only: '', student: null, questions: [], table: null };

/** The students Show means now, with those it has meant before. */
function heldBy(classId: ClassId, assessmentId: AssessmentId, { show, held }: QuizAsked): readonly StudentId[] {
  const by = quizShowAt(show);
  if (!by) return [];
  const everyone = readStudents(classId, 'lastName').map(({ id }) => id);
  return [...new Set([...held, ...(readShowLists(classId, everyone)[assessmentId]?.[by] ?? [])])];
}

interface Listed {
  readonly assessmentId: AssessmentId;
  readonly quiz: Quiz;
  readonly plan: QuizPlan;
  /** Null for the whole class. */
  readonly only: OnlyStudents | null;
}

function byStudent(classId: ClassId, { assessmentId, quiz, plan, only }: Listed, asked: QuizAsked): Beside {
  const students = only?.students ?? quiz.students;
  const open = openAt(students, asked.student);
  return {
    ...NOTHING,
    picks: students.map(each => pickOf(each.id, '', each.name, figureOf(each, quiz.scoring))),
    only: only?.words ?? '',
    student: open && studentShown({ classId, assessmentId, quiz, plan, students, asked }, open),
  };
}

const isShown = (question: QuestionShown | null): question is QuestionShown => question !== null;

function byQuestion(classId: ClassId, assessmentId: AssessmentId): Beside {
  const questions = readQuizQuestions(classId, assessmentId);
  const title = readQuizTitle(classId, assessmentId);
  return {
    ...NOTHING,
    picks: questions.map(each => pickOf(each.id, `Question ${each.number}`, each.prompt, questionFigure(each))),
    questions: questions.map((_, at) => questionShown(classId, assessmentId, questions, at, title)).filter(isShown),
  };
}

/** Null until the answers are here. */
export function readQuizPage(classId: ClassId, assessmentId: AssessmentId, asked: QuizAsked): QuizPage | null {
  const quiz = readQuiz(classId, assessmentId);
  const plan = readQuizPlan(classId, assessmentId, stepKeys(asked.steps));
  if (!quiz || !plan) return null;
  const held = heldBy(classId, assessmentId, asked);
  const only = asked.onlyChanged
    ? changedOnly(quiz.students, plan)
    : shownOnly(quiz.students, quizShowAt(asked.show), held);
  const listed = { assessmentId, quiz, plan, only };
  const view = viewAt(asked.view, quiz.scoring);
  const beside = {
    student: () => byStudent(classId, listed, asked),
    question: () => byQuestion(classId, assessmentId),
    competency: () => ({
      ...NOTHING,
      only: only?.words ?? '',
      table: levelsTable(quiz, only?.students ?? quiz.students, asked.steps),
    }),
  }[view]();
  return {
    title: readQuizTitle(classId, assessmentId),
    sent: sentWords(quiz),
    view,
    views: viewsOf(quiz.scoring).map(({ id, name }) => ({ id, name })),
    bar: barOf(
      quiz,
      plan,
      readLastConfirm(classId, assessmentId),
      toGiveBack(classId, assessmentId, plan.holds)?.yes ?? '',
    ),
    ...beside,
    held,
    longestNote: LONGEST_NOTE,
  };
}

export const readQuizTitle = (classId: ClassId, assessmentId: AssessmentId): string =>
  readAssessment(classId, assessmentId)?.title ?? LABELS.quiz;

interface QuizNotice {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

/** Why there is nothing to read, or why what shows may be old. Null when all is well. */
export const quizNotice = (came: QuizAnswersCame): QuizNotice | null => noticeOf(came);

interface QuizCardLine {
  /** "18 Answered · Confirm Levels" */
  readonly words: string;
  readonly onlyChanged: boolean;
}

/** On the quizzes' cards on Assignments, all in one answer. None for work that has no quiz, or until its answers are here. */
export function readQuizLines(classId: ClassId, ids: readonly AssessmentId[]): Record<AssessmentId, QuizCardLine> {
  const lines = ids.map(id => {
    const [quiz, plan] = [readQuiz(classId, id), readQuizPlan(classId, id, [])];
    return [id, quiz && plan && lineOf(quiz, plan)] as const;
  });
  return Object.fromEntries(lines.flatMap(([id, line]) => (line ? [[id, line]] : [])));
}
