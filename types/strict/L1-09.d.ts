/** Shapes shared by batch L1-09 (the student page and a few shared files). */

/** One level of a rubric row's whole-row view (SvRow.whole). */
export type SvWhole = NonNullable<SvRow['whole']>[number];

/** A rubric row that has its whole-row view (every level named): what the whole-row cards need. */
export type SvWholeRow = SvRow & { whole: SvWhole[] };

/** A mark on a page of the student's work (the contract's five kinds), as s/work-marks.ts reads it. */
export interface WorkMark {
  type: string;
  color?: string;
  x?: unknown;
  y?: unknown;
  text?: unknown;
  points?: unknown;
}

/** What WritingDrafts.fetch answers with: the draft (or the writing returned) for a piece. */
export interface WritingFetched {
  doc: import('./L0-04.js').WritingDoc;
  rev: number;
  fromSent?: boolean;
  comments?: unknown[];
  savedAt?: string;
}

/** The run in progress that shared/transcribe.ts talks to its worker through. */
export interface TranscribeRun {
  worker: Worker;
  wait: { resolve: (value: unknown) => void; reject: (reason: unknown) => void; id?: unknown } | null;
  cancelled: boolean;
  downloading: boolean;
  title?: string;
  progress: (p: Record<string, unknown>) => void;
}

/** A message to the transcribing worker. */
export interface TranscribeMsg {
  type: string;
  id?: number;
  [field: string]: unknown;
}

/** The object form of a stored answer's value_json (levels and why, for a Core Competency reflection; a grid's statements). */
export interface SvJsonObject {
  levels?: Record<string, number | string>;
  why?: Record<string, string> | string;
  [key: string]: unknown;
}

/** One answer, as shared/student-voice.ts reads it: value_num, value_text, value_json. */
export interface SvAnswer {
  num?: number | null;
  text?: string | null;
  json?: string[] | SvJsonObject | null;
}

/** One submission of a questionnaire by one student (list_course_responses). */
export interface SvResponse {
  id?: string;
  submitted_at?: string;
  via?: string;
  answers?: Record<string, SvAnswer>;
}

/** { questionnaire id: { enrollment id: [response] } } */
export type SvResponsesByQ = Record<string, Record<string, SvResponse[]>>;

/** A question as a submission carries it: stored questions always have an id. */
export type SvQuestion = RfQuestion & { id: string };

/** One question of a submission with the answer to it (null when skipped). */
export interface SvEntryItem {
  q: SvQuestion;
  v: SvAnswer | null;
}

/** One student's submission with every question in order (StudentVoice.entries). */
export interface SvEntry {
  qid: string;
  rid?: string;
  kind: string;
  title?: string;
  theme?: string;
  report_period?: number | null;
  period: number | null;
  at?: string;
  items: SvEntryItem[];
}

/** A Core Competency as the student answered it for one reporting period (StudentVoice.coreSelf). */
export interface SvCoreSelf {
  level: number | null;
  text: string;
  goal: string;
  at?: string;
  fromStudent: boolean;
}

/** A page of a handout in a carousel (s/page-carousel.ts slidesOf). */
export interface CarSlide {
  rid: string;
  title: string;
  page: number;
  of: number;
  at: number;
}

/** Where a carousel gets its pictures (the student page's s/handouts.ts; the preview's teacher/preview-student.ts). */
export interface CarSource {
  known(rid: string | null, i: number): string;
  load(piece: string | null, rid: string | null, i: number, again?: boolean): Promise<string> | string;
}

/** A carousel's element: an HTMLElement whose lookups come back as elements, not plain Elements. */
export type CarEl = Omit<HTMLElement, 'querySelector' | 'querySelectorAll'> & {
  querySelector(selectors: string): HTMLElement | null;
  querySelectorAll(selectors: string): NodeListOf<HTMLElement>;
};

/** What a wired carousel fetches as it comes near, or into view. */
export interface CarWired {
  near: () => void;
  look: () => void;
}

/** A part of a slip: its title and how many questions it asks (s/student.ts slipParts). */
export interface SlipPart {
  title: string;
  count?: number;
  questions?: Array<{ teacher_only?: boolean }>;
}

/** What s/student.ts slipParts reads: the server's parts, or the preview before the check. */
export interface SlipData {
  parts?: SlipPart[];
  preview?: SlipPart[];
}

/** A screen file's hand-over to StudentPage.addScreens (s/app.ts, assignments.js, questionnaire.js and the rest). Methods, so a file's own narrower parameter types are accepted. */
export interface StudentScreenFile {
  file?: string;
  render?: Record<string, { bivarianceHack(state: StudentPageState): string }['bivarianceHack']>;
  click?(act: string | undefined, el: HTMLElement): void;
  input?(el: HTMLElement | null | undefined): void;
  change?(el: HTMLElement | null | undefined): void;
  submit?(name: string | null, form: HTMLElement): void;
  start?(hash: string): boolean | void;
  share(S: StudentPageState, root: HTMLElement): void;
  drawn?(root: HTMLElement, S: StudentPageState): void;
  card?(code: string): Promise<boolean | string>;
  refused?(res: StudentRouteReply): unknown;
  test?: Record<string, unknown>;
}

/** A screen file that takes a typed or scanned code (s/app.ts). */
export type CardScreenFile = StudentScreenFile & {
  card(code: string): Promise<boolean | string>;
  refused(res: StudentRouteReply): unknown;
};

/** What a student card hands verifyIdentity: its own asking and its own next step. */
export interface CardCheck {
  send(ident: Record<string, string | null>): Promise<StudentRouteReply>;
  ok(reply: StudentRouteReply): unknown;
  messageScreen: string;
  message?(reply: StudentRouteReply): string;
  stops(reply: StudentRouteReply): boolean;
}

/** What the page's scroll list needs to know of the state (s/student.ts listScroll). */
export interface ListState {
  feedback: string;
  work: string;
  handout: string;
  card: string;
  tab: string;
  segment: string;
  bulletinFile?: unknown;
}

/** Where the list was, and whether something was open over it. */
export interface ListMark {
  over: boolean;
  y: number;
  tab: string;
  segment: string;
}

/** An event's target, as the student page's handlers read it: an element whose lookups come back as elements. */
export type EvTarget = Omit<HTMLElement, 'querySelector' | 'querySelectorAll' | 'closest' | 'parentNode'> & {
  parentNode: { querySelector(selectors: string): HTMLElement | null };
  querySelector(selectors: string): HTMLElement | null;
  querySelectorAll(selectors: string): NodeListOf<HTMLElement>;
  closest(selectors: string): HTMLElement | null;
};
