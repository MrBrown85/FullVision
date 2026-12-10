// Shapes for the strict-typing batch 22: teacher-mobile/sweep.js, split-scan.js, add-work.js,
// teacher/add-work-tray.js, gradebook-chrome.js, dash-student-cards.js, grader-view.js,
// s/assignments.js, s/reflect.js and shared/obs-card.js.

/** A sentence starter as MObserve.quickStarters hands it out (a bank row plus its key). */
interface SweepStarter {
  key: string;
  text: string;
  sentiment: string | null;
  context?: string | null;
  dims?: string[];
}

/** What the sweep would save for the student on screen. */
interface SweepDraft {
  text: string;
  sentiment: string | null;
  context: string | null;
  dims: string[];
}

/** Options for MSweep.refresh. */
interface SweepRefreshOpts {
  scroll?: boolean;
  focusText?: boolean;
}

/** Options for MSweep.render. */
interface SweepRenderOpts {
  keep?: boolean;
}

/** A set of student ids, true for each member. */
type SweepIdMap = Record<string, boolean>;

/* ── Split a Scan on the phone (teacher-mobile/split-scan.js) ── */

/** What MSplitScan.configure takes: each one a function or null. */
interface SscConfig {
  onClass: ((cid: string) => void) | null;
  onClose: (() => void) | null;
  nameFirst: ((m: AwsModel, list: FvStudent[]) => void) | null;
  read: ((file: File, opts: AwsReadOpts) => Promise<AwsReadReply>) | null;
}

/** A picture held for a piece's first page. failed names the page a crop could not be made from. */
interface SscCrop {
  page: AwsPage | null;
  url: string;
  failed?: AwsPage;
}

/** One student's row in the check step (teacher/add-work-stage.js, as the phone reads it). */
interface SscRow {
  sid: string;
  pieces: { id: string; from: string; pages: unknown[] }[];
  choice?: string;
  note?: string;
}

/** The staging model the phone's check step draws and runs. */
interface SscStage {
  rows(): SscRow[];
  row(sid: string): SscRow | undefined;
  choices(sid: string): string[];
  choose(sid: string, choice: string): boolean;
  counts(): { ready: boolean };
  buttonLabel(): string;
}

/** The progress of Add Work: busy while writing, stopped when it could not go on. */
interface SscRun {
  busy: boolean;
  line?: string;
  said: string;
  stopped: unknown;
}

/** The open screen's state. m, file and stage are null before the scan is read; the code asks for them only after. */
interface SscState {
  cid: string;
  aid: string;
  phase: 'pick' | 'reading' | 'split' | 'check' | 'done';
  file: File | null;
  said: string;
  read: number;
  total: number;
  step: string;
  m: AwsModel;
  list: FvStudent[];
  byId: Record<string, FvStudent>;
  thumbs: Record<string, AwsHeld>;
  crops: Record<string, SscCrop>;
  turning: Record<string, boolean>;
  choices: Record<string, string>;
  stage: SscStage | null;
  firsts: Record<string, number>;
  run: SscRun | null;
  added: number;
  note: string;
  asking: boolean;
  root: HTMLElement;
  switching?: boolean;
  cropping?: boolean;
  drawnPhase?: string;
}

/** One assessment the phone's Split a Scan offers: the piece of work and how many students have nothing in (MSplitScanModel.assessments). */
interface SscOffered {
  a: FvAssessment;
  notIn: number;
}

/* ── Add Work on the phone (teacher-mobile/add-work.js) ── */

/** What addStudentWorkPages and replaceStudentWorkPages answer: a result word, with the room left or the work already in. */
interface AddWorkReply {
  result: string;
  room: number;
  submission: AddWorkConflict;
}

/** What PhotoShrink.prepare answers for one file, as Add Work reads it. */
interface AddWorkShrunk {
  ok?: boolean;
  pages: { thumb: Blob }[];
  reason?: string;
  locked?: boolean;
  kind?: string;
}

/** What the round shutter may be told. */
interface AddWorkShutterOpts {
  label?: string;
  busy?: boolean;
  accept?: string;
  multiple?: boolean;
}

/** What MAddWork.configure takes: a test's own shrink, and the grader hook. */
interface AddWorkConfig {
  prepare?: (file: File, opts?: unknown) => Promise<AddWorkShrunk>;
  onGrade?: (cid: string, aid: string, sid: string) => void;
}

/** What opening Add Work may be told. */
interface AddWorkOpenOpts {
  then?: string;
}
