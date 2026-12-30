// Shapes for shared/obs-capture.ts, shared/data-revisions.ts, s/question-kinds.ts, s/bulletins.ts,
// s/bulletins-view.ts and s/handouts.ts, written so those files pass `tsc --strict`. Types only; no running code reads this.

/** A label table such as OBS_SENTIMENTS or OBS_CONTEXTS, read by key. */
type ObsCapLabelMap = Record<string, { label: string }>;

/** A student as the capture strip lists them (shared/obs-capture.ts studentList). */
interface ObsCapStudent {
  id: string;
  name: string;
  first: string;
  last: string;
}

/** A section heading in the tag menu. */
interface ObsCapTagSection {
  type: 'section';
  label: string;
  key?: undefined;
  color?: undefined;
}

/** A tag the strip offers: a disposition, a Core Competency or a custom tag. */
interface ObsCapTag {
  type?: undefined;
  key: string;
  label: string;
  color: string;
}

type ObsCapTagMenuItem = ObsCapTagSection | ObsCapTag;

/** A learning-map tag (competency) as the strip reads it. */
interface ObsCapMapTag {
  id?: string;
  label?: string;
  text?: string;
  code?: string;
}

/** A learning-map section holding competencies. */
interface ObsCapSection {
  name?: string;
  shortName?: string;
  tags?: ObsCapMapTag[];
  outcome?: ObsCapMapTag;
}

interface ObsCapCompetencySection {
  type: 'section';
  label: string;
  id?: undefined;
  section?: undefined;
}

/** A competency the Link menu offers. */
interface ObsCapCompetency {
  type?: undefined;
  id: string;
  label: string;
  section: string;
}

type ObsCapCompetencyMenuItem = ObsCapCompetencySection | ObsCapCompetency;

/** An assessment as getAssignedAssessments gives it, the fields the strip reads. */
interface ObsCapAssessment {
  id: string;
  title?: string;
  dueDate?: string;
  due_date?: string;
  date?: string;
  dateAssigned?: string;
  date_assigned?: string;
}

/** One of the teacher's sentence starters. */
interface ObsCapStarter {
  id: string;
  text: string;
  sentiment?: string | null;
  context?: string | null;
  dims?: string[];
}

/** What the shorthand parser matches against. */
interface ObsCapLists {
  students: ObsCapStudent[];
  tags: ObsCapTagMenuItem[];
}

/** The shorthand token the caret is in. */
interface ObsCapToken {
  kind: string;
  query: string;
  start: number;
  end: number;
}

interface ObsCapChipOpts {
  cls?: string;
  on?: boolean;
  value?: string | null;
  id?: string;
  pressed?: boolean;
  menu?: string;
  attrs?: string;
}

interface ObsCapRemovableOpts {
  cls?: string;
  attrs?: string;
  dot?: string;
  trigger?: string | null;
  locked?: boolean;
  plain?: string;
}

interface ObsCapItemOpts {
  on?: boolean;
  desc?: string;
  search?: string;
  dot?: string;
  hint?: string;
}

/** What onAdd hears after an observation is written. */
interface ObsCapAddInfo {
  studentIds: string[];
  text: string;
  sentiment: string | null;
  ok: boolean;
}

/** The options of ObsCapture.create and openDialog. Every field is optional. */
interface ObsCapOpts {
  cid?: string;
  idPrefix?: string;
  students?: string[];
  lockStudents?: boolean;
  assessmentId?: string | null;
  lockAssessment?: boolean;
  competencyId?: string | null;
  draftKey?: string;
  layout?: string;
  placeholder?: string;
  title?: string;
  subtitle?: string;
  onAdd?: (info: ObsCapAddInfo) => void;
  onFlag?: (sid: string) => void;
  onStudentsChange?: (ids: string[]) => void;
  onEditStarters?: (cid: string) => void;
  onClose?: () => void;
}

/** One row in the "@", "#", "!" or "/" suggestion list. */
interface ObsCapSuggestItem {
  label: string;
  value: string;
  dot?: string;
  hint?: string;
  create?: boolean;
  starter?: ObsCapStarter;
}

interface ObsCaptureSuggest {
  kind: string;
  query: string;
  start: number;
  end: number;
  items: ObsCapSuggestItem[];
  index: number;
}

/** What one strip holds while the teacher writes. */
interface ObsCaptureState {
  students: string[];
  sentiment: string | null;
  context: string | null;
  dims: string[];
  assessmentId: string | null;
  competencyId: string | null;
  level: number | null;
  menu: string | null;
  suggest: ObsCaptureSuggest | null;
  flagOffer: string[];
  error: string;
  templateId: string | null;
}

/* ── shared/data-revisions.ts ───────────────────────────────── */

/** The row of the grade_return table a request keeps (the row as it was before Hide). */
interface RevisionGradeRow {
  is_draft?: boolean;
  returned_at?: string | null;
  returned_copy?: unknown;
  previous_copy?: unknown;
  updated_at?: string;
  seen_at?: string | null;
  taken_back_at?: string | null;
}

/** A Return for Revision request: Demo Mode's stored one, or the server's (`_live`). */
interface RevisionRequest {
  id: string;
  assessment_id: string;
  enrollment_id: string;
  what_to_fix: string;
  revise_by?: string | null;
  criterion_ids?: string[] | null;
  keep_grade?: boolean;
  hidden?: boolean;
  hidden_row?: RevisionGradeRow | null;
  hide_ended_at?: string | null;
  first_submission_id?: string | null;
  first_version?: number;
  first_grade?: GsCopy | null; // GradeState.copyOf
  first_returned_at?: string | null;
  created_at: string;
  updated_at?: string;
  cancelled_at?: string | null;
  closed_at?: string | null;
  revision_submission_id?: string | null;
  revision_version?: number | null;
  revision_sent_at?: string | null;
  revision_note?: string | null;
  revision_late?: boolean | null;
  revision_sent_by?: string | null;
  revision_grade_at_send?: GsCopy | null; // GradeState.copyOf
  state?: string;
  _live?: boolean;
}

/** The fields of a request as return_for_revision and set_revision_request take them. */
interface RevisionRequestFields {
  what_to_fix?: string;
  revise_by?: string | null;
  criterion_ids?: string[] | null;
  keep_grade?: boolean;
}

/** The class's requests, oldest first, and by piece then student (shared/data-revisions.ts _revisionsByTime). */
interface RevisionsByTime {
  list: RevisionRequest[];
  byPair: Map<string, Map<string, RevisionRequest[]>>;
}

/** A criterion of a rubric, the fields the revision code reads. */
interface RevisionCriterion {
  id: string;
  checks?: ({ id?: string } | null)[];
}

/** A page of a revision as Demo Mode keeps it. */
interface RevisionPage {
  path: string;
  thumb_path: string;
  bytes?: number | null;
  thumb_bytes?: number | null;
  width?: number | null;
  height?: number | null;
  sha256?: string | null;
}

/** A handed-in submission, the fields the revision code reads. */
interface RevisionSubmission {
  id?: string;
  state?: string;
  enrollment_id?: string;
  assessment_id?: string;
  version?: number;
}

/** The server's answer to a revision write (shared/data.ts _writeRpc, through the outbox). */
interface RevisionRpcAnswer {
  data?: unknown;
  error?: { code?: string; message?: string } | null;
  refused?: boolean;
}

/** One of Demo Mode's sample requests (shared/seed-data.js). */
interface RevisionSeed {
  assessment_id: string;
  enrollment_id: string;
  what_to_fix: string;
  revise_by?: string | null;
  criterion_ids?: string[];
  created_at: string;
}

/** One cell of the class's grades: a student's entries and ticks on one piece (shared/data-server-rows.ts _gradeCells). */
interface RevisionCell {
  entries: unknown[];
  checks: unknown[];
}

/* ── s/question-kinds.ts ────────────────────────────────────── */

/** The options a teacher sets on a reflection question. */
interface QkOptions {
  required?: boolean;
  levels?: number;
  statements?: unknown;
  choices?: unknown;
  shuffle?: boolean;
  subtitle?: string;
  long?: boolean;
  other?: boolean;
  multiple?: boolean;
  dropdown?: boolean;
  low?: string;
  high?: string;
}

/** A question of a teacher-built reflection, or of a quiz (the shape the `quiz` route sends). */
interface QkQuestion {
  id: string;
  kind: string;
  prompt?: string;
  multiple?: boolean;
  body?: unknown;
  options?: QkOptions | null;
  choices?: { id: string; text: string }[] | null;
}

/** The part of a questionnaire a question belongs to. */
interface QkPart {
  kind?: string;
  title?: string;
  theme?: string;
}

/** What card() is told about how to draw one question. */
interface QkCardContext {
  prompt?: string | null;
  other?: boolean;
}

/* ── s/bulletins.ts ─────────────────────────────────────────── */

/** One file of a bulletin (s/bulletins.ts readFile). */
interface SBulletinFile {
  id: string;
  kind: string;
  title: string;
  page_count: number;
  position: number;
  paths: string[];
}

/** One bulletin as the page keeps it: the keys the contract names, then what the page adds. */
interface SBulletin {
  id: string;
  kind: string;
  body: string;
  link_url: string | null;
  link_title: string | null;
  pinned: boolean;
  pinned_until: string | null;
  assessment_id: string | null;
  reactions_on: boolean;
  posted_at: string;
  edited_at: string | null;
  files: SBulletinFile[];
  seen_at: string | null;
  reaction: string | null;
  seen?: boolean;
  fresh?: boolean;
  server?: string | null;
  glide?: boolean;
  pin_done?: boolean;
}

/** A file's signed links, kept for a short time. */
interface SBulletinLinks {
  urls: string[] | null;
  at: number;
  asking: Promise<string[] | null> | null;
}

/** What is held for one student's class (s/bulletins.ts blank). */
interface SBulletinHeld {
  student: string;
  state: string;
  list: SBulletin[];
  fresh: Record<string, boolean>;
  told: Record<string, boolean>;
  retry: Record<string, boolean>;
  want: Record<string, string | null>;
  sending: Record<string, boolean>;
  news: Record<string, number>;
  at: number;
  error: string;
  pictures: Record<string, string[]>;
  links: Record<string, SBulletinLinks>;
  urls: string[];
  drawn: Record<string, boolean> | null;
  decided?: boolean;
}

/** The answer of a bulletin route, or the page's own stand-in for none. */
interface SBulletinAnswer {
  ok: boolean;
  error?: string;
  bulletins?: Record<string, unknown>[];
  new?: { enrollment_id?: string; count?: unknown }[];
  reaction?: unknown;
  seen?: number;
  pages?: { page?: unknown; url?: unknown }[];
}

/** The student page's state, the fields the Bulletins files read. */
interface SBulletinsPageState {
  demo?: boolean;
  page: { student: { id: string } };
  screen?: string;
  tab?: string;
  sendAsk?: unknown;
  settings?: unknown;
  logout?: unknown;
  bulletinFile?: string | null;
  bulletinPage?: number;
}

/** The kept answer of `bulletins`, by student, for the next open of a class. */
interface SBulletinKept {
  res: SBulletinAnswer;
  told: Record<string, boolean>;
}

/** Where the Bulletins tab gets a page's picture (s/bulletins-view.ts attach). */
interface SBulletinSource {
  known: (fid: string, i: number) => string;
  load: (fid: string, i: number) => Promise<string>;
}

/** The file watcher s/seen-watch.ts gives back. */
interface SBulletinSeenWatcher {
  stop: () => void;
  lookAgain: () => void;
  tell: () => Promise<void>;
}

/** What s/bulletins.ts asks of s/bulletins-view.ts. */
interface SBulletinsViewApi {
  PAGE_URL: RegExp;
  linkOf: (url: string) => { href: string } | null;
  placeAsk: (box: Element, card: Element) => void;
  fitTabs: (root: Element | null) => void;
  fitPin: (root: Element | null) => void;
  fitViewer: (root: Element | null) => void;
  attach: (root: Element, source: SBulletinSource) => void;
}

/** The student page's object, the members s/bulletins.ts uses and adds. */
interface SBulletinsPageApi {
  addScreens: (screen: SBulletinsScreen) => void;
  askClass: (route: string, body: object, student: string) => Promise<SBulletinAnswer>;
  sessionRefused: (res: { ok: boolean; error: string }) => void;
  later: (fn: () => void) => boolean;
  paint: (focus?: string) => void;
  repaintPage: () => void;
  whileCurrent: <T>(p: Promise<T>) => Promise<T>;
  bulletinsWith: (mine: { enrollment?: string } | null | undefined, pageAsked: Promise<unknown>) => Promise<unknown>;
  openingTab: (student: string) => string;
  bulletinsPlace: () => void;
  bulletinsOf: (state: SBulletinsPageState | null | undefined) => unknown;
  bulletinNews: (state: SBulletinsPageState | null | undefined) => Record<string, number> | null;
}

/** The browser window with what s/bulletins.ts reads off it. */
interface SBulletinsWindow extends Window {
  StudentPage: SBulletinsPageApi;
  StudentSeenWatch: {
    tabHidden: () => boolean;
    watch: (opts: SBulletinWatchOpts) => SBulletinSeenWatcher;
  };
  WebsiteAsk: {
    open: (opts: object) => Element | null;
    close: () => void;
  };
  StudentBulletinsView: SBulletinsViewApi;
  /** Demo Mode's bulletins as the teacher's Demo Mode kept them on this device (s/student-data.ts). */
  StudentData?: { demoBulletins?: (store: Storage) => unknown };
}

/** What s/bulletins.ts hands s/seen-watch.ts to watch the bulletins on screen. */
interface SBulletinWatchOpts {
  attr: string;
  max: number;
  live: () => boolean;
  ready: () => boolean;
  unseen: () => string[];
  mark: (ids: string[]) => void;
  send: (ids: string[]) => Promise<void>;
}

/** The screen s/bulletins.ts registers with the student page (SP.addScreens). */
interface SBulletinsScreen {
  file: string;
  render: object;
  click: (act: string, el: Element) => void;
  drawn: (root: HTMLElement, state: SBulletinsPageState) => void;
  share: (state: SBulletinsPageState) => void;
  test: {
    bulletins: () => SBulletinHeld;
    bulletinSource: SBulletinSource;
    setBulletinAnswer: (fn: ((route: string, body: object) => unknown) | null) => void;
    tellBulletinsSeen: () => Promise<void>;
  };
}

/* ── s/bulletins-view.ts ────────────────────────────────────── */

/** What the Bulletins tab draws from (view.bulletins). */
interface SBulletinsModel {
  list?: SBulletin[];
  pictures?: Record<string, string[]>;
  now?: number | Date;
  preview?: boolean;
}

/** The view the tab is drawn in: the bulletins, the class and the pieces a reminder can link to. */
interface SBulletinsView {
  bulletins?: SBulletinsModel;
  course?: { teacherName?: string };
  work?: SvPiece[];
}

/** What the student chose to look at, the fields the Bulletins tab reads and sets. */
interface SBulletinsUi {
  tab?: string;
  bulletinFile?: string | null;
  bulletinPage?: number;
}

/** The options of attach and fitViewer. */
interface SBulletinsAttachOpts {
  scrollRoot?: HTMLElement | null;
  open?: { file: string; page: number };
}

/** The window, with the page view the Bulletins tab asks for a piece's band. */
interface SBulletinsViewWindow {
  StudentPageView?: {
    bandHtml?: (piece: SvPiece, view: SBulletinsView) => string;
    segmentOf?: (piece: SvPiece, view: SBulletinsView) => unknown;
  };
}

/* ── s/handouts.ts ──────────────────────────────────────────── */

/** One page of a handout as kept on this device: its blob: address, and the picture. */
interface HoPage {
  url: string;
  blob?: Blob | null;
}

/** The Open as PDF, Print or Save to Phone choice on a handout. */
interface HoOut {
  state: string;
  how: string;
  what?: string;
}

/** A handout's original PDF, once asked for (migration 2026112408). */
interface HoOriginal {
  state: string;
  url?: string;
  at?: number;
  blob?: Blob | null;
  getting?: Promise<Blob | null> | null;
}

/** What is kept of one handout for the session (s/handouts.ts `kept`). */
interface HoKept {
  student: string;
  piece: string;
  links: string[] | null;
  linksAt: number;
  asking: Promise<string[] | null> | null;
  getting: Record<number, Promise<string> | undefined>;
  pages: HoPage[];
  missed: Record<number, boolean>;
  count: number;
  failed: boolean;
  failedAt: number;
  out: HoOut | null;
  original: HoOriginal | null;
}

/** One page of a `handout-links` answer. */
interface HoLink {
  page?: unknown;
  url: string;
}

/** What a handout route is asked: whose card, which piece, which handout. */
type HoBody = {
  enrollment_id: string;
  assessment_id: string;
  resource_id: string;
};

/** How a test answers a handout route itself. */
type HoAnswerFn = (route: string, body: HoBody) => StudentRouteReply | Promise<StudentRouteReply>;

/** Where a card's carousel gets a handout's pages (s/page-carousel.ts). */
interface HoSource {
  known: (id: string, i: number) => string;
  load: (piece: string, id: string, i: number) => Promise<string>;
}
