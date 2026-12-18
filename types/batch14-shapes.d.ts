// What teacher/add-work-split.ts, assessment-copy.js, cm-reflect-builder.js and cm-questionnaires.js hold, for the type check.
// Types only: nothing here runs.

/* ── Split the Scan (teacher/add-work-split.ts) ── */

/** What the split page asks of a file: a PDF by its type or its name. */
interface AwsFileLike {
  type?: string;
  name?: string;
}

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

/** pdf.js's document as the split page uses it (PhotoReaders.openPdf). */
interface AwsPdfDoc {
  pages: number;
  page(n: number): Promise<unknown>;
  close?(): void;
}

/** One page after reading: the page, its sharpness, and whether it looks blank. */
interface AwsRead {
  page: AwsPage;
  sharpness: number | null;
  blank: boolean;
}

/** What reading the scan answers. */
type AwsReadReply = { ok: true; pages: AwsRead[] } | { ok: false; said: string };

/** What reading the scan may be given: a progress line, whether the page is still open, and a test's own seams. */
interface AwsReadOpts {
  alive?: () => boolean;
  onProgress?: (p: { page: number; pages: number; step: 'read' | 'blank' }) => void;
  openPdf?: (blob: Blob, o?: unknown) => Promise<AwsPdfDoc>;
  shrink?: (file: unknown, opts?: unknown) => Promise<any>; // any: a test seam; PhotoShrink.prepare's answer is read by the caller (teacher/add-work-split.ts)
  measure?: (page: AwsPage) => Promise<number | null>;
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

/** The model (teacher/add-work-split-model.ts): only what the screen file calls. page() is null for a number not in the scan; the callers here ask for numbers that are. */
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

/** One choice in the name box's list: a student, and the piece they are already on. */
interface AwsOption {
  sid: string;
  on?: number;
}

/** The name box's open list: the piece, the letters typed, the choice on, and whether the arrows picked it. */
interface AwsCombo {
  at: number;
  text: string;
  active: number;
  opts?: AwsOption[];
  picked?: boolean;
}

/** A picture held for a page: the page it was made from and its address. */
interface AwsHeld {
  page: AwsPage;
  url: string;
}

/** The open page's state. m is null before the scan is read and after the page closes. */
interface AwsState {
  cid: string;
  aid: string;
  a: FvAssessment;
  list: FvStudent[];
  byId: Record<string, FvStudent>;
  subs: Record<string, boolean>;
  phase: 'reading' | 'refused' | 'split';
  step: string;
  read: number;
  total: number;
  said: string;
  m: AwsModel;
  thumbs: Record<string, AwsHeld>;
  crops: Record<string, AwsHeld>;
  cropFailed: Record<string, AwsPage>;
  cropping: boolean;
  turning: Record<string, boolean>;
  combo: AwsCombo | null;
  headNote: string;
  overlay: HTMLElement;
  opener: HTMLElement | null;
  onPieces: ((pieces: AwsHanded[]) => void) | null;
  onClose: (() => void) | null;
  label: ((sid: string) => string) | null;
  noListOrder: boolean;
  cids: string[] | null;
}

/** What drawing the page again may be told. */
interface AwsDrawOpts {
  focus?: string | null;
  glide?: boolean;
  fallback?: string;
}

/** What the touches' files may use of the page. */
interface AwsCtx {
  state(): AwsState | null;
  draw(o?: AwsDrawOpts): void;
  busy(): boolean;
  full(s: AwsState, sid: string): string;
  call(s: AwsState, sid: string): string;
}

/** What opening the page may be given. */
interface AwsOpenOpts {
  list?: FvStudent[];
  had?: (sid: string) => boolean;
  label?: (sid: string) => string;
  onPieces?: (pieces: AwsHanded[]) => void;
  onClose?: () => void;
  noListOrder?: boolean;
  cids?: string[];
}

/* ── One assessment in several classes (teacher/assessment-copy.ts) ── */

/** A class in a list of chips: its id and name. */
interface AcRow {
  id: string;
  name: string;
}

/** A module (a unit of the course), as the class keeps it. */
interface AcModule {
  id: string;
  name?: string;
}

/** A competency read for matching by name: its id, short label, full text and the section it sits in. */
interface AcTagInfo {
  id: string;
  label: string;
  text: string;
  section: string;
}

/** A class's competencies by id and by name (short label, then full text). */
interface AcTagIndex {
  byId: Record<string, AcTagInfo>;
  byKey: Record<string, AcTagInfo[]>;
}

/** Where a copy's category comes from: the match by name, and what the teacher may choose. */
interface AcCategoryPlan {
  id: string | null;
  srcName: string | undefined;
  options: { id: string; name?: string }[];
  needsChoice: boolean;
  required: boolean;
}

/** What happens to the rubric: matched by name, copied into the other class, or none. */
type AcRubricPlan =
  { mode: 'match'; id: string; name?: string } | { mode: 'copy'; source: FvRubric; name?: string } | { mode: 'none' };

/** The dates one class's copy gets. */
interface AcDates {
  dateAssigned?: string;
  dueDate?: string;
}

/** What copying a quiz answers (shared/data-quizzes.ts copy). */
interface AcQuizReply {
  copied: boolean;
  unmatched: number;
  notOffered: boolean;
}

/** What copying one assessment into one class would do. Nothing is saved. heading and source are set when several are added into one class; dates by copyToClasses; quiz once the copy is saved. */
interface AcPlan {
  srcCid: string;
  dstCid: string;
  dstName: string;
  notes: string[];
  needsReview: boolean;
  category: AcCategoryPlan;
  tagIds: string[];
  droppedTags: string[];
  rubric: AcRubricPlan;
  moduleId: string | null;
  quiz?: Promise<AcQuizReply | null> | null;
  dates?: AcDates;
  heading?: string;
  source?: FvAssessment;
}

/** The other class's copy of an assessment: where it is and what the class is called. */
interface AcCopyRef {
  cid: string;
  assessmentId: string;
  className: string;
}

/** An assessment's fields as words that mean the same thing in any class. */
interface AcView {
  title: string;
  description: string;
  dateAssigned: string;
  dueDate: string;
  scoreMode: string;
  maxPoints: number;
  weight: number;
  studentsSeeFactored: boolean;
  evidenceType: string;
  category: string;
  rubric: string;
  module: string;
  tags: string;
}

/** What a linked edit does to one copy. */
interface AcLinkedPlan {
  patch: Partial<FvAssessment>;
  skipped: string[];
  changed: boolean;
}

/** What the copy dialog is given. */
interface AcDialogOpts {
  title: string;
  html: string;
  okLabel?: string;
  cancelLabel?: string;
  onOk?: (root: HTMLElement) => boolean | void;
  onCancel?: () => void;
  onOpen?: (root: HTMLElement) => void;
}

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

/** A question card of the builder's draft. Any of its lists or words is reached by name (sqBField, sqBToggle, sqBOptAdd). */
interface RfCard {
  k: string;
  id?: string;
  savedId?: string;
  savedKind?: string;
  kind: string;
  prompt: string;
  subtitle: string | null;
  required: boolean;
  choices: string[];
  multiple: boolean;
  other: boolean;
  dropdown: boolean;
  shuffle: boolean;
  long: boolean;
  levels: number;
  low: string;
  high: string;
  statements: string[];
  columns: string[];
}

/** One step on the draft's Undo list: the cards, the open card, and what was done. */
interface RfUndo {
  qs: RfCard[];
  active: number;
  label: string;
}

/** The open draft of the builder. Any of its words is reached by name (_set). */
interface RfDraft {
  cid: string;
  qid: string | null;
  title: string;
  description: string;
  closes: string;
  savedCloses: string;
  questions: RfCard[];
  active: number;
  menu: number;
  past: RfUndo[];
  showErrors: boolean;
  msg: string;
  saving: boolean;
  base: string;
  wasOn: boolean;
  answered: boolean;
}

/** What stops a save, in words beside the problem. */
interface RfErrors {
  q: Record<string, string>;
  title?: string;
  none?: string;
  closes?: string;
}

/** A heading with the questions under it (end exclusive), or the questions before the first heading. */
interface RfBlock {
  start: number;
  end: number;
  head: boolean;
}

/** An item of a card's ⋯ menu: an action, a sub-heading, or null for a rule. */
type RfMoreItem = {
  label?: string;
  action?: string;
  off?: boolean;
  danger?: boolean;
  data?: Record<string, number | string>;
  sub?: string;
} | null;

/** How a card kind's lists grow: the card's list, its least, and the limit's name in MAX. */
interface RfListSpec {
  list: string;
  min: number;
  max: string;
}

/** The + between two cards while it shows. */
interface RfIns {
  el: HTMLElement;
  at: number;
  open: boolean;
  next: HTMLElement | null;
}

/** A card in a drag: where it was drawn, and whether it is one of those being moved. */
interface RfRow {
  el: HTMLElement;
  i: number;
  rect: DOMRect;
  moving: boolean;
}

/** A drag of a card by its grip. */
interface RfDrag {
  i: number;
  d: RfCard;
  rows: RfRow[];
  moving: RfRow[];
  cands: RfRow[];
  y0: number;
  grab: number;
  h: number;
  span: number;
  at: number;
}

/** What one reflection card of the Reflect tab is drawn from. */
interface RfCardOpts {
  cid: string;
  key: string;
  q: RfQuestionnaire | null;
  title: string;
  descHtml: string;
  segAttrs: string;
  withSlip?: boolean;
  child?: RfQuestionnaire | null;
}

/** The answers view the Reflect tab hands off to (teacher/cm-reflect-answers.ts); a member it lacks is not called. */
interface RfAnswersView {
  render(cid: string, qid: string): string;
  handleAction?(action: string, el: HTMLElement): boolean | void;
  handleChange?(el: HTMLElement): boolean | void;
  handleBlur?(el: HTMLElement): boolean | void;
}

/** A class ticked in the Classes field, with the dates it was given. */
interface AcTarget {
  cid: string;
  dateAssigned?: string;
  dueDate?: string;
}
