// Shapes for the strict-typing batch 24: shared/obs-card.ts, teacher/competency-evidence.ts,
// teacher/markup.ts, shared/photo-shrink.ts, shared/data-student-cards.ts, shared/data-feedback-live.ts,
// teacher/student-page-students.ts and teacher/report-scores.ts.
// Types only; no running code reads this.

/** Term ratings as the observation card reads them: student id, then term id, then the observations a rating quotes. */
type OcTermRatings = Record<string, Record<string, { mentionObs?: string[] } | null | undefined> | null | undefined>;

/** The class-wide facts one observation card needs (ObsCard.context). */
interface OcContext {
  cid: string;
  quoted: Record<string, number[]>;
  hasTerms: boolean;
  sameCapture: Record<string, (string | undefined)[]>;
  studentsById: Record<string, FvStudent>;
}

/** Options for ObsCard.context. */
interface OcContextOpts {
  hidden?: Record<string, unknown>;
  all?: FvObservation[];
}

/** What ObsCard.parts works out for one card. */
interface OcParts {
  name: string;
  withText: string;
  quoted: string | null;
  private: boolean;
  context: string;
  assessment: string;
}

/** Options for ObsCard.html. */
interface OcHtmlOpts {
  showStudent?: boolean;
  action?: string | null;
  when?: 'time' | 'date' | 'day';
  readOnly?: boolean;
  tabindex?: number | string;
  className?: string;
  title?: string;
  veiled?: boolean;
  followUps?: boolean;
  filters?: boolean;
}

/** Options for ObsCard.typeBandHtml. */
interface OcBandOpts {
  value?: string | null;
  action?: string;
  right?: string;
  tabAttrs?: (key: string) => string;
}

/** Options for ObsCard.contextMenuHtml. */
interface OcMenuOpts {
  id: string;
  value?: string | null;
  open?: boolean;
  labelledBy?: string;
  toggleAction?: string;
  pickAction?: string;
  toggleAttrs?: string;
  pickAttrs?: (key: string) => string;
}

/** A cached date formatter: Intl's format, with an unreadable date turned into text. */
interface OcFormatter {
  format(d: Date): string;
}

/** A reporting term's date range, as the evidence drawer limits observations to it. */
interface CevTerm {
  startsOn?: string;
  endsOn?: string;
}

/** A score line in the evidence list. */
interface CevScoreRow {
  kind: 'score';
  date: string;
  created?: string;
  score: FvScoreEntry;
  _i?: number;
}

/** An observation line in the evidence list. */
interface CevObsRow {
  kind: 'obs';
  date: string;
  created?: string;
  ob: FvObservation;
  _i?: number;
}

/** One line of a competency's evidence list. */
type CevRow = CevScoreRow | CevObsRow;

/** What the drawer lists for one student's competency. */
interface CevEvidence {
  scores: FvScoreEntry[];
  obs: FvObservation[];
  rows: CevRow[];
}

/** The override that sets a competency's level by hand. */
interface CevOverride {
  level: number;
  reason?: string;
}

/** Options for CompetencyEvidence.drawerHtml. */
interface CevDrawerOpts {
  ev?: CevEvidence;
  map?: Record<string, FvAssessment>;
  later?: boolean;
}

/** The piece and student the grader's work pane shows (teacher/markup.ts). */
interface MuCtx {
  cid: string;
  aid: string;
  sid: string;
  version: number | string;
}

/** A set of marks on one page. */
interface MuMarks {
  v?: number;
  marks: MkMark[];
}

/** One page's Undo and Redo history (MarkupDraw.history). */
interface MuHist {
  now(): MuMarks;
  push(next: MuMarks): MuMarks;
  reset(marks: MuMarks | null | undefined): void;
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): MuMarks | null;
  redo(): MuMarks | null;
}

/** A pen or eraser drag in progress. */
interface MuDrag {
  fileId: string;
  surface: HTMLElement;
  line?: MkStroke;
  erased?: string[];
}

/** A note being written. */
interface MuPending {
  fileId: string;
  x: number;
  y: number;
}

/** The tools while they are down. */
interface MuState extends MuCtx {
  tool: string;
  color: string;
  hists: Record<string, MuHist>;
  revs: Record<string, number>;
  gens: Record<string, number>;
  chain: Record<string, Promise<void>>;
  at: string | null;
  pending: MuPending | null;
  drag: MuDrag | null;
  msg: string;
  edited: boolean;
}

/** Who sees the marks: a chip and the whole sentence. */
interface MuSees {
  chip: string;
  line: string;
}

/** A note as MarkupDraw.notes lists it. */
interface MuNote {
  id: string;
  n: number;
  x?: number;
  y?: number;
  text?: string;
}

/** An element the pane has marked as bound or drawn (private flags this file keeps on the DOM). */
interface MuFlagged extends HTMLElement {
  _markupBound?: boolean;
  _markupLoad?: boolean;
  _html?: string;
  _at?: MuPending;
}

/** An error PhotoShrink throws: the refusal reason it ends as, and extra facts for the refusal. */
interface PsFail extends Error {
  reason?: string;
  extra?: Record<string, unknown>;
}

/** Raw RGBA pixels a decoder may hand back. */
interface PsPixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** A decoded picture the page is drawn from: a bitmap, an image or a canvas, with a way to free it. */
interface PsPicture {
  width: number;
  height: number;
  source: CanvasImageSource;
  close(): void;
}

/** A canvas a page is drawn on. */
interface PsCanvas {
  width: number;
  height: number;
  source: CanvasImageSource;
  draw(source: CanvasImageSource, matrix: number[], w: number, h: number): void;
  pixels(): ArrayLike<number>;
  toJpeg(quality: number): Promise<Blob>;
  release(): void;
}

/** The size a decode is asked to come back at. */
type PsHint = { resizeWidth?: number; resizeHeight?: number };

/** The only browser picture calls PhotoShrink makes (browserSurface, or a fake in a test). */
interface PsSurface {
  decode(blob: Blob, hint?: PsHint | null): Promise<PsPicture>;
  canvas(w: number, h: number): PsCanvas;
  fromPixels(px: PsPixels): PsPicture;
  _fvRotates?: Promise<boolean>;
  _fvQuality?: number;
}

/** What a decoder seam may hand back: a Blob (taken apart elsewhere), raw pixels, or something a canvas can draw. */
interface PsRaw extends Partial<Blob> {
  width?: number;
  height?: number;
  data?: ArrayLike<number>;
  source?: CanvasImageSource;
  close?: () => void;
}

/** An open PDF, as the openPdf seam gives it. */
interface PsPdfDoc {
  pages: number;
  page(n: number): Promise<Blob | PsRaw>;
  close?: () => void;
}

type PsDecodeHeic = (blob: Blob) => Promise<Blob | PsRaw>;
type PsOpenPdf = (blob: Blob, opts: { longSide: number }) => Promise<PsPdfDoc>;

/** Options for PhotoShrink.prepare. */
interface PsOpts {
  surface?: PsSurface | null;
  decodeHeic?: PsDecodeHeic | null;
  openPdf?: PsOpenPdf | null;
  maxPages?: number;
  onProgress?: (p: { page: number; pages: number }) => void;
}

/** A file's refusal, as the screen turns it into words. */
interface PsRefusal {
  ok: false;
  reason: string;
  [extra: string]: unknown;
}

/** A file that is taken: its kind. */
interface PsKind {
  ok: true;
  kind: string;
}

/** One header segment of a JPEG. */
interface PsSegment {
  marker: number;
  start: number;
  end: number;
}

/** What a JPEG's header says about the photo. */
interface PsExif {
  exif: boolean;
  orientation: number;
  gps: boolean;
  metadata: boolean;
}

/** One page ready to queue. */
interface PsPage {
  blob: Blob;
  thumb: Blob;
  hash: string;
  width: number;
  height: number;
  bytes: number;
  quality: number;
  sharpness: number | null;
  blurry: boolean;
  name?: string;
  page?: number;
  pages?: number;
}

/** A decoded picture and the EXIF orientation still to apply. */
interface PsLoaded {
  img: PsPicture;
  turn: number;
}

/** The answer of PhotoShrink.prepare when the file is taken. */
interface PsDone {
  ok: true;
  kind: string;
  pages: PsPage[];
}

/** An error as the card calls hand it back: the server's, or the teacher-cards function's status and word. */
interface ScError {
  status?: number;
  error?: string;
  message?: string;
  handledSessionExpired?: boolean;
  refused?: unknown;
  [field: string]: unknown;
}

/** A card as kept and handed out: never a code or a password (shared/data-student-cards.ts). */
interface ScCard {
  id: string;
  enrollment_id: string;
  seq?: number | null;
  created_at?: string;
  printed_at?: string | null;
  last_opened_at?: string | null;
  locked_at?: string | null;
  wrong_tries?: number;
  wrong_tries_7d?: number;
  works_until?: string | null;
  check?: string;
  has_password?: boolean;
  needs_new?: boolean;
  [field: string]: unknown;
}

/** A card this device sent to the printer: the time and the class. */
interface ScPrintedNote {
  at: string;
  cid: string;
}

/** What a write in the outbox carries, for the card endpoints. */
interface ScQueuePayload {
  p_card_ids?: string[];
  p_card_id?: string;
  p_course_id?: string;
  p_date?: string | null;
}

/** One waiting entry of the outbox. */
interface ScQueueEntry {
  endpoint?: string;
  payload: ScQueuePayload;
  created_at?: string;
}

/** A student a press is asked to make a card for. */
interface ScMakeItem {
  enrollment_id: string;
  replaces?: string | null;
}

/** The body of one request to teacher-cards. */
interface ScAskBody {
  course_id: string;
  items: ScMakeItem[];
  request_id: string;
}

/** A change to Cards Work Until on its way to the server. */
interface ScWork {
  date: string | null;
  at: string;
}

/** A write that has answered, or is on its way. */
type ScSent = { error?: ScError | null } | null | undefined;

/** A page's marks: a version and the marks on it. */
interface FlMarks {
  v?: number;
  marks: MkMark[];
}

/** list_assessment_markup's row for one marked page. */
interface FlRow {
  file_id?: string;
  enrollment_id?: string;
  rev?: number;
  marks?: FlMarks;
  saved_at?: string | null;
  given?: FlMarks | null;
  given_rev?: number | null;
  given_at?: string | null;
  waiting?: boolean;
}

/** A marked page as the screens read it, from the server's row with this device's writes laid over it. */
interface FlKept {
  aid: string;
  sid: string;
  rev: number;
  marks: FlMarks;
  saved_at: string | null;
  given: FlMarks | null;
  given_rev: number | null;
  given_at: string | null;
  waiting?: boolean;
}

/** One of this device's unanswered feedback writes, from the outbox. */
interface FlWrite {
  endpoint: string;
  payload: FlPayload;
  at: string;
  order: number;
  i: number;
}

/** A read of the class's feedback that is under way or done. */
interface FlRead {
  running?: Promise<FlReadOut> | null;
  again?: boolean;
  at?: number;
}

/** What a read of the class's feedback answers. */
interface FlReadOut {
  changed?: boolean;
  error?: unknown;
  skipped?: unknown;
}

/** One line of list_course_feedback's `markup`: a marked page of a piece. */
interface FlLine {
  assessment_id?: string;
  file_id?: string;
  rev?: number | null;
  given_rev?: number | null;
}

/** A reflection as the server lists it (list_course_feedback). */
interface FlReflection {
  id?: string;
  question?: string | null;
  answer?: string | null;
  answered_at?: string | null;
  note?: string | null;
  noted_at?: string | null;
  follow_up?: string | null;
  follow_up_answer?: string | null;
  follow_up_answered_at?: string | null;
  follow_up_note?: string | null;
  follow_up_noted_at?: string | null;
  sent_at: string;
  waiting?: boolean;
}

/** A write's own parameters, which differ for each endpoint (open: the server's names). */
type FlPayload = Record<string, any>; // any: each endpoint has its own parameters; read by name in shared/data-feedback-live.ts

/** One waiting entry of the outbox, as the feedback code reads it. */
interface FlEntry {
  payload: FlPayload;
  created_at?: string;
}
