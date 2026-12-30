// A change: one press, however many marks and settings it touches, and the shapes that go to the server and come back.
import type { FieldName, ThingName } from './fields.ts';
import type { AssessmentId, ClassId, FileId, StudentId } from './ids.ts';
import type { Cell } from './work.ts';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json | undefined };

type PartName =
  | 'score'
  | 'status'
  | 'comment'
  | 'note'
  | 'level'
  | 'line'
  | 'beyond'
  | 'own'
  | 'tick'
  | 'separate'
  | 'reading'
  // Of a quiz, and of work sent back for revision: database/tables/110-mark-part.sql says what each is.
  | 'assessed'
  | 'review'
  | 'remark'
  | 'quiz'
  | 'wrote'
  | 'writeOn'
  | 'revision';

/** Which part of a mark, or which field of a thing: its name, and the one row, box or period it is about, or the
    one question of one try. */
export interface PartOf {
  readonly part: PartName | 'cleared' | 'cleared_all' | 'return' | FieldName;
  readonly criterion?: string;
  readonly competency?: string;
  readonly checkbox?: string;
  readonly period?: string;
  readonly try?: string;
  readonly question?: string;
}

/** A part and what is in it. Put null: emptied. */
export interface Held extends PartOf {
  readonly put: Json;
}

export interface MarkEdit extends Held {
  readonly student: StudentId;
  readonly work: AssessmentId;
}

/** One field of a class, a category, a competency: `fields.ts` has them all. */
export interface ThingEdit extends Held {
  readonly thing: ThingName;
  readonly id: string;
}

export type Edit = MarkEdit | ThingEdit;

/** One part a change touched, with what the teacher saw there before and after it. Undo goes back by it. */
export interface Touched {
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
  /** Refused, it stays on the device for the teacher to deal with. */
  readonly staysIfRefused?: true;
  /** Whose work it hands in, and for what. Its edits say only which hand-in when it adds to one. */
  readonly handsIn?: Cell;
  /** Refused changes whose pages this one has now. They leave the device in the one step that keeps this one: later, an
      app closed in between would offer them again. Earlier, it would lose them. */
  readonly inPlaceOf?: { readonly changes: readonly string[]; readonly files: readonly FileId[] };
}

/** A change the server would not take, and why. */
export interface Refusal {
  readonly change: Change;
  readonly why: string;
}

interface Returned {
  readonly given?: readonly Held[];
  readonly before?: readonly Held[];
  readonly returnedAt?: string;
  readonly updatedAt?: string;
  readonly seenAt?: string;
  readonly takenBackAt?: string;
  /** The Note for the Report `given` goes with. It stays as it was while a returned grade is being changed. */
  readonly note?: string;
}

/** One student's mark on one assessment, as kept: its parts by key, and what the student has been given. A thing is kept
    the same way, each field a part. */
export interface MarkState {
  readonly parts: Readonly<Record<string, Held>>;
  readonly returned: Returned;
  /** On work with no date: the day a grade was first given on it, which it counts from. */
  readonly firstDay?: string;
}

interface Ask {
  readonly device: string;
  readonly classId: ClassId;
  /** The number this device holds the class at. Null: it holds nothing. */
  readonly since: number | null;
  readonly changes: readonly { id: string; age: number; undoes?: string; edits: readonly Edit[] }[];
}

/** A thing as the server holds it, whole: what it leaves out is empty. */
export interface ThingRow {
  readonly thing: ThingName;
  readonly id: string;
  readonly goneAt?: string;
  /** By the server's clock, for a class or a piece of work. */
  readonly madeAt?: string;
  readonly fields: Readonly<Partial<Record<FieldName, Json>>>;
}

/** A class this person has a place in, and what they may do there. */
export interface ClassRow extends ThingRow {
  readonly role: 'owner' | 'edit' | 'view';
}

type Outcome =
  | { readonly id: string; readonly is: 'done'; readonly passedOver: readonly Json[] }
  | { readonly id: string; readonly is: 'refused'; readonly why: string };

export interface Answer {
  readonly number: number;
  readonly whole: boolean;
  readonly outcomes: readonly Outcome[];
  readonly things: readonly ThingRow[];
  readonly marks: readonly {
    student: StudentId;
    work: AssessmentId;
    firstDay?: string;
    parts: readonly (PartOf & { put?: Json })[];
  }[];
  readonly returns: readonly (Returned & { student: StudentId; work: AssessmentId })[];
}

/** The server, wherever it is. Throws whenever there is no answer, whatever the reason; the change then waits. */
export interface Server {
  exchange(ask: Ask): Promise<Answer>;
  /** Every class this person has a place in, deleted ones too. */
  classes(): Promise<readonly ClassRow[]>;
}

export const markKey = ({ student, work }: { student: StudentId; work: AssessmentId }): string => `${student}/${work}`;

/** What an edit is about: a mark, or a thing. */
export const placeKey = (edit: Edit): string => ('thing' in edit ? `${edit.thing}/${edit.id}` : markKey(edit));

export const partKey = ({ part, criterion, competency, checkbox, period, try: of, question }: PartOf): string =>
  `${part}/${criterion ?? competency ?? checkbox ?? period ?? (question ? `${of}:${question}` : '')}`;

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

/** Whether the server was there and couldn't do what it was asked: the database's errors have a code, and no internet has none. */
export const wasAnswered = (failure: unknown): failure is { readonly code: unknown } =>
  typeof failure === 'object' && failure !== null && 'code' in failure && Boolean(failure.code);
