import { createContext, use } from 'react';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { Added, Told } from '../model/act.ts';
import type { BankPart } from '../model/bank.ts';
import type { Desk } from '../model/desk.ts';
import type { Sheet } from '../model/lines.ts';
import type { BoxKey } from '../model/parts.ts';

/** What the parts of the page share: the comment, and what is lit in both of its places. */
export interface Writing {
  readonly desk: Desk;
  readonly sheet: Sheet;
  /** Says what a press did, or rings the sentence it put in. */
  readonly tell: (answer: Added) => void;
  /** The same, with what to do once it can't be taken back any more. */
  readonly say: (told: Told & { readonly end?: () => void }) => void;
  /** The id of the sentence just put in. */
  readonly added: string;
  /** The key of the sentence under the pointer or the keyboard. */
  readonly lit: string;
  readonly light: (key: string) => void;
  /** The box the teacher is in, whose sentences are coloured in the comment. */
  readonly picked: BoxKey | null;
  /** `step`: the Required part a sentence is wanted for. */
  readonly openBank: (part: BankPart, step?: string) => void;
  readonly openGrader: (piece: AssessmentId, opener: HTMLElement) => void;
  /** Offers a sentence of the comment to My Bank, by its place. */
  readonly addToBank: (at: number) => void;
  readonly studentName: string;
}

export const WritingContext = createContext<Writing | null>(null);

export function useWriting(): Writing {
  const writing = use(WritingContext);
  if (!writing) throw new Error('This is drawn only in Write Comments.');
  return writing;
}
