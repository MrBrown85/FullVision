/// <reference path="../types/comment-bank-shapes.d.ts" />
/// <reference path="../types/batch17-shapes.d.ts" />
/* comment-source.ts: what the comment engine (shared/comment-bank-engine.ts) and My Bank (shared/comment-personal.ts) ask of a
   class. With none given they read today's data layer themselves. The new data layer gives one (data-api/commentSource.ts), so
   the wording is one engine on either. */

/** What the gradebook has for one student's comment, as of the report's end and in the grades a report shows. */
export interface CbRead {
  comps: CbComp[];
  work: CbWork[];
  record: CbFacts['record'];
  /** The work labelled Missing. */
  notIn: { title?: string; d: string }[];
  missingOutsideTerm: number;
  pieces: CbPiece[];
  termPieces: CbPiece[];
  lastReport: CbFacts['lastReport'];
  entries: unknown[];
  confidence: CbFacts['confidence'];
  /** Out of 4. 0 for none. */
  overall: number;
  /** The course grade as it is shown: "B" and 82. Null for none, and in a Proficiency class. */
  letter: { letter: string; percent: number } | null;
  basis: string;
  ieDeadline: string;
  /** Of the work the class has marks on: how much this student has a mark on, and all of it. */
  marked: { mine: number; all: number };
  /** The competency that changed most. */
  defaultFocusId: string | null;
  focusId: string | null;
  bestPickId: string | null;
  strengthPickId: string | null;
  attendance: CbAttendance;
  habits: Record<string, number>;
  classStart: string;
  termStart: string;
}

/** A class as its comments read it. */
export interface CbClass {
  name: string;
  mode: string;
  gradeLevel: string;
  /** The curriculum course it teaches first, "HIS12". */
  subject: string;
  lateWorkPolicy: string;
  /** Its report settings' own part for comments. */
  settings: Record<string, unknown>;
}

export interface CommentSource {
  read(cid: string, student: FvStudent, termId: string): CbRead;
  course(cid: string): CbClass;
  /** Every piece given out. */
  pieces(cid: string): { id: string; title: string; hasPoints: boolean }[];
  terms(cid: string): { starts_on: string; ends_on: string }[];
  today(cid: string): string;
  /** A level as the class reads one: "3.0 · 80%". */
  mark(cid: string, value: number): string;
  classmates(cid: string): CpStudent[];
  /** The sentences the teacher keeps. */
  ownSentences(): CpKept[];
  /** The ones offered to them from a report's approved comments, and their answers. */
  sheetState(cid: string, termId: string): CpState;
}

/** The same of the old data layer, which shared/comment-today.ts puts here as it loads. Nothing live loads it: its grades are
    shared/calc.ts's. */
export interface TodaysClass {
  read(cid: string, student: FvStudent, termId: string): CbRead;
  compsOf(cid: string, student: FvStudent): CbComp[];
  mode(cid: string): string;
  mark(cid: string, value: number): string;
  termId(): string;
}
const _today: { asked: TodaysClass | null } = { asked: null };
export function giveTodaysClass(asked: TodaysClass): void {
  _today.asked = asked;
}
export function todaysClass(): TodaysClass {
  if (!_today.asked) throw new Error('No class was given to the comments, and shared/comment-today.ts is not loaded.');
  return _today.asked;
}

const _given: { source: CommentSource | null } = { source: null };
export function giveCommentSource(source: CommentSource): void {
  _given.source = source;
}
export function commentSource(): CommentSource | null {
  return _given.source;
}
