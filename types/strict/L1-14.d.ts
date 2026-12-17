/* Shapes shared by teacher/cm-grading-bars.ts, cm-reflect-answers.js and cm-relink.js. */

/** One row of a points-to-proficiency scale: from this % up, this level. */
export interface PtsBoundary {
  min: number;
  proficiency: number;
}

/** A points-to-proficiency scale as the class saves it (or DEFAULT_GRADING_SCALE). */
export interface PtsScale {
  boundaries?: PtsBoundary[];
  percents?: Record<number, number>;
  labels?: unknown;
}

/** A pointer or key event whose target is known to be an element. */
export type PointerEv = PointerEvent & { target: HTMLElement };
export type KeyEv = KeyboardEvent & { target: HTMLElement };

/** One old course the crosswalk says the bank dropped or renamed. */
export interface CrosswalkCourse {
  name?: string;
  now?: string;
  dropped?: boolean;
  decided?: boolean;
  successors: string[];
}

/** One old competency (its code and wording) with the new bank ids that replace it. */
export interface CrosswalkRow {
  code: string;
  raw: string;
  to: string[];
  kind?: string;
}

/** curriculum_crosswalk.json, as Re-link reads it. */
export interface Crosswalk {
  courses: Record<string, CrosswalkCourse>;
  pairs: Record<string, CrosswalkRow[]>;
}

/* ── teacher/cm-reflect-answers.ts: a reflection, its answers, and what the Summary counts ── */

/** What a question's options hold, by kind. */
export interface RaOptions {
  labels?: string[];
  choices?: string[];
  statements?: string[];
  steps?: string[];
  levels?: number | string;
  high?: string;
  low?: string;
  subtitle?: string;
}

/** One question of a reflection. */
export interface RaQuestion {
  id: string;
  kind?: string;
  prompt?: string;
  options?: RaOptions;
  core_ids?: string[];
  archived?: boolean;
  teacher_only?: boolean;
}

/** A reflection (a questionnaire) as Questionnaires.list gives it. */
export interface RaForm {
  id: string;
  title?: string;
  parent_id?: string | null;
  closes_on?: string | null;
  questions?: RaQuestion[];
}

/** value_json: an object for a scale or a core question; Array.isArray narrows it where the answer is a list of strings. */
export interface RaJson {
  why?: string | Record<string, string>;
  levels?: Record<string, number>;
  [field: string]: unknown;
}

/** One student's answer to one question. */
export interface RaValue {
  text?: string | null;
  num?: number | null;
  json?: RaJson | null;
}

/** One student's response to a reflection. */
export interface RaResponse {
  answers?: Record<string, RaValue>;
  submitted_at?: string;
}

/** One student's answer to one question, with who and when. */
export interface RaRow {
  sid: string;
  v: RaValue | null;
  at?: string;
}

export interface RaBar {
  label: string;
  n: number;
  sids: string[];
  other?: boolean;
}

export interface RaTextItem {
  sid: string;
  at?: string;
  text: string;
}

export interface RaOther {
  sid: string;
  text: string;
  at?: string;
}

export interface RaRanked {
  label: string;
  avg: number | null;
  first: number;
  firstSids: string[];
  i: number;
}

export interface RaCell {
  n: number;
  sids: string[];
}

export interface RaGrid {
  type: 'grid';
  statements: string[];
  columns: string[];
  cells: RaCell[][];
  max: number;
}

export interface RaCore {
  id: string;
  name: string;
  bars: RaBar[];
  why: RaTextItem[];
}

/** What summarise() counts for one question. */
export type RaSummary =
  | { type: 'section' }
  | { type: 'list'; items: RaTextItem[] }
  | { type: 'bars'; bars: RaBar[]; other?: RaOther[]; why?: RaTextItem[] }
  | { type: 'ranking'; rows: RaRanked[] }
  | RaGrid
  | { type: 'core'; comps: RaCore[] };

/** A question with its answers and counts. */
export interface RaItem {
  q: RaQuestion;
  num: number | null;
  rows: RaRow[];
  sum: RaSummary;
}

/** Everything both views draw (model()). */
export interface RaModel {
  cid: string;
  q: RaForm;
  forms: Array<{ form: RaForm; items: RaItem[]; removed: RaItem[] }>;
  students: FvStudent[];
  byId: Record<string, FvStudent>;
  answered: string[];
  missing: FvStudent[];
  resp: Record<string, Record<string, RaResponse>>;
}
