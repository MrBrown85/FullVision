// Shapes for batch 12 of the strict-types work: the phone's student profile
// (teacher-mobile/student-detail.ts, grade-photos.js), the student page's feedback and data
// files (s/feedback.ts, s/student-data.ts), the photo queue and Restore Class from Backup.
// They list the fields those files read. The shared client shapes (FvStudent, FvAssessment,
// FvObservation, FvScoreEntry) are in data-shapes.d.ts. A field a file reads in two spellings
// is declared in both, optional, as the code reads it. No running code reads this file.

/** A question of a questionnaire, as the phone's profile reads it. */
interface SdQuestion {
  id: string;
  kind: string;
  prompt?: string;
  core_ids?: string[];
  teacher_only?: boolean;
}

/** A student's answer: words, a number, or JSON (a list, or a scale's levels and reasons). */
interface SdAnswer {
  text?: string | null;
  num?: number | null;
  json?: string[] | import('./strict/L1-09').SvJsonObject | null;
}

/** One question with the answer to it (null when skipped). */
interface SdItem {
  q: SdQuestion;
  v: SdAnswer | null;
}

/** One submission (StudentVoice.entries). */
interface SdEntry {
  qid: string;
  kind: string;
  title?: string;
  period: number | null;
  at?: string;
  items: SdItem[];
}

/** About Me, placed by name; `rest` holds the answers nothing places. */
interface SdAbout {
  at?: string;
  say?: SdItem;
  languages?: SdItem;
  learns?: SdItem;
  goodAt?: SdItem;
  hard?: SdItem;
  goal?: SdItem;
  outside?: SdItem;
  note?: SdItem;
  rest?: SdItem[];
}

/** The newest Goal Check-In. */
interface SdCheckin {
  at?: string;
  status: SdItem | null;
  next: SdItem | null;
  core: SdItem | null;
  coreGoal: SdItem | null;
}

/** What StudentVoice.profile gives. */
interface SdVoice {
  about: SdAbout | null;
  checkin: SdCheckin | null;
  reflections: SdEntry[];
}

/** What the profile page is drawn from (renderDetail passes it to _profileHtml). */
interface SdProfileIn {
  st: FvStudent;
  cid: string;
  badges: string;
  voice: SdVoice | null;
  list: SdEntry[];
  obs: FvObservation[];
  allObs: FvObservation[];
  obsHtml: (ob: FvObservation) => string;
  assessHtml: string;
  compsHtml: string;
}

/** A reporting term as the class's settings hold it: either spelling of its dates. */
interface SdSettingsTerm {
  ordinal?: unknown;
  label?: unknown;
  starts_on?: unknown;
  startsOn?: unknown;
  ends_on?: unknown;
  endsOn?: unknown;
}

/** A term's dates, as the profile filters observations by them. */
interface SdTerm {
  startsOn?: string;
  endsOn?: string;
}

/** A questionnaire, as the profile lists the ones a student has not answered. */
interface SdQnr {
  id: string;
  title?: string;
}

/** A folder of competencies with its sections (getGroupedSections). */
interface SdGroupInfo {
  group: { id: string; label?: string; name?: string };
  sections: FvSection[];
}

/** The work shown for a student on a piece: their own send, or (on a One per Group piece) the group's, as one answer. */
interface PhoneWorkAnswer extends FvWorkSubmission {
  group?: boolean;
  sender?: string;
  /** Each member's own send, as GraderWorkSub's. */
  parts?: FvWorkSubmission[];
}

// ── s/feedback.ts: the student page's feedback, reflections, revisions and See Your Work ──

/** One mark a teacher made on a page (a tick, a note, a pen or highlight stroke). */
interface FbMark {
  id: string;
  type: string;
  x?: number;
  y?: number;
  color?: string;
  width?: number;
  text?: string;
  points?: number[][];
}

/** A page's marks: the copy given to the student, or the teacher's working copy. */
interface FbMarks {
  v: number;
  marks: FbMark[];
}

/** One page of Demo Mode's sample work. */
interface FbSamplePage {
  file_id: string;
  page: number;
  image: string;
  given: FbMarks | null;
  working: FbMarks | null;
}

/** Demo Mode's sample for one piece: its pages, and whether the student sees the marks. */
interface FbSample {
  see: boolean;
  handedIn?: string;
  pages: FbSamplePage[];
}

/** A reflection, as Demo Mode keeps it and as the `feedback` reply sends it (`only_me` and `sense_now_at` are Demo Mode's). */
interface FbReflection {
  makes_sense: string | null;
  question: string | null;
  plan: string | null;
  went_well: string | null;
  sent_at: string | null;
  answer: string | null;
  answered_at: string | null;
  only_me?: boolean;
  sense_now: string | null;
  sense_now_at?: string | null;
  follow_up: string | null;
  follow_up_answer: string | null;
  follow_up_answered_at: string | null;
  answer_new?: boolean;
}

/** What a student sends in `reflect` and `reply`. */
interface FbSent {
  makes_sense: string;
  question: string | null;
  plan: string | null;
  went_well: string | null;
  sense_now: string;
  follow_up: string | null;
}

/** What the routes of s/feedback.ts are asked: the card routes' body, and the piece a reflection or reply is on. */
interface FbBody extends StudentRouteBody {
  assessment_id?: string;
  reflection?: FbSent;
  reply?: FbSent;
}

/** A grade with its version, as a revision keeps the first one. */
interface FbGrade extends SvGrade {
  v?: number;
}

/** A revision as Demo Mode keeps it (demoRevisions). */
interface FbDemoRevision extends StudentDemoRevision {
  what_to_fix: string;
  criterion_ids: string[];
  asked_at: string;
  first_grade: FbGrade | null;
}

/** A revision as the page reads it (`feedback`'s `revision`). */
interface FbRevisionReply {
  state: string;
  what_to_fix: string;
  revise_by: string | null;
  criterion_ids: string[];
  keep_grade: boolean;
  grade_hidden: boolean;
  first_version: number;
  first_sent_at: string;
  first_grade: FbGrade | null;
  revision_version: number | null;
  revision_sent_at: string | null;
  revision_note: string | null;
  revision_late: boolean | null;
  asked_at: string;
  first_thumbs: string[];
  thumbs: string[];
}

/** One piece in the `feedback` reply the page reads. */
interface FbEntry {
  id: string;
  marks: { pages: number; notes: number } | null;
  revision: FbRevisionReply | null;
  reflection: FbReflection | null;
}

/** The `feedback` reply the page reads. */
interface FbReply {
  ok?: boolean;
  v?: number;
  reflect_on_feedback?: boolean;
  show_my_learning?: boolean;
  assessments: FbEntry[];
  last_plan: { assessment_id: string; plan: unknown; sent_at: string | null } | null;
}

/** The `feedback` reply kept on the page's state, with the student it is for. */
interface FbHeld {
  student: string;
  reply: FbReply;
}

/** The `group-work` reply kept on the page's state. */
interface FbGroups {
  ok?: boolean;
  assessments: NonNullable<SvReplyGroups['assessments']>;
}

/** A revision's pages as blob: addresses, for one piece. */
interface FbPages {
  key: string;
  ready: boolean;
  first: string[];
  revision: string[];
}

/** The revision pages kept on the page's state, with the student they are for. */
interface FbPagesHeld {
  student: string;
  byId: Record<string, FbPages>;
}

/** One page's link in a `file-links` or `group-links` reply. */
interface FbLink {
  file_id: string;
  url: string;
  thumb_url?: string;
  version?: number;
  page?: number;
  mine?: boolean;
  submission_id?: string;
}

/** A `file-links` or `group-links` reply. */
interface FbLinksReply {
  ok?: boolean;
  files?: FbLink[];
}

/** A `markup` reply: the given marks on each page. */
interface FbMarkupReply {
  ok?: boolean;
  files?: { file_id: string; marks?: FbMarks | null }[];
}

/** A page to show: its picture and the marks on it. */
interface FbShownPage {
  url: string;
  marks: FbMarks | null;
}

/** What s/send.ts tells s/feedback.ts after a revision or a group's work went in or came out. */
interface FbChange {
  sent?: boolean;
  unsent?: boolean;
  version?: number;
  sent_at?: string;
  note?: string;
  late?: boolean;
}

/** What s/feedback.ts adds to StudentPage. */
interface StudentPageExtras {
  feedbackOf: (state: StudentPageState | null | undefined) => FbReply | null;
  feedbackSeen: (ids: string[]) => Promise<unknown>;
  groupOf: (state: StudentPageState | null | undefined) => FbGroups | null;
  feedbackAsk: (route: string, body: FbBody | null | undefined) => Promise<StudentRouteReply>;
}

// ── s/student-data.ts: the student's own page data, from the server's `page` reply ──

/** A criterion in a rubric row of the reply; level_N_value is the open key. */
interface SdSrvCriterion {
  id?: string;
  name?: string;
  weight?: number | null;
  tag_ids?: string[];
  [field: string]: unknown;
}

/** A rubric row of the reply. */
interface SdSrvRubric {
  id?: string;
  criteria?: SdSrvCriterion[];
}

/** One piece in the reply, as fromServer reads it. */
interface SdSrvRow {
  id?: string;
  title?: string;
  date?: string | null;
  due_date?: string | null;
  score_mode?: string;
  max_points?: number | null;
  quiz_dropped_points?: number | null;
  weight?: number | null;
  tag_ids?: string[];
  rubric_id?: string | null;
  status?: string | null;
  returned_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  seen_at?: string | null;
  description?: string | null;
  module_name?: string | null;
  category_name?: string | null;
  category_percent?: number | null;
  category_id?: string | null;
  core_competencies?: Array<{ id?: unknown; name?: unknown }>;
  grade?: SvGrade | null;
  previous?: SvGrade | null;
}

/** A competency in the reply's `tags`. */
interface SdSrvTag {
  label?: string;
  code?: string;
  i_can?: string[];
}

/** One class in the reply's `classes`. */
interface SdSrvClass {
  enrollment_id?: string;
  course?: { name?: string; block?: string };
  to_do?: unknown;
}

/** The `page` reply, as fromServer reads it. */
interface SdSrvReply {
  course?: {
    id?: string;
    name?: string;
    block?: string;
    grading_system?: string;
    grading_scale?: unknown;
  };
  student?: { enrollment_id?: string; first_name?: string };
  rubrics?: SdSrvRubric[];
  assessments?: SdSrvRow[];
  show_my_learning?: boolean;
  learning?: SdSrvLearning;
  tags?: Record<string, SdSrvTag> | null;
  classes?: SdSrvClass[];
}

/** A rubric as the screens read it. */
interface SdRubric {
  id: string;
  criteria: Array<{
    id: string;
    name: string;
    weight: number | null;
    levelValues: Record<number, number>;
    tagIds: string[];
  }>;
  tagIds?: string[];
}

/** A piece as the screens read it. */
interface SdPiece {
  id: string;
  title: string;
  date: string;
  dueDate: string;
  scoreMode: string;
  maxPoints: number | null;
  quizDroppedPoints: number;
  weight: number | null;
  tagIds: string[];
  rubricId: string;
  status: string | null;
  returnedAt: string;
  created_at: string;
  description: string;
  moduleName: string;
  categoryName: string;
  categoryPercent: number | null;
  coreCompetencies: Array<{ id: unknown; name: unknown }>;
  updated: boolean;
  unseen: boolean;
  categoryId: string | null;
}

/** A level on one competency or criterion of a returned grade. */
interface SdLevel {
  id: string;
  value: number | null;
  modifier: number;
}

/** A returned grade, named fields only. */
interface SdGrade {
  value: number | null;
  outOf: number | null;
  comment: string;
  tagScores: SdLevel[];
  rubricScores: SdLevel[];
  modifier?: number | null;
}

/** A score entry as calc.js reads it. */
interface SdScoreEntry {
  assessmentId: string;
  tagId: string;
  score: number | null;
  date: string;
  note: string;
  mod?: number;
  outOf?: number | null;
}

/** What the Demo Mode store gives: the device's local storage, read only. */
interface SdStore {
  getItem(key: string): string | null;
}

/** A calculation setting list of a class that shows My Learning (learning.config). */
interface SdConfig {
  show_my_learning: boolean;
  calcMethod?: string;
  decayWeight?: number | null;
  recentScoreLimit?: number | null;
  roundPercent?: boolean;
  levelOrder?: string;
  gradingScale?: Record<string, unknown>;
  categoryWeights?: Record<string, unknown>;
  reportingTerms?: unknown[];
  foldersCountAsOne?: boolean;
  coursesCountEqually?: boolean;
}

/** A competency folder on My Learning. */
interface SdGroup {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  displayOrder: number;
  countsAsOne: boolean;
}

/** A course (learning-map column) on My Learning. */
interface SdSubject {
  id: string;
  name: string;
  sortOrder: number;
}

/** A competency on My Learning. */
interface SdTag {
  id: string;
  code: string;
  label: string;
  text: string;
  i_can_statements: string[];
  bank_id: string | null;
  subject: string;
  name: string;
  sortOrder: number;
}

/** A section of the learning map on My Learning. */
interface SdSection {
  id: string;
  subject: string;
  name: string;
  shortName: string;
  groupId: string | null;
  competencyGroupId: string | null;
  tags: SdTag[];
  sortOrder: number;
  outcome: SdTag | null;
}

/** A competency as the Next Step rule reads it (teacher/comment-bank.ts's comps). */
interface SdComp {
  level: number;
  scores?: unknown[];
  bankId?: string | null;
}

/** A file on a bulletin the teacher's Demo Mode keeps. */
interface SdKeptFile {
  id: string;
  status?: string;
  kind?: string;
  title?: unknown;
  page_count?: unknown;
  position?: unknown;
  paths?: unknown;
}

/** A bulletin the teacher's Demo Mode keeps. */
interface SdKeptBulletin {
  id: string;
  kind?: string;
  body?: unknown;
  link_url?: unknown;
  link_title?: unknown;
  pinned?: unknown;
  pinned_until?: unknown;
  assessment_id?: unknown;
  reactions_on?: unknown;
  posted_at: string;
  edited_at?: unknown;
  files?: SdKeptFile[];
}

/** What gb-bulletins-sci8 holds. */
interface SdKept {
  bulletins?: SdKeptBulletin[];
  seen?: Record<string, unknown>;
  reactions?: Record<string, Record<string, unknown>>;
}

/** A competency of a section in the reply's `learning`. */
interface SdSrvLTag {
  id?: string;
  code?: string;
  label?: string;
  i_can_text?: string;
  i_can_statements?: string[];
  bank_id?: string | null;
  display_order?: unknown;
}

/** The class's calculation settings in the reply's `learning` (get_class_bundle's own shape). */
interface SdSrvLCourse {
  calc_method?: unknown;
  decay_weight?: unknown;
  recent_score_limit?: unknown;
  round_percent?: unknown;
  level_order?: unknown;
  grading_scale?: unknown;
  category_weights?: unknown;
  reporting_terms?: unknown;
  folders_count_as_one?: unknown;
  courses_count_equally?: unknown;
  grade_level?: unknown;
  timezone?: unknown;
}

/** A competency folder in the reply's `learning`. */
interface SdSrvLGroup {
  id?: unknown;
  name?: unknown;
  color?: unknown;
  display_order?: unknown;
  counts_as_one?: unknown;
}

/** A course of the learning map in the reply's `learning`. */
interface SdSrvLSubject {
  id?: unknown;
  name?: unknown;
  display_order?: unknown;
  sections?: SdSrvSection[];
}

/** A category in the reply's `learning`. */
interface SdSrvLCategory {
  id?: unknown;
  name?: unknown;
  weight?: unknown;
  display_order?: unknown;
  calc_mode?: unknown;
}

/** One Next Step sentence set, by section, in the reply's `learning`. */
interface SdSrvLNextStep {
  Emerging?: unknown;
  Developing?: unknown;
  Proficient?: unknown;
  sensitive?: unknown;
}

/** The `learning` of a `page` reply for a class that shows My Learning (my-learning-contract.md). */
interface SdSrvLearning {
  course?: SdSrvLCourse | null;
  competency_groups?: SdSrvLGroup[];
  subjects?: SdSrvLSubject[];
  categories?: SdSrvLCategory[];
  section_overrides?: Record<string, { level?: unknown; date?: unknown } | null> | null;
  next_steps?: Record<string, SdSrvLNextStep | null> | null;
  rubric_tags?: Record<string, unknown> | null;
}

/** A category as My Learning's What Makes Up Your Grade reads it. */
interface SdCategory {
  id: string;
  name: string;
  weight: number | null;
  displayOrder: number;
  calcMode: string;
}

/** A section of a course in the reply's `learning`. */
interface SdSrvSection {
  id?: string;
  name?: string;
  tags?: SdSrvLTag[];
  competency_group_id?: string | null;
  display_order?: unknown;
}
