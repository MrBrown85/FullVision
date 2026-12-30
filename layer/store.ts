// Where a device keeps a teacher's classes and the changes waiting to be sent. One store for each account, so on a
// shared computer nobody's changes are sent under another's name.
import type { ClassId, FileId } from './ids.ts';
import type { Change, ClassRow, MarkState, Refusal } from './change.ts';

export interface KeptClass {
  readonly number: number | null;
  readonly marks: Readonly<Record<string, MarkState>>;
  /** Oldest first. */
  readonly waiting: readonly Change[];
  /** Those refused that stay until they are dealt with, oldest first. */
  readonly refused: readonly Refusal[];
}

/** What an answer changes, written all at once: were the change to come off first, its old value would show between. */
export interface Landing {
  readonly classId: ClassId;
  readonly number: number;
  /** The marks to write. */
  readonly marks: Readonly<Record<string, MarkState>>;
  /** Drop every other mark of the class. */
  readonly whole: boolean;
  /** The changes answered for. */
  readonly answered: readonly string[];
  /** Those of them to keep. */
  readonly refused: readonly Refusal[];
}

/** A file the server hasn't said it has. */
export interface KeptFile {
  readonly id: FileId;
  readonly classId: ClassId;
  readonly data: Blob;
  readonly small: Blob | null;
}

export interface Store {
  /** This device's own id for this account, the same every time. */
  readonly device: string;
  load(classId: ClassId): Promise<KeptClass>;
  /** Only what is needed to send: a year's marks stay where they are. */
  glance(classId: ClassId): Promise<Pick<KeptClass, 'number' | 'waiting'>>;
  /** Safe from the moment it is asked, though the app closes at once. Settles once it is written with the rest, in the
      order asked, and what it is in place of is gone in that same step; rejects when the device has no room. */
  add(change: Change): Promise<void>;
  land(landing: Landing): Promise<void>;
  /** The changes, by their ids, that were refused and are dealt with. */
  dropRefused(classId: ClassId, ids: readonly string[]): Promise<void>;
  /** How many still stay, in every class, open or not. */
  countRefused(): Promise<number>;
  /** The server's list of this account's classes, as it last was. */
  classes(): Promise<readonly ClassRow[]>;
  keepClasses(rows: readonly ClassRow[]): Promise<void>;
  /** The classes with something waiting, open or not. */
  classesWaiting(): Promise<readonly ClassId[]>;
  /** Those this device has taken from the server, whether or not `classes` has heard of them yet. */
  classesHeld(): Promise<readonly ClassId[]>;
  /** Rejects when the device has no room. */
  keepFiles(files: readonly KeptFile[]): Promise<void>;
  /** Every file kept here. */
  files(): Promise<readonly Pick<KeptFile, 'id' | 'classId'>[]>;
  file(id: FileId): Promise<KeptFile | null>;
  dropFile(id: FileId): Promise<void>;
  /** Hears when another tab changed what is kept of a class. Answers with what stops it. */
  onOtherTab(hear: (classId: ClassId) => void): () => void;
  /** Runs it as the only sender on this device: another tab's turn waits. */
  asOnlySender<T>(send: () => Promise<T>): Promise<T>;
}
