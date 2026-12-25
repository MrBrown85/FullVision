// Typing a name on a piece of the scan: who the letters could be, and what Return and Tab do with them.
import { plainName } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { namedWords } from './match.ts';
import type { PageStudent } from './where.ts';
import { withClass } from './where.ts';

export interface NameOffer {
  readonly studentId: StudentId;
  readonly name: string;
  /** With the class, when there are two. */
  readonly words: string;
  /** "· on piece 5", '' for none. */
  readonly on: string;
}

const MOST_OFFERS = 6;
const tidy = (text: string): string => plainName(text).replace(/\s+/g, ' ').trim();

/** How well the letters fit: the whole name's start, the first name's, the last name's. Null when they don't. */
function fitOf({ name, shortName }: PageStudent, letters: string): number | null {
  const whole = tidy(name);
  if (whole.startsWith(letters)) return 0;
  if (tidy(shortName).startsWith(letters)) return 1;
  return whole.split(/[\s-]+/).some(part => part.startsWith(letters)) ? 2 : null;
}

/** First, last, full or preferred name. Those on another piece already come last. `used`: the piece each is on. */
export function namesFor(
  students: readonly PageStudent[],
  typed: string,
  used: ReadonlyMap<StudentId, number>,
): readonly NameOffer[] {
  const letters = tidy(typed);
  if (!letters) return [];
  return students
    .flatMap(student => {
      const fit = fitOf(student, letters);
      const on = used.get(student.studentId);
      return fit === null ? [] : [{ student, fit, on }];
    })
    .sort((a, b) => Number(a.on !== undefined) - Number(b.on !== undefined) || a.fit - b.fit)
    .slice(0, MOST_OFFERS)
    .map(({ student, on }) => ({
      studentId: student.studentId,
      name: student.name,
      words: withClass(student),
      on: on === undefined ? '' : `· on piece ${on + 1}`,
    }));
}

/** What a key does with the letters typed. */
export interface Took {
  /** Undefined leaves the piece as it is, null makes it nobody's. */
  readonly studentId: StudentId | null | undefined;
  /** The letters fit two of the same name, and neither is taken. */
  readonly said: string;
}

const LEAVE: Took = { studentId: undefined, said: '' };

/** Return takes the one lit, never one of two with that very name unless the arrows chose it. An emptied box is nobody. */
export function returnTakes(
  offers: readonly NameOffer[],
  { lit, isPicked, typed }: { readonly lit: number; readonly isPicked: boolean; readonly typed: string },
): Took {
  const offer = offers[lit];
  if (!offer) return typed.trim() ? LEAVE : { studentId: null, said: '' };
  const same = offers.filter(({ name }) => tidy(name) === tidy(offer.name)).length;
  if (same < 2 || isPicked) return { studentId: offer.studentId, said: '' };
  return { studentId: undefined, said: `${namedWords(same, offer.name)} Choose one with the arrow keys.` };
}

/** Tab takes a student only when the letters fit nobody else. */
export function tabTakes(students: readonly PageStudent[], typed: string): Took {
  if (!typed.trim()) return { studentId: null, said: '' };
  const letters = tidy(typed);
  const [only, ...others] = students.filter(student => fitOf(student, letters) !== null);
  return only && !others.length ? { studentId: only.studentId, said: '' } : LEAVE;
}

/** Who the letters could be on one piece, those on another piece last. */
export function offersOn(
  pieces: readonly { readonly at: number; readonly studentId: StudentId | null }[],
  students: readonly PageStudent[],
  at: number,
  letters: string,
): readonly NameOffer[] {
  const others = pieces.filter(piece => piece.at !== at);
  const used = new Map(others.flatMap(piece => (piece.studentId ? [[piece.studentId, piece.at] as const] : [])));
  return namesFor(students, letters, used);
}
