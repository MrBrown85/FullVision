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
  /** The page as it was opened, which saves its marks. */
  opened: import('../data-api/pageMarks.ts').MarkedPage;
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
