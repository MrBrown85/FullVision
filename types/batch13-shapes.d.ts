// Shapes for batch 13 of the strict-types work: the photo queue (shared/photo-queue.ts), the
// phone's shared markup and components, the grade-state file and the two Add Work and
// assessment-copy files. They list the fields those files read. A field a file reads in two
// spellings is declared in both, optional, as the code reads it. No running code reads this file.

// ── shared/photo-queue.ts: pages waiting to send ──

/** The ids a page belongs to. A work page has course, assessment, enrollment, submission and file; a handout page course, assessment, resource and file; a bulletin page course, key and file. */
interface PqIds {
  course?: string;
  assessment?: string;
  enrollment?: string;
  submission?: string;
  resource?: string;
  key?: string;
  file?: string;
  [k: string]: string | undefined;
}

/** Which parts of a page have landed. */
interface PqSent {
  photo: boolean;
  thumb: boolean;
}

/** One saved page's record, without its bytes. */
type PqMeta = {
  id: string;
  batch: string;
  owner: string | null;
  kind?: string;
  path?: string | null;
  mime?: string | null;
  ids: PqIds;
  order: number;
  file_index?: number;
  page?: number;
  hash: string | null;
  bytes: number;
  thumb_bytes: number;
  width: number | null;
  height: number | null;
  name: string | null;
  queued_at: number;
  state: string;
  sent: PqSent;
  attempts: number;
  last_error: string | null;
  last_code: number | string | null;
  next_at: number;
};

/** A change to a record: each field replaces the old one, except ids and sent, which change a part at a time. */
type PqPatch = {
  path?: string;
  state?: string;
  attempts?: number;
  last_error?: string | null;
  last_code?: number | string | null;
  next_at?: number;
  ids?: PqIds;
  sent?: Partial<PqSent>;
};

/** What a store keeps for a page: its record and its bytes. */
interface PqItem {
  meta: PqMeta;
  photo: Blob;
  thumb?: Blob | null;
}

/** A page read back from a store. */
interface PqBlobs {
  photo: Blob;
  thumb: Blob | null;
}

/** Where pages are kept: IndexedDB, or a test's fake. */
interface PqStore {
  list: () => Promise<PqMeta[]>;
  putAll: (items: PqItem[]) => Promise<unknown>;
  update: (id: string, patch: PqPatch) => Promise<unknown>;
  blobs: (id: string) => Promise<PqBlobs | null>;
  remove: (ids: string[]) => Promise<unknown>;
  clear: () => Promise<unknown>;
}

/** What a failed send or commit carries. */
interface PqError {
  code?: string | number;
  message?: string;
  name?: string;
  status?: number;
  statusCode?: number | string;
}

/** What an upload or a commit answers. */
interface PqResult {
  error?: PqError | null;
  status?: number;
}

/** What an upload is told about the file it sends. */
interface PqInfo {
  part: string;
  id: string;
  ids: PqIds;
  order: number;
  hash: string | null;
}

/** Sends one file to the bucket. */
type PqUpload = (path: string, blob: Blob, info: PqInfo) => Promise<PqResult | null | undefined>;

/** One file of a batch, as a commit is told. */
interface PqCommitFile {
  id: string | undefined;
  order: number;
  path: string;
  thumbPath?: string;
  file?: string | null;
  fileIndex?: number;
  page?: number;
  hash: string | null;
  bytes: number;
  thumbBytes?: number;
  width: number | null;
  height: number | null;
}

/** What a commit is told: one batch, once all its pages are up. */
interface PqCommitArg {
  kind?: string;
  key: string | undefined;
  batch?: string;
  ids: PqIds;
  files: PqCommitFile[];
}

/** Tells the server a batch is complete. */
type PqCommit = (arg: PqCommitArg) => Promise<PqResult | null | undefined>;

/** What configure takes. */
interface PqConfig {
  upload?: PqUpload | null;
  commit?: PqCommit | null;
  bulletinUpload?: PqUpload | null;
  bulletinCommit?: PqCommit | null;
  isDemo?: (() => boolean) | null;
  owner?: (() => string | null | undefined) | null;
  store?: PqStore | null;
}

/** What a listener hears. */
interface PqEvent {
  kind: string;
  meta: (object & { ids?: unknown }) | null; // a failure names the page ids
  stats: PqStats;
}

/** Counts for the sync dot. */
interface PqStats {
  queued: number;
  blocked: number;
  sending: number;
  retrying: number;
  slow: number;
  failed: number;
  uploaded: number;
  storageFull: boolean;
  storeError: string | null | undefined;
  online: boolean;
  demo: boolean;
  flushing: boolean;
}

/** One row per waiting page (pages()). */
interface PqPage {
  id: string;
  batch: string;
  kind: string;
  path: string | null;
  ids: PqIds;
  order: number;
  name: string | null;
  hash: string | null;
  bytes: number;
  width: number | null;
  height: number | null;
  queuedAt: number;
  state: string;
  attempts: number;
  slow: boolean;
  error: string | null;
  code: number | string | null;
}

/** What a page is added with: PhotoShrink's page, and for a bulletin the file and page it is from. */
interface PqShrunk {
  blob: Blob;
  thumb?: Blob | null;
  hash?: string | null;
  width?: number | null;
  height?: number | null;
  name?: string | null;
  order?: number;
  mime?: string | null;
  file?: number;
  page?: number;
}

/** What the pages of one add belong to. A work send names course to submission; a handout course, assessment and resource; a bulletin course and key. */
interface PqRef {
  course?: string;
  assessment?: string;
  enrollment?: string;
  submission?: string;
  resource?: string;
  key?: string;
  firstOrder?: number;
  [k: string]: string | number | undefined;
}

/** What add, addHandout and addBulletin answer. */
type PqAddReply =
  | { ok: true; batch: string; ids: string[]; reason?: undefined; error?: undefined }
  | { ok: false; reason?: string; error?: string; batch?: undefined; ids?: undefined };

/** What placeHandout, placeBulletin and rekey answer. */
interface PqPlaceReply {
  ok: boolean;
  reason?: string;
  id?: string;
  changed?: number;
}

/** What send answers. */
interface PqOut {
  sent: number;
  failed: number;
  committed: number;
  commitFailed: number;
  note: string | null;
  error?: string;
}

/** What send takes. */
interface PqSendOpts {
  force?: boolean;
}

/** The lease a tab keeps in localStorage where Web Locks are missing. */
interface PqLease {
  tab: string;
  at: number;
}

// ── teacher-mobile/components.ts: the phone's shared parts ──

/** What navBar draws. */
interface McNavOpts {
  title?: string;
  subtitle?: string;
  backLabel?: string;
  backIconOnly?: boolean;
  rightHTML?: string;
  titleAction?: string;
  compact?: boolean;
  id?: string;
}

/** What tabBar takes. */
interface McTabOpts {
  id?: string;
  rightHTML?: string;
}

/** What presentSheet takes. */
interface McSheetOpts {
  half?: boolean;
  action?: boolean;
  onClose?: (() => void) | null;
}

/** What showToast takes. */
interface McToastOpts {
  onUndo?: (() => void) | null;
  low?: boolean;
  duration?: number;
}

/** What levelButtonsHTML draws: a row's levels in the class's order, the chosen one, and the data attributes every button carries. */
interface McLevelOpts {
  order: number[];
  level: number;
  mod: number;
  mixed?: boolean;
  action: string;
  attrs: string;
}

// ── teacher-mobile/markup.ts: Mark Up a photo on the phone ──

/** One mark on a page: a tick, a cross, a note, or a pen or highlight stroke. x and y are fractions of the page from its top left. */
interface MkMark {
  id?: string;
  type: string;
  x?: number;
  y?: number;
  color?: string;
  width?: number;
  text?: string;
  points?: number[][];
}

/** A stroke being drawn: a mark with its points. */
interface MkStroke extends MkMark {
  points: number[][];
}

/** A page of the work, as the screen reads it. */
interface MkFile {
  id: string;
  width: number;
  height: number;
}

/** A finger on the screen. */
interface MkPoint {
  x: number;
  y: number;
}

/** The page's box on screen before the view moves it. */
interface MkBase {
  left: number;
  top: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
}

/** What the fingers are doing: one draws, two move the page. */
type MkGesture =
  | { kind: 'one'; id: string; x0: number; y0: number; moved: boolean }
  | { kind: 'two'; d0: number; m0: MkPoint; v0: { x: number; y: number; s: number } };

/** The open Mark Up screen. */
interface MkState {
  cid: string;
  aid: string;
  sid: string;
  page: number;
  tool: string;
  color: string;
  marks: MkMark[];
  rev: number;
  undo: MkMark[][];
  redo: MkMark[][];
  dirty: boolean;
  busy: boolean;
  msg: string;
  /** A note being written: the id of an existing one, or where a new one goes. */
  editing: { id?: string; x?: number; y?: number } | null;
  view: { x: number; y: number; s: number };
  /** The page's own shape; the picture's, once it has loaded. */
  size: { w: number; h: number };
  ptrs: Record<string, MkPoint>;
  gesture: MkGesture | null;
  stroke?: MkStroke | null;
  erasing?: Record<string, boolean> | null;
  held?: MkBase | null;
  laid?: { w: number; h: number; ox: number; oy: number } | null;
  frame?: number;
}

// ── shared/grade-state.ts: the Draft and Returned rule ──

/** One competency's or criterion's part of a grade, as a caller may hold it (any field may be missing). */
interface GsPartIn {
  value?: unknown;
  modifier?: unknown;
  comment?: unknown;
  beyond?: unknown;
  own?: unknown;
}

/** One competency's or criterion's part of a copy, in its one written form. */
interface GsPart {
  value: number | null;
  modifier: number;
  comment: string | null;
  beyond?: string | null;
  own?: string;
}

/** A grade as a caller holds it: the score row and its parts, before copyOf writes it in its one form. */
interface GsGradeIn {
  value?: unknown;
  modifier?: unknown;
  comment?: unknown;
  out_of?: unknown;
  tags?: Record<string, GsPartIn>;
  criteria?: Record<string, GsPartIn>;
  checks?: unknown[];
  quiz?: unknown;
}

/** A copy of a grade in its one written form (copyOf). */
interface GsCopy {
  v: number;
  value: number | null;
  modifier: number;
  comment: string | null;
  out_of?: number;
  tags: Record<string, GsPart>;
  criteria: Record<string, GsPart>;
  checks: string[];
  quiz?: unknown;
}

/** One row of grade state: what the student has been given, beside the working copy (the server's grade_return row, nulls left out). */
type GsRow = {
  is_draft: boolean;
  returned_at?: string | null;
  returned_copy?: GsCopy | null;
  previous_copy?: GsCopy | null;
  updated_at?: string | null;
  seen_at?: string | null;
  held_note?: string | null;
  held_note_at?: string | null;
  taken_back_at?: string | null;
};

/** The rows of a class: { assessmentId: { studentId: row } }. */
type GsRows = Record<string, Record<string, GsRow>>;

/** The settings of a class that matter to the rule. */
interface GsClass {
  student_page?: boolean;
  return_grades?: string | null;
}

/** What the work is scored by now (partInUse). */
interface GsScoring {
  kind: string;
  tags?: string[];
  criteria?: string[];
  checks?: string[];
}

/** One group-grading unit: the students graded together. */
interface GsUnit {
  linked: string[];
}
