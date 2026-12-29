// What a student was asked to do again on one piece of work: a part of their mark, so there is only ever one.
import type { Held, Json, MarkState } from './change.ts';
import { number, list, text, whole, words } from './reads.ts';

export interface Revision {
  readonly whatToFix: string;
  /** YYYY-MM-DD. */
  readonly reviseBy: string | null;
  /** The rubric rows to look at again. */
  readonly criteria: readonly string[];
  /** The version they were asked about. What comes in after it is the revision. */
  readonly version: number;
  /** What they had been given then, to set beside the new grade. */
  readonly first: Json;
  /** It came in and was returned. */
  readonly isDone: boolean;
}

/** Null: never asked, or cancelled. */
export function revisionIn({ parts }: MarkState): Revision | null {
  const put = whole(parts['revision/']?.put);
  return (
    put && {
      whatToFix: text(put.whatToFix),
      reviseBy: words(put.reviseBy),
      criteria: list(put.criteria),
      version: number(put.version),
      first: put.first ?? null,
      isDone: put.isDone === true,
    }
  );
}

/** What they had been given when they were asked. */
export const copyIn = ({ first }: Pick<Revision, 'first'>): readonly Held[] =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a copy of a mark, as a Return keeps one
  Array.isArray(first) ? (first as unknown as readonly Held[]) : [];
