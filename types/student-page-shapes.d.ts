type StudentAppSession = import('../s/app.ts').StudentAppSession;

// Shapes for s/app.ts and s/page-view.ts (the student page), written so those files pass
// `tsc --strict`. The student page gets its data from the student-submit edge function, not
// from the teacher's cache, so these differ from data-shapes.d.ts: a `page` reply is read by
// s/student-data.ts, and shared/student-view.ts turns it into the view s/page-view.ts draws
// (SvView below; the field list is in student-view.js's build()). Where a server payload is
// open-ended it keeps `any`. No running code reads this file.

/** The writing model's own document (shared/writing-model.ts): its marks are only ever true, so it fits the model's functions and WritingDoc fits it only by a cast. */
type WmDoc = ReturnType<typeof WritingModel.empty>;

/** The reply of one student-submit card route (supabase/functions/student-submit/card-routes.ts), as the page reads it. */
interface StudentRouteReply {
  ok: boolean;
  error?: string;
  kind?: string;
  check?: string;
  token?: string;
  expires?: string | null;
  enrollment?: string;
  student?: { first_name?: string; enrollment_id?: string } | null;
  course?: { name?: string; block?: string } | null;
  also_present?: unknown;
  retry_after?: number;
  /** What a route adds that this page reads by name (a page reply's assessments, a `seen` list, the lock, …). */
  questionnaires?: StudentFormRow[];
  submitted_at?: string;
  retry_after_s?: number;
  parts?: SqPart[];
  context?: Record<string, unknown>;
  session_token?: string | null;
  expires_at?: string | null;
  enrollment_id?: string;
  assessments?: Array<StudentPageAssessment & { sent?: StudentWorkSent | null }>;
  files?: StudentSendFileLink[];
  team?: TeamServerState;
  reflection?: FbReflection;
  url?: string;
  pages?: HoLink[];
  original?: boolean;
  closed_on?: string;
  finish_by?: string;
  late?: boolean;
  missing?: string[];
  opens_on?: string;
  reflect_on_feedback?: boolean;
  replayed?: boolean;
  room?: number;
  send_work?: boolean;
  sent_at?: string;
  state?: string;
  submission_id?: string;
  tries_left?: number;
  version?: number;
  /** The quiz routes: quiz, quiz-save, quiz-result and the list (s/quiz.ts, s/quiz-model.ts, s/quiz-fix.ts). */
  quiz?: { tries: number; tries_left: number | null; closed: boolean; closes_on: string | null };
  /** The quiz route's try; quiz-send answers with just the try's number. */
  try?:
    { number: number; sent: boolean; started_at: string | null; sent_at: string | null; reopened: boolean } | number;
  questions?: StudentQuizRawQuestion[];
  answers?: Record<string, unknown>;
  quizzes?: StudentQuizListRow[];
  sent_tries?: number;
  can_answer?: boolean;
  can_try_again?: boolean;
  /** Each question's version, and the ids of those changed since the student last saw them. */
  versions?: Record<string, number>;
  changed?: string[];
  corrections?: { back: string; sent?: boolean; closed?: boolean };
  question_id?: string;
  saved_at?: string;
  returned?: boolean;
  shows?: string;
  total?: { earned: number; possible: number };
  /** The answers wait for a classmate (Writes Later). */
  wait?: boolean;
  /** A quiz picture's route. */
  description?: string;
  /** An original file's route. */
  upload_url?: string;
  /** The writing route: the sends so far, and the draft. */
  sent?: StudentWritingSent[];
  draft?: { body: import('./strict/L0-04').WritingDoc; rev: number; saved_at?: string } | null;
  rev?: number;
  deleted?: boolean;
  chars?: number;
  classes?: Array<{
    enrollment_id: string;
    student: { first_name: string };
    course: { name: string; block: string };
    to_do: number;
  }>;
}

/** One question as the quiz routes send it, before the page reads it (s/quiz-model.ts questionFrom). */
interface StudentQuizRawQuestion {
  id?: string;
  number?: number;
  kind?: string;
  prompt?: string;
  points?: number;
  multiple?: boolean;
  choices?: { id: string; text: string }[] | null;
  body?: unknown;
  passage?: unknown;
  picture?: unknown;
  answer?: unknown;
  accepted?: unknown[];
  your_answer?: unknown;
  result?: string | null;
  level?: number;
  note?: string | null;
  why?: string | null;
  can_fix?: boolean;
  fix?: { answer?: unknown; why?: string | null } | null;
}

/** One row of the quiz list route (s/quiz.ts itemsFrom). */
interface StudentQuizListRow {
  assessment_id?: string;
  tries_left?: number | null;
  can_answer?: boolean;
  closed?: boolean;
  has_open_try?: boolean;
  writes_on?: string | null;
  opens_on?: string | null;
}

/** One send of writing in the writing route's reply. */
interface StudentWritingSent {
  body?: import('./strict/L0-04').WritingDoc;
  comments?: { start: number; end: number; text?: string }[];
}

/** A class a signed-in student has opened on this device: the Switch Class list. */
interface StudentClassEntry {
  enrollmentId: string;
  name: string;
  block: string;
  news?: number;
}

/** One level in a sample grade: a competency's, or a rubric criterion's (then with Went Beyond and the line for one student). */
interface StudentDemoLevel {
  value: number | null;
  modifier: number;
  comment: string | null;
  beyond?: string | null;
  own?: string;
}

/** A sample grade as the teacher holds it, before it is copied into the reply's shape. */
interface StudentDemoGrade {
  score: { value: number | null; comment: string; modifier?: number };
  tag_scores?: Array<StudentDemoScoreRow & { tag_id: string }>;
  rubric_scores?: Array<StudentDemoScoreRow & { criterion_id: string }>;
}

/** One piece of work in a demo class: the teacher's working copy and its Draft or Returned record. */
interface StudentDemoWork {
  id: string;
  title: string;
  date: string;
  due_date?: string;
  tag_ids?: string[];
  unit?: string;
  category?: string;
  about?: string;
  core?: string[];
  resources?: Array<{ id: string; kind: string; title: string; url: string | null; page_count: number | null }>;
  score_mode?: string;
  max_points?: number;
  status?: string;
  rubric_id?: string;
  working?: StudentDemoGrade;
  ret?: {
    is_draft: boolean;
    returned_at: string | null;
    returned_copy: StudentDemoGrade | null;
    previous_copy?: StudentDemoGrade;
    updated_at?: string;
    seen_at?: string;
  };
}

/** One class of a demo student's sample page. */
interface StudentDemoClass {
  student: { enrollment_id: string; first_name: string };
  course: { id: string; name: string; block: string; grading_scale: null; teacher_name: string };
  categories?: Array<{ name: string; weight: number }>;
  rubrics: Array<{ id: string; name: string; style: string; criteria: unknown[] }>;
  work: StudentDemoWork[];
}

/** What the card routes are asked: the fields this page sends, and any other a route takes. */
interface StudentRouteBody {
  code?: string;
  password?: string;
  birthday?: string;
  student_number?: string;
  session?: string;
  enrollment_id?: string;
  assessment_ids?: string[];
  questionnaire_id?: string;
  /** The quiz routes (s/quiz.ts). */
  new_try?: boolean;
  question_id?: string;
  answer?: unknown;
  version?: number;
  picture_id?: string;
  fixes?: unknown;
  [field: string]: unknown;
}

/** One questionnaire in a `forms` list (s/questionnaire.ts). */
interface StudentFormRow {
  id: string;
  state?: string;
  sent_at?: string;
}

/** One sample score row of a demo grade, as the teacher holds it. */
interface StudentDemoScoreRow {
  value: number | null;
  modifier?: number;
  comment?: string | null;
  beyond?: string | null;
  own?: string;
}

/** What s/student.ts's StudentPage holds that the other student-page files add to it (each by assignment). */
interface StudentPageExtras {
  demoFeed: (isoDay: (offset: number) => string) => StudentDemoWork[];
  demoQuiz: (isoDay: (offset: number) => string) => StudentDemoWork[];
  quizLetGo: () => void;
  quizHeld: (enrollment: string) => boolean;
  viewOf: (state: StudentPageState) => SvView | null;
  demoFormList: (isoDay: (offset: number) => string) => { questionnaires: StudentFormRow[] };
  demoFormKind: (id: string) => string;
  demoForms: () => { questionnaires: StudentFormRow[] };
  bulletinsWith: (session: StudentAppSession, asked: Promise<StudentRouteReply>) => Promise<StudentRouteReply>;
  quizzesWith: (session: StudentAppSession, asked: Promise<StudentRouteReply>) => Promise<StudentRouteReply>;
  openingTab: (enrollment: string) => string;
  bulletinsPlace: () => void;
  pageOpened: () => Promise<void>;
  warmHandouts: () => void;
  pageBack: () => void;
  askClass: (route: string, body: StudentRouteBody | undefined, enrollment?: string) => Promise<StudentRouteReply>;
  formsOf: (state: StudentPageState) => { questionnaires: StudentFormRow[] } | null;
  formSent: (form: { student: string; id: string }, res: StudentRouteReply) => Promise<void>;
  formMessage: (route: string, res: StudentRouteReply) => string;
  formSessionOver: (route: string, res: StudentRouteReply) => boolean;
  repaintPage: () => void;
  sessionRefused: (res: StudentRouteReply) => void;
  checkSession: () => void;
  /** Assignments and My Learning read again when the student looks back (s/page-reread.ts calls these). */
  reread: { forms: () => void; formsAt: () => number };
  iconCount: (on?: boolean) => boolean | null | undefined;
}

/** The student page's object, with what the other files add to it. */
type StudentPageFull = typeof StudentPage & StudentPageExtras;

/** A BarcodeDetector as s/app.ts uses it: the one call. */
interface StudentQrReader {
  detect: (video: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

/** One level row of a view: a competency or a rubric criterion with its level. */
interface SvRow {
  id: string;
  name: string;
  level: number | null;
  text: string;
  comment: string;
  beyond?: string;
  toward?: string[];
  descriptors?: string[];
  checks?: SvCheck[];
  levelName?: string;
  descriptor?: string;
  shown?: SvCheck[];
  next?: { level: number; name: string; descriptor: string; checks: SvCheck[] } | null;
  goal?: string;
  whole?: Array<{ level: number; name: string; descriptor: string; checks: SvCheck[]; you?: boolean }>;
  was?: string;
  wasLevel?: number | null;
  /** A line the teacher wrote for this student alone, on pair or group work (s/row-owner.ts). */
  own?: string;
  /** Whose mark this row is on pair or group work: 'you' or 'group' (s/row-owner.ts). */
  whose?: string;
}

/** A rubric box a criterion can tick. */
interface SvCheck {
  id: string;
  level: number | null;
  label: string;
  ticked: boolean;
}

/** A piece's rubric, as the view holds it. */
interface SvRubric {
  id: string;
  name: string;
  style: string;
  rows: SvRow[];
}

/** What a piece got: its words, and for a level or points the 1-4 band its colour comes from. */
interface SvResult {
  kind: 'level' | 'points' | 'complete' | 'none';
  text: string;
  word: string;
  level?: number;
  points?: string;
  outOf?: string;
  factor?: number;
  percent?: string;
  bar?: number;
  was?: string;
}

/** A handout, link or file on a piece (student-view.js resourcesOf). */
interface SvResource {
  id: string;
  kind: 'handout' | 'link' | 'file';
  title: string;
  pages?: number;
  url?: string;
  host?: string;
  type?: string;
}

/** What a piece takes and what is in (student-view.js sendOf). */
interface SvSend {
  takes: string;
  kinds: Record<string, unknown> | null;
  open: boolean;
  closesOn: string;
  lateNow: boolean;
  sent: {
    at: string;
    pages: number;
    late: boolean;
    note: string;
    byTeacher: boolean;
    onPaper: boolean;
    grading: boolean;
    canChange: boolean;
    canSend: boolean;
    teacherPages: number;
    thumbs: string[];
  } | null;
}

/** A revision asked for on a piece (student-view.js revisionView). */
interface SvRevision {
  state: string;
  whatToFix: string;
  reviseBy: string;
  criteria: string[];
  firstSentAt: string;
  sentAt: string;
  note: string;
  late: boolean;
  askedAt: string;
  firstThumbs: string[];
  thumbs: string[];
  before: {
    result: SvResult;
    rows: Array<{
      name: string;
      before: string;
      beforeLevel: number | null;
      after: string;
      level: number | null;
      same: boolean;
    }>;
  } | null;
}

/** The student's own reflection on a returned piece. */
interface SvReflection {
  makesSense: string;
  question: string;
  plan: string;
  wentWell: string;
  sentAt: string;
  answer: string;
  answeredAt: string;
  senseNow: string;
  followUp: string;
  followUpAnswer: string;
  followUpAnsweredAt: string;
}

/** One piece of work in a view. */
interface SvPiece {
  id: string;
  title: string;
  date: string;
  dueDate: string;
  kind: 'due' | 'sent' | 'back' | 'missing' | 'excused' | 'revise';
  feedbackOnly: boolean;
  late: boolean;
  returnedAt: string;
  updated: boolean;
  unseen: boolean;
  result: SvResult;
  comment: string;
  competencies: SvRow[];
  rubric: SvRubric | null;
  gradedOn: Array<{ id: string; name: string; iCan: string[] }>;
  created_at: string;
  marks: { pages: number; notes: number } | null;
  pages: number;
  reflection: SvReflection | null;
  plan: { text: string; fromTitle: string } | null;
  group: { members: number; sent: boolean; pages: number; youSent: boolean; sentAt: string } | null;
  revision: SvRevision | null;
  reviseUnseen: boolean;
  unit: string;
  category: { name: string; percent: number | null } | null;
  description: string;
  resources: SvResource[];
  coreCompetencies: Array<{ id: string; name: string }>;
  send: SvSend | null;
  updatedAt?: string;
  /** Set by s/quiz.ts on a piece that is a quiz the student answers on the page. */
  quiz?: boolean;
  quizWord?: string;
  quizReturned?: boolean;
  /** Set by s/quiz-later.ts: the day a Writes Later quiz opens. */
  quizOpensOn?: string;
}

/** One skill on My Learning. */
interface SvSkill {
  id: string;
  name: string;
  level: number;
  text: string;
  code: string;
  iCan: string[];
  pieces: Array<{ id: string; title: string; date: string }>;
  next: { top: boolean; text: string } | null;
}

/** My Learning, as student-view.js learning() builds it. */
interface SvLearning {
  mode: string;
  empty: boolean;
  overall: { text: string; level: number; word: string; letter: { grade: string; pct: string } | null };
  trend: { dir: number; from: string } | null;
  next: { id: string; name: string; text: string } | null;
  categories: Array<{ id: string; name: string; weight: number | null; text: string; level: number }>;
  strongest: SvSkill | null;
  missing: SvPiece[];
  work: SvPiece[];
  groups: Array<{ subject: string; folder: string; skills: SvSkill[] }>;
  steps: Array<{ level: number; name: string; code: string }>;
}

/** What the student page draws: student-view.js's build(). */
interface SvView {
  student: { id: string; firstName: string };
  course: { name: string; block: string; gradingSystem: string; teacherName: string };
  counts: { toDo: number; sent: number; back: number; missing: number };
  work: SvPiece[];
  today: string;
  changes: Array<{ id: string; title: string; why: string }>;
  questionnaires: SvForm[];
  learning: SvLearning | null;
  reflectOn: boolean;
  /** The bulletins the server sent, when the class has them (s/bulletins.ts). */
  bulletins?: any; // any: the teacher's preview (shared/preview-student.ts _bulletinsOf) builds rows short of SBulletin: no seen_at, files without position and paths, posted_at not narrowed past the filter
}

/** One questionnaire in a view (shared/student-view.ts): when it opens, closes and was sent are days or ''. */
interface SvForm {
  id: string;
  title: string;
  line: string;
  minutes: number | null;
  state: string;
  opensOn?: string;
  until?: string;
  sentOn?: string;
}

/** What the student chose to look at: the `ui` s/page-view.ts's header comment lists. */
interface SvUi {
  tab?: string;
  segment?: string;
  pick?: string;
  feedback?: string;
  whole?: boolean;
  compare?: boolean;
  card?: string;
  logout?: boolean;
  settings?: boolean;
  textSize?: string;
  classes?: StudentClassEntry[] | null;
  classOn?: string;
  classNews?: Record<string, number> | null;
  classHold?: string;
  form?: string;
  noResults?: boolean;
  sending?: boolean;
  waiting?: boolean;
  note?: string;
  course?: { name?: string; block?: string } | null;
  iconCount?: { on: boolean; busy: boolean; line: string } | null;
  quizWaiting?: number;
  /** The piece See Your Work is open on, its page, whether the marks are off, and the pages fetched (s/page-work.ts). */
  work?: string;
  workPage?: number;
  marksOff?: boolean;
  workPages?: { id: string; state: string; pages: FbShownPage[]; asked: string | number } | null;
  /** A bulletin's file open full size (s/bulletins-view.ts). */
  bulletinFile?: string | null;
  bulletinPage?: number;
  handout?: string;
  handoutPiece?: string;
  handoutPage?: number;
  handoutMenu?: boolean;
  handoutPages?: SvHandoutPages | null;
}

/** The line one row says (s/page-view.ts rowView). */
interface SvRowLine {
  kind: string;
  title: string;
  sub: string;
  result: string;
  unseen?: string;
  dot?: string;
}

/** Where a piece lives on the page: its tab and, on Assignments, its segment (s/page-view.ts homeOf). */
interface SvHome {
  tab: string;
  segment: string;
}

/** A handout open on the page: its piece and the handout (s/page-view.ts handoutOpen). */
interface SvHandoutOpen {
  piece: SvPiece;
  resource: SvResource;
}

/** A handout's pages as fetched for the page (s/handouts.ts), and the Save or Print choice made on them. */
interface SvHandoutPages {
  id: string;
  state: string;
  pages?: Array<{ url: string }>;
  asked?: string | number;
  missed?: number;
  original?: boolean | null;
  out?: { how: string; state: string; what?: string } | null;
}
