// What teacher/add-work-split.ts, assessment-copy.js, cm-reflect-builder.js and cm-questionnaires.js hold, for the type check.
// Types only: nothing here runs.

/* ── Split the Scan (teacher/add-work-split.ts) ── */

/** A page PhotoShrink made from the scan, renamed page-1.jpg … as it is read. */
interface AwsPage {
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  name?: string;
  blurry?: boolean;
  sharpness?: number | null;
}

/** A page in the model: its number in the scan, and whether it is blank, kept and a cut. */
interface AwsSlot {
  no: number;
  page: AwsPage;
  blank: boolean;
  kept: boolean;
  cut: boolean;
}

/** A piece of the scan: the run of kept pages from one cut to the next, and who it is named for. */
interface AwsPiece {
  at: number;
  from: number;
  to: number;
  first: number;
  last: number;
  nos: number[];
  all: number[];
  sid: string;
  typed: boolean;
  spans: number[][];
  sticker: { sid?: string; why?: string; code?: string; also: number[] } | null;
  bySticker: boolean;
  clash: number;
  clashFrom: number[];
  wrong: { no: number; pos: number; sid: string } | null;
  pending: boolean;
}

/** The counts the side panel shows. */
interface AwsCounts {
  pages: number;
  blank: number;
  left: number;
  kept: number;
  pieces: number;
  named: number;
  unnamed: number;
  twice: number;
}

/** What Match the Named Pieces hands to the class page: one student's pages, renamed by their place in the piece. */
interface AwsHanded {
  sid: string;
  from: string;
  pages: AwsPage[];
}

/** The model (shared/add-work-split-model.ts): only what the screen file calls. page() is null for a number not in the scan; the callers here ask for numbers that are. */
interface AwsModel {
  pages(): AwsSlot[];
  page(no: number): AwsSlot | null;
  out(p: AwsSlot): boolean;
  pieces(): AwsPiece[];
  per(): number;
  leaveOut(): boolean;
  order(): string;
  listFits(): boolean;
  students(): number;
  setPer(n: number): void;
  more(at: number): boolean;
  fewer(at: number): boolean;
  keep(no: number, on: boolean): boolean;
  setLeaveOut(on: boolean): void;
  setOrder(order: string | null): void;
  name(at: number, sid: string | null): boolean;
  setPage(no: number, page: AwsPage): boolean;
  twice(): Record<string, number[]>;
  counts(): AwsCounts;
  canMatch(): boolean;
  take(): AwsHanded[];
  line(): string;
}

/** A picture held for a page: the page it was made from and its address. */
interface AwsHeld {
  page: AwsPage;
  url: string;
}

/* ── One assessment in several classes (teacher/assessment-copy.ts) ── */

/* ── Reflections: the builder and the Reflect tab (teacher/cm-reflect-builder.ts, cm-questionnaires.js) ── */

/** What a question asks for beyond its words; each kind reads the ones it takes. */
interface RfOptions {
  required?: boolean;
  subtitle?: string;
  long?: boolean;
  choices?: string[];
  multiple?: boolean;
  other?: boolean;
  dropdown?: boolean;
  shuffle?: boolean;
  levels?: number;
  low?: string;
  high?: string;
  statements?: string[];
  labels?: string[];
}

/** A question as a questionnaire keeps it (the data contract in docs/plans/reflect-plan.md). */
interface RfQuestion {
  id?: string;
  kind: string;
  prompt?: string;
  options?: RfOptions;
  core_ids?: string[];
  repeated_key?: string | null;
  teacher_only?: boolean;
  archived?: boolean;
  prompt_translations?: Record<string, string>;
}

/** A questionnaire (shared/questionnaires.ts): About Me, a reporting period's reflection, its Goal Check-In, or one a teacher built. */
interface RfQuestionnaire {
  id: string;
  kind: string;
  title?: string;
  theme?: string;
  parent_id?: string | null;
  template_id?: string;
  report_period?: number | null;
  opens_on?: string | null;
  closes_on?: string | null;
  is_on?: boolean;
  answered?: string[];
  questions?: RfQuestion[];
  myed_comment?: string;
  created_at?: string;
}
