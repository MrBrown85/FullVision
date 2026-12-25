// What a press on the Mac's Assignments page comes to: a question to answer first, words with a way back, or a place to
// go. The web page holds the question and goes on by itself; the Mac asks again with `isSure`.
import type { AssessmentId, ChangeId } from '../../../data-api/ids.ts';
import type { Told } from '../model/told.ts';

interface Question {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  readonly isDanger: boolean;
}

export interface WorkTold {
  readonly words: string;
  /** In milliseconds. */
  readonly lasts: number;
  /** What its Undo takes back. Null for no Undo. */
  readonly change: ChangeId | null;
  /** A block's Return, which goes once the message does. */
  readonly isReturn: boolean;
}

export interface WorkAnswer {
  /** Asked before anything is done. */
  readonly question: Question | null;
  readonly told: WorkTold | null;
  /** A card to open: a copy just made, or one graded another way. */
  readonly opens: AssessmentId | null;
}

export const toldOf = (told: Told | null): WorkTold | null =>
  told && { words: told.words, lasts: told.lasts, change: told.change, isReturn: told.isReturn ?? false };

const NOTHING: WorkAnswer = { question: null, told: null, opens: null };

export const said = (told: Told | null): WorkAnswer => ({ ...NOTHING, told: toldOf(told) });
export const opens = (id: AssessmentId | null): WorkAnswer => ({ ...NOTHING, opens: id });

type Asked = Omit<Question, 'isDanger'> & { readonly isDanger?: boolean };

/** Goes ahead when there is nothing to ask, or it was answered Yes. With no yes there is nothing to do, and the box only
 * says so. */
export function askedFirst(question: Asked | null, isSure: boolean, go: () => WorkAnswer): WorkAnswer {
  if (question?.yes === '' && isSure) return NOTHING;
  if (!question || isSure) return go();
  const { title, message, yes, isDanger = false } = question;
  return { ...NOTHING, question: { title, message, yes: yes || 'OK', isDanger } };
}
