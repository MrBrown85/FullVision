// A change: one press, however many marks it touches, and the shapes that go to the server and come back.
import type { AssessmentId, ClassId, StudentId } from './ids.ts';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json | undefined };

type PartName =
  'score' | 'status' | 'comment' | 'note' | 'level' | 'line' | 'beyond' | 'own' | 'tick' | 'separate' | 'reading';

/** Which part of a mark: its name, and the one row, box or period it is about. */
export interface PartOf {
  readonly part: PartName | 'cleared' | 'cleared_all' | 'return';
  readonly criterion?: string;
  readonly competency?: string;
  readonly checkbox?: string;
  readonly period?: string;
}

/** A part and what is in it. Put null: emptied. */
export interface Held extends PartOf {
  readonly put: Json;
}

export interface Edit extends Held {
  readonly student: StudentId;
  readonly work: AssessmentId;
}

/** One part a change touched, with what the teacher saw there before and after it. Undo goes back by it. */
interface Touched {
  readonly edit: Edit;
  readonly was: Json;
}

export interface Change {
  readonly id: string;
  readonly classId: ClassId;
  /** This device's clock when it was made. Only ever compared with the same clock. */
  readonly madeAt: number;
  readonly undoes?: string;
  readonly edits: readonly Edit[];
  /** What it does to the screen until the server answers. For an Undo, the values it goes back to. */
  readonly shows: readonly Edit[];
  readonly touched: readonly Touched[];
}

interface Returned {
  readonly given?: readonly Held[];
  readonly before?: readonly Held[];
  readonly returnedAt?: string;
  readonly updatedAt?: string;
  readonly seenAt?: string;
  readonly takenBackAt?: string;
}

/** One student's mark on one assessment, as kept: its parts by key, and what the student has been given. */
export interface MarkState {
  readonly parts: Readonly<Record<string, Held>>;
  readonly returned: Returned;
}

interface Ask {
  readonly device: string;
  readonly classId: ClassId;
  /** The number this device holds the class at. Null: it holds nothing. */
  readonly since: number | null;
  readonly changes: readonly { id: string; age: number; undoes?: string; edits: readonly Edit[] }[];
}

type Outcome =
  | { readonly id: string; readonly is: 'done'; readonly passedOver: readonly Json[] }
  | { readonly id: string; readonly is: 'refused'; readonly why: string };

export interface Answer {
  readonly number: number;
  readonly whole: boolean;
  readonly outcomes: readonly Outcome[];
  readonly marks: readonly { student: StudentId; work: AssessmentId; parts: readonly (PartOf & { put?: Json })[] }[];
  readonly returns: readonly (Returned & { student: StudentId; work: AssessmentId })[];
}

/** The server, wherever it is. Throws whenever there is no answer, whatever the reason; the change then waits. */
export interface Server {
  exchange(ask: Ask): Promise<Answer>;
}

export const markKey = ({ student, work }: { student: StudentId; work: AssessmentId }): string => `${student}/${work}`;

export const partKey = ({ part, criterion, competency, checkbox, period }: PartOf): string =>
  `${part}/${criterion ?? competency ?? checkbox ?? period ?? ''}`;

const filled = (value: object): readonly [string, Json][] =>
  Object.entries(value).filter(([, each]) => (each ?? null) !== null);

/** The same value, in whatever order its fields come and with its empty ones left out: so the database hands it back. */
export function isSame(a: Json | undefined, b: Json | undefined): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return (a ?? null) === (b ?? null);
  const [mine, theirs] = [filled(a), filled(b)];
  return mine.length === theirs.length && mine.every(([key, value]) => isSame(value, Object.fromEntries(theirs)[key]));
}

/** Whether two lots of parts hold the same. */
export const isAlike = (some: readonly Held[], others: readonly Held[]): boolean =>
  some.length === others.length &&
  some.every(held => isSame(held.put, others.find(other => partKey(other) === partKey(held))?.put));
