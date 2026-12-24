// The Reflect tab in one answer for the Mac, and what each press on a card saves.
import { readOtherClasses } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { readCheckIn, readCores, readReflections, removeQuestion, turnOn } from '../../../data-api/reflections.ts';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { todayFor } from '../../../data-api/termDates.ts';
import type { ReflectCard } from '../model/reflect.ts';
import { closingProblem, copiedSaid, kindSaid, notAnsweredSaid, reflectCards } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';

interface NamedCore {
  readonly id: string;
  readonly name: string;
}
interface ReadyLine {
  readonly id: string;
  readonly number: number;
  readonly kind: string;
  readonly words: string;
  /** Its choices, or that only the teacher sees the answer. */
  readonly under: string;
  /** It asks about Core Competencies: these, and the ones it could. */
  readonly isAboutCores: boolean;
  readonly cores: readonly NamedCore[];
  readonly others: readonly NamedCore[];
}
interface ReflectLine {
  readonly key: string;
  readonly title: string;
  readonly about: string;
  readonly isOn: boolean;
  readonly canTurn: boolean;
  readonly needsGrade: boolean;
  /** '' until the class has it. */
  readonly id: string;
  readonly isOwn: boolean;
  readonly isClosed: boolean;
  readonly stateWords: string;
  readonly untilWords: string;
  readonly closes: string;
  readonly hasAnswers: boolean;
  /** "12 of 27" */
  readonly answered: string;
  /** 0 to 1. */
  readonly share: number;
  readonly notAnswered: string;
  readonly questions: readonly ReflectQuestion[];
  readonly ready: readonly ReadyLine[];
  /** A report's reflection has a Goal Check-In, and words for families. */
  readonly hasCheckIn: boolean;
  readonly isCheckInOn: boolean;
  readonly checkInAsks: string;
  readonly familyWords: string;
}
interface ReflectOther {
  readonly id: ClassId;
  readonly name: string;
}
interface ReflectTabNow {
  readonly cards: readonly ReflectLine[];
  readonly others: readonly ReflectOther[];
}

function readyLine(question: ReflectQuestion, at: number): ReadyLine {
  const { id, kind, words, labels, choices, cores, isPrivate } = question;
  const all = readCores();
  const isAboutCores = kind === 'scale4';
  const list = kind === 'short_set' ? labels : choices;
  return {
    id,
    number: at + 1,
    kind: kindSaid(question),
    words,
    under: isAboutCores ? '' : list.join(' · ') || (isPrivate ? REFLECT_LABELS.onlyYou : ''),
    isAboutCores,
    cores: isAboutCores ? all.filter(core => cores.includes(core.id)) : [],
    others: isAboutCores ? all.filter(core => !cores.includes(core.id)) : [],
  };
}

const BLANK = {
  id: '',
  isOwn: false,
  isClosed: false,
  stateWords: '',
  untilWords: '',
  closes: '',
  hasAnswers: false,
  answered: '',
  share: 0,
  notAnswered: '',
  questions: [],
  ready: [],
  hasCheckIn: false,
  isCheckInOn: false,
  checkInAsks: '',
  familyWords: '',
};

function ofReflection(classId: ClassId, reflection: Reflection) {
  const { id, kind, state, stateWords, untilWords, closes, hasAnswers, answered, questions, checkIn } = reflection;
  const students = readPageStudents(classId);
  const asks = checkIn?.questions ?? readCheckIn()?.questions ?? [];
  return {
    id,
    isOwn: kind === 'custom',
    isClosed: state === 'closed',
    stateWords,
    untilWords,
    closes,
    hasAnswers,
    answered: `${answered.length} of ${students.length}`,
    share: students.length ? answered.length / students.length : 0,
    notAnswered: notAnsweredSaid(reflection, students),
    questions,
    ready: kind === 'custom' ? [] : questions.map(readyLine),
    hasCheckIn: kind === 'core_reflection',
    isCheckInOn: checkIn !== null && checkIn.state !== 'off',
    checkInAsks: asks.map(({ words }) => words).join(' · '),
    familyWords: reflection.familyWords,
  };
}

const cardsOf = (classId: ClassId, grade: number | null): readonly ReflectCard[] =>
  reflectCards(classId, readReflections(classId) ?? [], grade);

/** Null until the class's reflections are read. `grade` is the one picked for a class with no single one. */
export function readReflectTab(classId: ClassId, grade: number | null): ReflectTabNow | null {
  if (!readReflections(classId)) return null;
  return {
    others: readOtherClasses(classId).map(({ id, name }) => ({ id, name })),
    cards: cardsOf(classId, grade).map(({ key, title, about, isOn, turnOn: ready, reflection }) => ({
      ...BLANK,
      ...(reflection && ofReflection(classId, reflection)),
      key,
      title,
      about,
      isOn,
      canTurn: ready !== null,
      needsGrade: !about,
    })),
  };
}

/** False when it couldn't be turned on. */
export async function turnOnReflection(classId: ClassId, key: string, grade: number | null): Promise<boolean> {
  const ready = cardsOf(classId, grade).find(card => card.key === key)?.turnOn;
  return ready ? turnOn(classId, ready) : false;
}

export const closingWrong = (classId: ClassId, day: string): string => closingProblem(day, todayFor(classId));
export const copiedReflectionSaid = (className: string): string => copiedSaid(className);

let putBack: (() => void) | null = null;
/** Taken out at once. `questionPutBack` is its Undo. */
export function questionTakenOut(classId: ClassId, id: string, questionId: string): void {
  putBack = removeQuestion(classId, id, questionId);
}
export function questionPutBack(): void {
  putBack?.();
  putBack = null;
}
