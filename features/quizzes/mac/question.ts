// One question with its answers folded into rows, as the Mac shows it By Question.
import type { AssessmentId, AttemptId, ClassId, PictureId, StudentId } from '../../../data-api/ids.ts';
import type { AnswerResult } from '../../../data-api/quizMarks.ts';
import type { QuizQuestion, QuizRow, RowStudent } from '../../../data-api/quizQuestions.ts';
import { readRowPoints } from '../../../data-api/quizQuestions.ts';
import { signOf } from '../model/answers.ts';
import { plural } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import {
  changeWords,
  fixedPoints,
  mostPickedWords,
  NAMES_SHOWN,
  observationOf,
  observeWords,
  onceWords,
  rightWords,
  rowPointsWords,
  rowWords,
  showWords,
} from '../model/questions.ts';
import type { QuizLevelButton, QuizPointsBox } from './levels.ts';
import { levelButtons, pointsBox } from './levels.ts';

interface QuizPerson {
  readonly id: StudentId;
  readonly name: string;
}

interface QuizCounted {
  readonly words: string;
  readonly stop: string;
}

/** An answer: its mark, its points and who gave it. */
interface QuizRowBase {
  readonly id: string;
  readonly sign: string;
  readonly signName: string;
  readonly result: AnswerResult;
  readonly words: string;
  /** "Changed for This Answer", "Counted As Right". */
  readonly change: string;
  readonly canCount: boolean;
  readonly canGoBack: boolean;
  /** Null where its points can't be changed here. */
  readonly points: QuizPointsBox | null;
  /** "2 / 2", in place of its points. */
  readonly fixed: string;
}

/** One student's own answer, given once. */
export interface QuizOnceShown extends QuizRowBase {
  readonly student: StudentId;
  readonly attemptId: AttemptId;
  /** With the try it is on, where it isn't the one read first. */
  readonly name: string;
  readonly level: number;
  readonly levels: readonly QuizLevelButton[];
  readonly levelSpoken: string;
  readonly descriptor: string;
  readonly note: string;
  readonly isOnlyMe: boolean;
  readonly noteSpoken: string;
}

export interface QuizRowShown extends QuizRowBase {
  readonly count: number;
  /** Of everyone who sent it, from 0 to 1. */
  readonly share: number;
  readonly countSpoken: string;
  /** Up to twelve, and "Show All 14". */
  readonly names: readonly string[];
  readonly allNames: string;
  readonly who: readonly QuizPerson[];
  /** Answers that can be taken out of the key again. */
  readonly counted: readonly QuizCounted[];
  readonly note: string;
  readonly isOnlyMe: boolean;
  readonly noteSpoken: string;
  readonly observe: string;
  /** What the box for an observation starts with, and its button. */
  readonly observation: string;
  readonly observeFor: string;
  readonly record: string;
  /** Wrong answers given once, folded together. */
  readonly others: readonly QuizOnceShown[];
}

export interface QuestionShown {
  readonly id: string;
  readonly number: number;
  readonly prompt: string;
  readonly previous: string;
  readonly next: string;
  readonly passageTitle: string;
  readonly passageText: string;
  readonly picture: PictureId | null;
  /** "7 of 10 right", and how much of all that is. */
  readonly right: string;
  readonly rightShare: number;
  readonly mostPicked: string;
  /** "Dropped for Everyone". '' for nothing done. */
  readonly forEveryone: string;
  readonly canFullPoints: boolean;
  /** What a row's points just did, with an Undo. */
  readonly did: string;
  readonly rows: readonly QuizRowShown[];
  readonly onceTitle: string;
  readonly once: readonly QuizOnceShown[];
}

interface Of {
  readonly question: QuizQuestion;
  readonly title: string;
}

function baseOf({ question }: Of, row: QuizRow, label: string, level = 0): QuizRowBase {
  const { sign, name } = signOf(row.result, level);
  const fixed = fixedPoints(question);
  const hasPoints = !fixed && !question.isByLevel && !row.others.length;
  return {
    id: row.id,
    sign,
    signName: name,
    result: row.result,
    words: rowWords(row),
    change: changeWords(row),
    canCount: row.canCount,
    canGoBack: row.canGoBack,
    points: hasPoints ? pointsBox(label, row.points, question.worth) : null,
    fixed: row.others.length ? '' : fixed,
  };
}

function onceShown(of: Of, row: QuizRow): readonly QuizOnceShown[] {
  const [student] = row.who;
  if (!student) return [];
  const { number, isByLevel, descriptors } = of.question;
  const { id, attemptId, level, otherTry, first, note, hasAnswer }: RowStudent = student;
  const name = otherTry ? `${student.name}, Try ${otherTry}` : student.name;
  const isLevel = isByLevel && hasAnswer && row.result !== 'out';
  return [
    {
      ...baseOf(of, row, `Points for ${name} on Question ${number}`, level),
      student: id,
      attemptId,
      name,
      level,
      levels: isLevel ? levelButtons(level, true) : [],
      levelSpoken: `Level for ${name} on Question ${number}`,
      descriptor: (isLevel && descriptors[level - 1]) || '',
      note: note.text,
      isOnlyMe: note.onlyMe,
      noteSpoken: `Comment for ${first} on Question ${number}`,
    },
  ];
}

function rowShown(of: Of, row: QuizRow): QuizRowShown {
  const { question, title } = of;
  const { who, counted, note, others } = row;
  const count = who.length;
  return {
    ...baseOf(of, row, `${LABELS.pointsForAnswer} on Question ${question.number}`),
    count,
    share: count / (question.answered || 1),
    countSpoken: showWords(row),
    names: who.slice(0, NAMES_SHOWN).map(({ name }) => name),
    allNames: count > NAMES_SHOWN ? `${LABELS.showAll} ${count}` : '',
    who: who.map(({ id, name }) => ({ id, name })),
    counted: counted.map(words => ({ words, stop: `Stop Counting “${words}”` })),
    note: note.text,
    isOnlyMe: note.onlyMe,
    noteSpoken: `Comment for all ${count} who gave this answer`,
    observe: observeWords(count),
    observation: observationOf(question, title, row),
    observeFor: `For the ${plural(count, 'student')} who gave this answer.`,
    record: `Record for ${plural(count, 'Student')}`,
    others: others.flatMap(each => onceShown(of, each)),
  };
}

const DONE = { dropped: LABELS.droppedForAll, fullPoints: LABELS.fullPointsForAll, nothing: '' } as const;

export function questionShown(
  classId: ClassId,
  assessmentId: AssessmentId,
  questions: readonly QuizQuestion[],
  at: number,
  title: string,
): QuestionShown | null {
  const question = questions[at];
  if (!question) return null;
  const { id, number, prompt, passage, picture, assessed, right, forEveryone, isByLevel, rows, once } = question;
  const did = readRowPoints(classId, assessmentId);
  const of = { question, title };
  return {
    id,
    number,
    prompt,
    previous: questions[at - 1]?.id ?? '',
    next: questions[at + 1]?.id ?? '',
    passageTitle: passage?.title ?? '',
    passageText: passage?.text ?? '',
    picture,
    right: rightWords(question),
    rightShare: assessed ? right / assessed : 0,
    mostPicked: mostPickedWords(question),
    forEveryone: DONE[forEveryone],
    canFullPoints: forEveryone === 'nothing' && !isByLevel,
    did: did?.questionId === id ? rowPointsWords(did) : '',
    rows: rows.map(row => rowShown(of, row)),
    onceTitle: onceWords(question),
    once: once.flatMap(row => onceShown(of, row)),
  };
}
