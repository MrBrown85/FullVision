// Shapes shared by the files of strict-labels batch L2-24. Types only: nothing here runs.

import type { WcFact, WcLine, WcMine } from './L0-08.js';
import type { WcBoxesEnv, WcFactDrawn, WcWay } from './L1-17.js';

/** The part of the main file's handover that report-wc-class.js reads (teacher/report-questionnaire.ts through the host). */
export interface WcClassRq {
  cid(): string;
  courseName(cid: string): string;
  habitsOf(cid: string, st: FvStudent, f: CbFacts): Record<string, number>;
  supportMenu(): boolean;
  supportMenuHtml(cid: string, st: FvStudent, f: CbFacts, choice: unknown): string;
  langMenu(): boolean;
  langMenuHtml(cid: string, st: FvStudent, f: CbFacts, choice: unknown): string;
  first(st: FvStudent): string;
  lineEdit(): string | null;
  sharedStepHtml(cid: string): string;
  ctx(cid: string, st: FvStudent, f: CbFacts): CbCtx;
  previewSteps(cid: string, st: FvStudent, f: CbFacts): Record<string, string>;
  meetingRowAt(rows: QnRow[], path: string): number;
  requiredRowHtml(
    cid: string,
    st: FvStudent,
    f: CbFacts,
    part: Record<string, unknown>,
    path: string,
    at: number,
    extra: string,
  ): string;
}

/** What report-wc-class.js draws a fact row from. */
export type WcClassFact = WcFact;
export type WcClassLine = (x: WcMine) => WcLine;

/** The page's state that ReportWcEnv reads (ReportWc's `ui`). */
export interface WcEnvUi {
  ways: number | null;
  q: string;
  piecesAll: boolean;
  seeMissing: boolean;
  open: Record<string, boolean>;
}

/** A claim the comment makes about a row, as the env counts them. */
export interface WcEnvClaim {
  row: number;
}

/** The env ReportWcEnv.make builds: what the boxes read, and what the page asks of it. */
export interface WcEnv extends WcBoxesEnv {
  student: FvStudent;
  ctx: CbCtx;
  claims: (WcEnvClaim & QnClaim)[];
  lastIds: string[];
  dupe(ri: number): number;
  justAdded(row: QnRow): boolean;
  habitValue(key: string): number;
  habitRatings: Record<string, number>;
  habitsText: string;
  waysFor(ri: number): WcWay[];
  ctxForRow(row: QnRow): CbCtx;
}

/** One habit's switch ("In the Comment") as ReportWcHabits.state reads it from the comment's rows. */
export interface WcHabitSwitch {
  on: boolean;
  locked: boolean;
  disabled: boolean;
  held: number[];
}

/** A Work Habits fact row: the fact with its switch and the rows it covers. */
export interface WcHabitFact extends WcFactDrawn {
  sw: WcHabitSwitch;
  cover?: string[];
}

/** What the Students list keeps of one class's selection and open panel (teacher/student-page-students.ts). */
export interface SpsState {
  picked: Record<string, boolean>;
  open: string | null;
  fresh: boolean;
  looking: boolean;
  asked: number | false;
}

/** One student's options as the Students list reads them. */
export interface SpsOptions {
  grade: string;
  paused: boolean;
  paused_at: string | null;
}

/** One piece of a student's work sent (a row of getCourseSubmissions().submissions). */
export interface SpsSubmission {
  enrollment_id: string;
  assessment_id: string;
  version?: number | string;
  is_late?: boolean;
  [field: string]: unknown;
}

/** What one student has done, as factsOf counts it. */
export interface SpsFacts {
  returned: number;
  opened: number;
  notOpened: { title: string; back: string | null }[];
  sent: number;
  late: number;
  questions: FvQuestionRow[];
  reflections: { of: number; answered: number } | null;
}

/** What the Students list knows of one student's card (the panel's `card`). */
export interface SpsCard {
  card?: { id: string; last_opened_at?: string | null; locked_at?: string | null } | null;
  cardText?: string;
  status?: string;
  until?: string;
  off?: boolean;
}

/** A filter this file adds to the Students list. */
export interface SpsFilter {
  value: string;
  label: string;
  tone: string;
  empty: string;
  shows(card: unknown, student: FvStudent, facts: SpsFacts | undefined): boolean;
}

/** One change of the options: the grade's setting, or the page paused. */
export type SpsChange = { show_overall_grade: string } | { paused: boolean };
