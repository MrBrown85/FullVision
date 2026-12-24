// What the student said about the feedback, over the cards: their question and its answer, their plan, and what went well.
// And the teacher's Note for the Report, under them.
import type { ClassId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Reflection } from '../../../data-api/reflection.ts';
import { keepReflection, readReportNote, sendAnswer, setReportNote } from '../../../data-api/reflection.ts';
import { typeNote } from '../../../data-api/typed.ts';
import type { GraderTold } from './act.ts';
import { refusedOf } from './act.ts';
import { LABELS } from './labels.ts';

/** Someone's words, and who says them. */
interface ReflectionLine {
  /** "Leo asks:". '' where the words are the page's own. */
  readonly by: string;
  readonly words: string;
}

export interface GraderReflection {
  /** Whose it is, and who an answer goes to: in a group, one member. */
  readonly cell: Cell;
  readonly id: string;
  /** "Leo’s Reflection". */
  readonly title: string;
  /** "Nov 4, the day after you returned it". */
  readonly when: string;
  readonly isUnsure: boolean;
  /** "Not sure about the feedback". */
  readonly sense: string;
  readonly lines: readonly ReflectionLine[];
  /** A box for an answer. Null when none waits. */
  readonly answer: AnswerBox | null;
  /** Save as Observation: '' where there is nothing to keep. */
  readonly keeps: string;
  readonly isKept: boolean;
}

interface AnswerBox {
  readonly label: string;
  /** "Only Leo sees your answer." */
  readonly who: string;
}

function whenOf({ day, daysAfter }: Reflection): string {
  if (daysAfter === null) return day;
  if (daysAfter === 0) return `${day}, the day you returned it`;
  return daysAfter === 1 ? `${day}, the day after you returned it` : `${day}, ${daysAfter} days after you returned it`;
}

function linesOf(said: Reflection, name: string): readonly ReflectionLine[] {
  const { answer, followUpAnswer } = said;
  return [
    { by: `${name} asks:`, words: said.makesSense ? '' : said.question },
    { by: `${name}’s plan:`, words: said.plan },
    { by: 'What went well:', words: said.wentWell },
    { by: `You answered ${answer?.day ?? ''}:`, words: answer?.words ?? '' },
    { by: '', words: said.makesSenseNow ? `${name} says it makes sense now.` : '' },
    { by: `${name} is still not sure and asks:`, words: said.followUp },
    { by: `You answered ${followUpAnswer?.day ?? ''}:`, words: followUpAnswer?.words ?? '' },
  ].filter(({ words }) => words);
}

export function reflectionOf(cell: Cell, said: Reflection | null, name: string): GraderReflection | null {
  if (!said) return null;
  return {
    cell,
    id: said.id,
    title: `${name}’s Reflection`,
    when: whenOf(said),
    isUnsure: !said.makesSense,
    sense: said.makesSense ? 'The feedback makes sense' : 'Not sure about the feedback',
    lines: linesOf(said, name),
    answer: said.isWaiting ? { label: `Your answer to ${name}`, who: `Only ${name} sees your answer.` } : null,
    keeps: !said.plan && !said.wentWell ? '' : said.isKept ? LABELS.savedObservation : LABELS.saveObservation,
    isKept: said.isKept,
  };
}

const ANSWERS = {
  answered: '',
  invalid: 'Write an answer first.',
  already_answered: 'This was answered already. The answer is shown.',
  not_found: 'This reflection is no longer here.',
  not_available: 'Answers can’t be sent from this class.',
  failed: 'The answer couldn’t be sent. Try again.',
} as const;

/** Send Answer. '' once it has gone, or what to say: the words are kept then. */
export async function answerSent(
  classId: ClassId,
  reflectionId: string,
  answer: string,
  send: typeof sendAnswer = sendAnswer,
): Promise<string> {
  return answer.trim() ? ANSWERS[await send(classId, reflectionId, answer)] : ANSWERS.invalid;
}

/** Save as Observation. '' once it is, or what to say. */
export const reflectionKept = (cell: Cell, keep: typeof keepReflection = keepReflection): string =>
  keep(cell) ? '' : 'The observation couldn’t be kept on this computer. Try again.';

/** Saves the Note for the Report, when it is left. */
export function reportNoteLeft(
  cell: Cell,
  text: string,
  door = { readReportNote, setReportNote, typeNote },
): GraderTold | null {
  const note = text.trim();
  const saved = door.readReportNote(cell.classId, cell.studentId, cell.assessmentId);
  if (!saved || saved.isOff || note === saved.text) return null;
  return refusedOf(door.typeNote(cell, () => door.setReportNote(cell, note)));
}
