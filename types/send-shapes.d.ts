// Shapes for s/send.js (the student's Send Work flow), written so that file passes
// `tsc --strict`. A send is one object, kept in `StudentPage`'s state as `S.send`; the
// server's replies are read as `StudentRouteReply` (student-page-shapes.d.ts). No running
// code reads this file.

/** One page of a send, as the send keeps it: the shrunk JPEG and its thumbnail, and what a real send knows of it. */
interface StudentSendPage {
  key: string;
  /** Its own id where the device keeps it. */
  id: string;
  blob: Blob;
  thumb: Blob;
  hash?: string;
  width?: number | null;
  height?: number | null;
  /** Object addresses made on this device for the photo and its thumbnail. */
  url: string;
  thumbUrl: string;
  blurry: boolean;
  /** Where the page came from: a photo, a pdf, a word file, … */
  from: string;
  sent: boolean;
  /** The server's id for it, once a start has named it. */
  fileId: string;
  /** Which of its two files the server has. */
  landed: { photo: boolean; thumb: boolean };
  /** The one-time upload links a real start gave for the photo and its thumbnail. */
  up?: string;
  thumbUp?: string;
}

/** One send on screen (or waiting on the device): the object `S.send` holds. */
interface StudentSendJob {
  id: string;
  student: string;
  replace: boolean;
  revision: boolean;
  real: boolean;
  /** Pages this send may hold. */
  room: number;
  /** A real send's request id: the same on every try, so the server makes it once. */
  request: string;
  submission: string;
  /** When the server stops holding it (ms). */
  finishBy: number;
  pages: StudentSendPage[];
  note: string;
  /** Did You Do It?: '' | yes | partly | no. */
  followed: string;
  /** check | blurry | sending | notsent | pagefailed | expired | sent (and word, set by s/send-word.js). */
  step: string;
  message: string;
  busy: boolean;
  /** The send's first start: the two hours run from here. */
  startedAt: number;
  /** The page that didn't send. */
  failed: number;
  sentAt: number;
  seq: number;
  /** These pages are on the device already, as of the `keptAs` text. */
  kept?: boolean;
  keptAs?: string;
  /** Files the piece does not take, left out as they were chosen. */
  leftOut?: string;
  blurryKey?: string;
  /** Set by s/send-note.js and s/send-word.js. */
  about?: boolean;
  word?: unknown;
}

/** What a page is made into by shared/photo-shrink.js, before the send keeps it. */
interface StudentShrunkPage {
  blob: Blob;
  thumb: Blob;
  hash?: string;
  width?: number | null;
  height?: number | null;
  blurry?: boolean;
}

/** shared/photo-shrink.js's answer for one file. */
interface StudentShrinkReply {
  ok?: boolean;
  pages: StudentShrunkPage[];
  kind?: string;
}

/** The shrinking a send uses: PhotoShrink.prepare, or a test's own. */
type StudentPrepareFn = (file: File, opts: { maxPages: number; openPdf: unknown }) => Promise<StudentShrinkReply>;

/** One record the device keeps for a page of a real send (IndexedDB, through shared/photo-queue.js's store). */
interface StudentKeptRow {
  id: string;
  kind: string;
  enrollment: string;
  piece: string;
  replace: boolean;
  revision: boolean;
  request: string;
  submission: string;
  finish_by: number;
  note: string;
  followed: string;
  order: number;
  file_id: string;
  landed: { photo: boolean; thumb: boolean };
  from: string;
  width: number | null;
  height: number | null;
  saved_at: number;
}

/** The device's store of kept pages (shared/photo-queue.js's indexedDbStore, or a test's). */
interface StudentSendStore {
  list: () => Promise<StudentKeptRow[]>;
  remove: (ids: string[]) => Promise<unknown>;
  putAll: (items: Array<{ meta: Partial<StudentKeptRow>; photo: Blob; thumb: Blob }>) => Promise<unknown>;
  update: (id: string, patch: Partial<StudentKeptRow>) => Promise<unknown>;
  blobs: (id: string) => Promise<{ photo?: Blob; thumb?: Blob } | null>;
  clear: () => Promise<unknown>;
}

/** One file link the `file-links` and `send-start` routes give. */
interface StudentSendFileLink {
  file_id?: string;
  page?: number;
  version?: number;
  upload_url?: string;
  thumb_upload_url?: string;
  thumb_url?: string;
}

/** What each sample piece takes in Demo Mode. */
interface StudentDemoTakes {
  students_send: string;
  after: string;
  graded?: boolean;
}

/** A send Demo Mode kept for a piece. */
interface StudentDemoSent {
  id: string;
  at: string;
  late: boolean;
  note: string;
  followedPlan: string | null;
  pages: Array<{ url: string; thumbUrl: string }>;
  teacherPages: number;
  writing?: unknown;
  teacherOnly?: boolean;
  grading?: boolean;
}

/** A piece returned for revision in Demo Mode (s/feedback.js demoRevisions). */
interface StudentDemoRevision {
  returned: boolean;
  revise_by?: string;
  first_sent_at: string;
  first_thumbs: string[];
  revision: {
    at: string;
    note: string;
    late: boolean;
    pages: Array<{ url: string; thumbUrl: string }>;
    grading: boolean;
  } | null;
}

/** A returned piece with pages in, in Demo Mode (s/feedback.js demoHandedIn). */
interface StudentDemoHandedIn {
  sent_at: string;
  sent_by: string;
  pages: number;
}

/** What s/feedback.js, s/assignments.js and the other student-page files add to StudentPage for sending. */
interface StudentPageExtras {
  demoRevisions: (state: StudentPageState) => Record<string, StudentDemoRevision> | null;
  demoHandedIn: (state: StudentPageState) => Record<string, StudentDemoHandedIn>;
  revisionPages: (state: StudentPageState, id: string) => { revision: string[] } | null;
  placeThumbs: (piece: SvPiece | null) => boolean;
  workChanged: (id: string, change: Record<string, unknown> | null) => void;
  workOf: (state: StudentPageState | null) => StudentRouteReply | null;
  sendDialog: (state: StudentPageState) => string;
}

/** What s/send.js hands s/send-word.js (its `wordHost`). */
interface StudentSendHost {
  whenReady: () => Promise<unknown>;
  pageOf: (send: StudentSendJob, pg: StudentShrunkPage, from: string) => StudentSendPage;
  current: (send: StudentSendJob) => boolean;
  pieceOf: (id: string) => SvPiece | null;
  pick: (label: string, cls: string, accept: string, opts?: StudentPickOptions) => string;
  addFiles: (files: File[], at: number) => Promise<unknown>;
  go: () => Promise<unknown>;
  state: () => StudentPageState;
  prepare: () => StudentPrepareFn | false | null;
}

/** What a button that opens the camera or the file chooser is told. */
interface StudentPickOptions {
  capture?: boolean;
  multiple?: boolean;
  retake?: string;
}

/** One piece in a student page's reply, as Demo Mode's sample sending reads it. */
interface StudentPageAssessment {
  id: string;
  due_date?: string | null;
  returned_at?: string | null;
}

/** A piece's `sent` as the `work` reply gives it. */
interface StudentWorkSent {
  submission_id: string;
  sent_at?: string;
  on_paper?: boolean;
  pages?: number;
}

/** The question over a card on Assignments: Unsend, Replace, or what a refused Unsend said (`S.sendAsk`). */
interface StudentSendAsk {
  kind: string;
  id: string;
  busy?: boolean;
  title?: string;
  text?: string;
}
