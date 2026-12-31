// Shapes for s/send.ts (the student's Send Work flow), written so that file passes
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
  /** check | blurry | sending | notsent | pagefailed | expired | sent (and word, set by s/send-word.ts). */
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
  /** Set by s/send-note.ts and s/send-word.ts. */
  about?: boolean;
  /** A Word file read into writing, on Check Your Writing (s/send-word.ts). */
  word?: StudentSendWord | null;
  /** The Word file kept to go with the send. */
  wordFile?: File | null;
  /** A Word file that can not become writing: its name, why, and the file. */
  wordCant?: { name: string; reason: string; file: File } | null;
  /** The name of the file being read, while it is read. */
  reading?: string;
  /** The question over a Word file that would replace saved writing. */
  wordAsk?: { file: File; name: string; savedAt?: string } | null;
  /** The message and request a kept (unsent) send holds, and the file that request is for (s/send-kept.ts). */
  keptMessage?: string;
  keptRequest?: string;
  keptFile?: File;
  /** Pages the piece no longer takes, set aside (s/send-ways-held.ts), and the kinds it took when they were. */
  held?: StudentSendPage[];
  blocked?: string;
  /** The writing editor for the piece has been asked for (s/send-writing.ts). */
  writingAsked?: boolean;
  /** What the server has of the writing is known. */
  writingRead?: boolean;
  /** Replace: the writing handed in isn't the draft yet, so nothing may be handed in over it, and why. */
  writingHeld?: 'reading' | import('../s/writing-drafts.ts').DraftNotKept;
}

/** A Word file read into writing, as s/send-word.ts keeps it while the student checks it. */
interface StudentSendWord {
  name: string;
  file: File;
  saving: boolean;
  saved: boolean;
  message: string;
  doc: import('./strict/L0-04').WritingDoc;
  chars: number;
  words: number;
  /** The pictures that go along, as pages. */
  pages: StudentSendPage[];
  /** Counts of what was left out or changed. */
  left: number;
  tracked: number;
  comments: number;
  highlight: number;
  notes: number;
  equations: number;
  backAfter?: boolean;
}

/** What a page is made into by shared/photo-shrink.ts, before the send keeps it. */
interface StudentShrunkPage {
  blob: Blob;
  thumb: Blob;
  hash?: string;
  width?: number | null;
  height?: number | null;
  blurry?: boolean;
}

/** The shrinking a send uses: PhotoShrink.prepare, or a test's own. */
type StudentPrepareFn = (file: File, opts?: PsOpts | null) => Promise<PsDone | PsRefusal>;

/** One record the device keeps for a page of a real send (IndexedDB, through shared/photo-queue.ts's store). */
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

/** The device's store of kept pages (shared/photo-queue.ts's indexedDbStore, or a test's). */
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
  file_id: string;
  url?: string;
  mine?: boolean;
  submission_id?: string;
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
  /** The writing sent with it: the draft's doc and its length (SendWriting.demoTake). */
  writing?: { doc: import('./strict/L0-04').WritingDoc; chars: number } | null;
  /** A file kept as it is (Send Just the File): its kind, as s/send-kept.ts names it. */
  kept?: string;
  teacherOnly?: boolean;
  grading?: boolean;
}

/** A piece returned for revision in Demo Mode (s/feedback.ts demoRevisions). */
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

/** A returned piece with pages in, in Demo Mode (s/feedback.ts demoHandedIn). */
interface StudentDemoHandedIn {
  sent_at: string;
  sent_by: string;
  pages: number;
}

/** What s/feedback.ts, s/assignments.ts and the other student-page files add to StudentPage for sending. */
interface StudentPageExtras {
  demoRevisions: (state: StudentPageState) => Record<string, StudentDemoRevision> | null;
  demoHandedIn: (state: StudentPageState) => Record<string, StudentDemoHandedIn>;
  revisionPages: (state: StudentPageState, id: string) => { revision: string[] } | null;
  placeThumbs: (piece: SvPiece | null) => boolean;
  workChanged: (id: string, change: Record<string, unknown> | null) => void;
  workOf: (state: StudentPageState | null) => StudentRouteReply | null;
  sendDialog: (state: StudentSendDialogState) => string;
  askWithdraw: (id: string, from: string, run: () => unknown) => unknown;
}

/** What s/send.ts hands s/send-word.ts (its `wordHost`). */
interface StudentSendHost {
  whenReady: () => Promise<unknown>;
  pageOf: (send: StudentSendJob, pg: StudentShrunkPage, from: string) => StudentSendPage;
  current: (send: StudentSendJob) => boolean;
  pieceOf: (id: string) => SvPiece | null;
  pick: (label: string, cls: string, accept: string, opts?: StudentPickOptions) => string;
  addFiles: (files: File[], at: number) => Promise<unknown>;
  go: () => Promise<unknown>;
  state: () => StudentPageState;
  /** Each real send on its way or waiting, by 'student:piece'. */
  running?: () => Record<string, StudentSendJob>;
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
  /** A recording's Withdraw: the button that asked, and what Yes does. */
  from?: string;
  run?: () => unknown;
}

/** A file chosen inside the Word flow is marked so (s/send-ways.ts), each file, as it is chosen. */
interface File {
  fvFrom?: string;
}

/** What the Unsend or Replace dialog reads of the page's state (the teacher's preview passes a stand-in with these). */
type StudentSendDialogState = Pick<StudentPageState, 'screen' | 'sendAsk'>;
