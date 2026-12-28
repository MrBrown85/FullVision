// What Demo Mode's server answers beside `exchange`: what the database's other functions do.
import type { Held, Json, Server, ThingRow } from '../change.ts';
import type { FileDoor } from '../files.ts';
import type { AssessmentId, BulletinId, ClassId, PrintedId, StudentId } from '../ids.ts';
import type { DemoReaders, studentReads } from './notes.ts';

export interface StudentHas {
  readonly given: Json | readonly Held[];
  readonly before: Json | readonly Held[];
  readonly returnedAt: string | null;
  readonly updatedAt: string | null;
  readonly marks: readonly { readonly id: string; readonly handin: Json; readonly file: Json; readonly put: Json }[];
  readonly revision: Json;
}

export interface DemoServer extends Server {
  /** A student has seen a bulletin, and may have left a reaction. */
  see(classId: ClassId, seen: { bulletin: BulletinId; student: StudentId; reaction: string | null }): void;
  readers(classId: ClassId, bulletins: readonly BulletinId[]): Promise<ReturnType<DemoReaders['all']>>;
  /** How many observations in these classes began with each starter. */
  starterUses(classIds: readonly ClassId[]): Readonly<Record<string, number>>;
  /** What a student's page may read that isn't their marks. */
  studentReads(classId: ClassId, student: StudentId): ReturnType<typeof studentReads>;
  readonly door: FileDoor;
  /** A stored file. */
  stored(name: string): Promise<Blob | undefined>;
  /** The pages of what was printed, by their ids. */
  pages(classId: ClassId, ids: readonly PrintedId[]): Promise<Readonly<Record<string, string>>>;
  /** Puts in what a student sends. */
  take(classId: ClassId, rows: readonly ThingRow[]): void;
  /** What a student may see of the marking of one piece of their work. */
  studentHas(classId: ClassId, student: StudentId, work: AssessmentId): StudentHas;
}
