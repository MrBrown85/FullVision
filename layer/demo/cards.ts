// Student Cards in Demo Mode, as the database keeps them (database/functions/card.sql). A card there opens nothing, so its
// code is only ever made to be shown, and is not kept.
import type { Json } from '../change.ts';
import type { StudentId } from '../ids.ts';

export type CardPress =
  | { readonly made: readonly { readonly id: string; readonly student: StudentId; readonly worksUntil: string }[] }
  | { readonly printed: readonly string[] }
  | { readonly unlocked: readonly string[] };

interface Card {
  readonly id: string;
  readonly seq: number;
  readonly madeAt: string;
  readonly printedAt: string | null;
  readonly worksUntil: string;
}

export class DemoCards {
  /** The one each student has now. */
  readonly #cards = new Map<StudentId, Card>();

  /** The card a student has, by its id, and how many they have had. */
  of = (student: StudentId): Pick<Card, 'id' | 'seq'> | undefined => this.#cards.get(student);

  press(press: CardPress, at: number): void {
    const now = new Date(at).toISOString();
    if ('made' in press)
      for (const { id, student, worksUntil } of press.made) {
        const seq = (this.#cards.get(student)?.seq ?? 0) + 1;
        this.#cards.set(student, { id, seq, madeAt: now, printedAt: null, worksUntil });
      }
    if ('printed' in press)
      for (const [student, card] of this.#cards)
        if (press.printed.includes(card.id)) this.#cards.set(student, { ...card, printedAt: now });
  }

  /** Those of these students, in their order. */
  list = (students: readonly StudentId[]): readonly Readonly<Record<string, Json>>[] =>
    students.flatMap(student => {
      const card = this.#cards.get(student);
      const never = { openedAt: null, lockedAt: null, wrongTries: 0, wrongThisWeek: 0, needsNew: false };
      return card ? [{ ...card, student, ...never }] : [];
    });
}
