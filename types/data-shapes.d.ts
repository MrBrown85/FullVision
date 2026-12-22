// Shapes shared by shared/data*.js, written so the data layer passes `tsc --strict`.
// Each lists the fields the data layer reads and writes (shared/data.ts's builders:
// _canonicalRosterRowsToStudents, _assessmentFromDetail, _scoreEntryFromCanonical, the
// student-work answers in shared/data-student-work.ts), not the database row, because
// the client objects differ from it. A field the code reads in both spellings
// (course_id || courseId) is declared in both, optional: that is the known two-spellings
// debt, recorded as it is. The index signature lets the rest through (shapes that other
// files add stay legal); tighten it when those files are typed. No running code reads this.

/** The in-memory cache (shared/data.ts `_cache`): two global fields, then one object per course-keyed field. */
type DataCache = {
  courses: Record<string, FvCourse> | null;
  config: Record<string, unknown> | null;
  // Every field below is keyed by course id.
  students: Record<string, FvStudent[]>;
  categories: Record<string, FvCategory[]>;
  assessments: Record<string, FvAssessment[]>;
  scores: Record<string, Record<string, FvScoreEntry[]>>; // course → student → entries
  learningMaps: Record<string, FvLearningMap>;
  courseConfigs: Record<string, import('./strict/L6-30').CourseSettings>;
  modules: Record<string, import('./strict/L5-29').ModuleRow[]>;
  rubrics: Record<string, FvRubric[]>;
  rubricChecks: Record<string, Record<string, string[]>>; // 'sid:aid' → checked check ids
  rubricPrints: Record<string, Record<string, { at: string; hash: string }>>; // 'sid:aid' → when printed
  gradeReturns: Record<string, B20GradeRows>; // cid → aid → sid → row
  gradeReturnsNone: Record<string, boolean>;
  dibels: Record<string, Record<string, Record<string, Record<string, number | null>>>>; // 'sid:aid' → window
  flags: Record<string, Record<string, boolean>>;
  goals: Record<string, Record<string, unknown>>;
  goalDates: Record<string, Record<string, Record<string, string>>>; // sid → section → ISO
  coreSelf: Record<string, Record<string, Record<string, Record<string, import('./strict/L5-29').CoreSelfEntry>>>>; // sid → term → core
  reflections: Record<string, Record<string, unknown>>;
  overrides: Record<string, Record<string, Record<string, DataSectionOverride>>>; // cid → sid → section → override
  statuses: Record<string, Record<string, string>>; // cid → 'sid:aid' → status code
  observations: Record<string, Record<string, FvObservation[]>>;
  termRatings: Record<string, Record<string, Record<string, ReportTermRating>>>; // cid → sid → term → rating
  customTags: Record<string, string[]>;
  observationTemplates: Record<string, FvObsTemplate[]>;
  notes: Record<string, Record<string, string>>;
  reportConfig: Record<string, Record<string, unknown> | null>;
  studentProfileSummaries: Record<
    string,
    Record<string, ReturnType<typeof import('../shared/data-profile-summaries.ts')._normalizeStudentProfileSummary>>
  >;
  withdrawn: Record<string, import('./strict/L5-29').WithdrawnEntry[]>;
  v2Gradebook: Record<string, FvGradebookPayload>;
};

/** A course's local-edit counter (shared/data.ts `_localWrites`). */
interface LocalWriteRecord {
  at: number;
  fields: Record<string, number>;
}

/** A click's target, which may be a node with no `closest` (a text node, the document): the code tests for it. */
type ClickTarget = (Omit<HTMLElement, 'closest'> & { closest?: HTMLElement['closest'] }) | null;

/** Any object whose keys are ids or names and whose values this file does not look into. */
/** One hand-set section level (setSectionOverride in shared/calc.ts). */
interface DataSectionOverride {
  level?: number | string | null;
  reason?: string | null;
  date?: string;
  calculated?: number | null;
}

/** A create that waits in the save queue for its server id (the id map, fv-idmap-v1). */
type PendingCreate = import('../shared/data-pending-ids.ts').PendingCreate;

/** What a write's reply carries to _onFeedbackWriteEvent (shared/data-feedback-live.ts). */
type FbData = Parameters<typeof import('../shared/data-feedback-live.ts')._onFeedbackWriteEvent>[3];

type AnyMap = Record<string, any>; // any: the values are whatever the server or the caller stored; each reader names what it expects

/** A class (an entry of COURSES). */
interface FvCourse {
  id?: string;
  name?: string;
  grade?: string | number;
  subject?: string;
  gradingStyle?: string;
  grading_style?: string;
  gradingSystem?: string;
  courseCode?: string;
  course_code?: string;
  block?: string;
  curriculumTags?: string[];
  gradeLevel?: string;
  // What createCourse and _canonicalCoursesToBlob set.
  description?: string;
  color?: string;
  archived?: boolean;
  displayOrder?: number;
  calcMethod?: string | null;
  decayWeight?: number | string | null;
  timezone?: string | null;
  lateWorkPolicy?: string | null;
  // The class's order of levels when the row carries one (levelOrder in shared/constants.ts reads either spelling).
  levelOrder?: string;
  level_order?: string;
  /** The local id a class had before the server named it (the curriculum wizard finds the new id by it). */
  __pendingLocalId?: string;
}

/** A student in a class: the enrollment's id is the student's id (shared/data.ts _canonicalRosterRowsToStudents). */
interface FvStudent {
  id: string;
  personId?: string | null;
  firstName?: string;
  first_name?: string;
  lastName?: string;
  last_name?: string;
  preferred?: string;
  pronouns?: string;
  studentNumber?: string;
  email?: string;
  dateOfBirth?: string;
  designations?: string[];
  enrolledDate?: string;
  attendance?: unknown[]; // set to [] and never read
  sortName?: string;
  rosterPosition?: number;
  isFlagged?: boolean;
  enrollment_id?: string;
  designation?: string;
  name?: string;
  preferredName?: string;
  pendingGuardianEmails?: string[];
}

/** A piece of work as the cache holds it (shared/data.ts _assessmentFromDetail); snake_case twins are the server's spelling. */
interface FvAssessment extends B20CollabConfig {
  id: string;
  title?: string;
  description?: string;
  categoryId?: string | null;
  category_id?: string | null;
  scoreMode?: string;
  score_mode?: string;
  maxPoints?: number | null;
  max_points?: number | null;
  weight?: number;
  date?: string;
  assigned_at?: string;
  dueDate?: string;
  due_date?: string;
  rubricId?: string;
  rubric_id?: string;
  moduleId?: string;
  copyGroup?: string | null;
  isDraft?: boolean;
  studentsSeeFactored?: boolean;
  coreCompetencyIds?: string[];
  evidenceType?: string;
  collaboration?: string;
  tagIds?: string[];
  tag_ids?: string[];
  has_rubric?: boolean;
  dateAssigned?: string;
  date_assigned?: string;
  /** Writes Later: { student id: 'YYYY-MM-DD' }, the day each writes it (shared/quiz-piece.ts). */
  quizLater?: Record<string, string>;
  type?: string;
  notes?: string;
  display_order?: number;
  module_id?: string;
  created?: string;
  created_at?: string;
  createdAt?: string;
  deletedAt?: string | null;
  quizDroppedPoints?: number;
  students_see_factored?: boolean;
  successCriteria?: string[];
}

/** One score row or counted entry (shared/data.ts _scoreEntryFromCanonical). The cache keeps them as { studentId: FvScoreEntry[] }. */
interface FvScoreEntry {
  id?: string;
  assessmentId: string;
  tagId: string; // empty for a whole-piece score
  score?: number | null;
  date?: string;
  type?: string;
  note?: string;
  created?: string;
  mod?: number; // -1, 0 or 1 (normalizeScoreMod)
  critNote?: string;
  critBeyond?: string;
  critOwn?: string;
  reportNote?: string;
  average?: number;
  blocked_on?: string[];
  criterionName?: string;
  key?: string;
  level?: number;
  mixed?: boolean;
  outOf?: number | null;
  rawPoints?: number;
  whole?: boolean;
}

/** A category as the class bundle's server sends it: a criterion with the server's snake_case order. */
interface FvCategoryRow extends FvCriterion {
  display_order?: number | string | null;
  calc_mode?: string | null;
  calcMode?: string | null;
}

/** An assessment as the class bundle's server sends it (get_class_bundle): the server's names beside the page's. */
interface FvAssessmentRow extends FvAssessment {
  assessment_kind?: string | null;
  evidence_type?: string | null;
  copy_group?: string | null;
  core_competency_ids?: string[] | null;
  is_draft?: boolean | null;
  collab_mode?: string | null;
  collabMode?: string | null;
  collab_config?: B20CollabConfig | null;
  collabConfig?: B20CollabConfig | null;
}

/** list_quiz_tries' answer, as the page holds and hands it out. */
interface QuizTriesReply {
  students: FvQuizTriesStudent[];
}

/** One student's row in list_quiz_tries: their tries and whether the teacher opened one more. */
interface FvQuizTriesStudent {
  enrollment_id: string;
  sent?: number;
  in_progress?: boolean;
  reopened?: boolean;
  tries?: FvQuizTriesTry[];
}

/** One sent try in list_quiz_tries, with the teacher's confirmed marks when there are some. */
interface FvQuizTriesTry extends CalcQuizTry {
  reopened_at?: string | null;
  marked_at?: string | null;
  started_at?: string;
  marked?: {
    earned?: number;
    possible?: number;
    questions?: Record<string, { earned: number; result: string }>;
  } | null;
}

/** A checkbox in one level cell of an Advanced rubric's criterion. */
interface FvRubricCheck {
  id: string;
  level: number;
  label: string;
  displayOrder?: number;
}

/** A rubric row (criterion), as the client keeps it (shared/data-rubrics.ts _canonicalRubricRowsToCache). */
interface FvCriterion {
  id: string;
  name?: string;
  label?: string;
  tagIds?: string[];
  levels?: Record<string, string>;
  levelValues?: Record<string, number> | null;
  weight?: number;
  displayOrder?: number;
  checks?: FvRubricCheck[];
  comments?: { level: number; text: string }[];
  gradeIndividually?: boolean;
  title?: string;
}

/** A rubric with its criteria. */
interface FvRubric {
  id: string;
  name?: string;
  title?: string;
  style?: string;
  kind?: string;
  scale?: { k: number; name: string; level: number; mod: number }[] | null;
  tagIds?: string[];
  copyGroup?: string;
  overallComments?: string[];
  criteria?: FvCriterion[];
  _heldCopy?: boolean;
}

/** A quick observation (the observation log; shared/data-observations.ts). One copy per student it names. */
interface FvObservation {
  id: string;
  studentId?: string;
  text?: string;
  created: string;
  date?: string;
  modified?: string;
  dims?: string[];
  sentiment?: string | null;
  context?: string | null;
  competencyId?: string;
  level?: number;
  templateId?: string;
  assignmentContext?: { assessmentId: string; assessmentTitle?: string };
  followUps?: FvFollowUp[];
}

/** A dated follow-up under one observation. */
interface FvFollowUp {
  id: string;
  kind: string | null;
  text: string;
  created: string;
  date?: string;
  modified?: string;
}

/** A sentence starter (observation_template), as _cleanObservationTemplate builds it. */
interface FvObsTemplate {
  id: string;
  text: string;
  sentiment: string | null;
  context: string | null;
  dims: string[];
  uses: number;
}

/** One page of a student's sent work (data-student-work.js). */
interface FvWorkFile {
  id?: string;
  file_id?: string;
  page?: number;
  path?: string;
  thumb_path?: string;
  bytes?: number;
  thumb_bytes?: number;
  width?: number;
  height?: number;
  rotation?: number;
  sha256?: string;
  writing?: FvWorkSubmission;
  /** Who added the page: 'teacher' or 'student' (the contract's added_by). */
  added_by?: string;
}

/** A page as the photo shrinker prepares it, before the photo queue holds it (shared/photo-shrink.ts prepare). */
interface FvPreparedPage {
  blob?: Blob;
  thumb?: Blob;
  hash?: string;
  width?: number;
  height?: number;
  bytes?: number;
}

/** A page the photo queue holds before it is sent (shared/photo-queue.ts pages()). */
interface FvQueuedPage {
  id: string;
  /** What the page is for: 'bulletin' for a bulletin's file, else a submission's page. */
  kind?: string;
  /** For a bulletin's page, the bulletin's key. */
  ids?: { key: string };
  queuedAt?: number;
  /** The batch the page was queued in (its key). */
  batch?: string;
  order?: number;
  hash?: string;
  /** The path the server named for the page, once placed. */
  path?: string;
  /** Where the page stands in the queue (failed, …). */
  state?: string;
  blob: Blob;
  thumb: Blob;
  width?: number;
  height?: number;
  bytes?: number;
  thumb_bytes?: number;
}

/** One send of work, as getAssessmentSubmissions gives it (data-student-work.js). */
interface FvWorkSubmission {
  id?: string;
  version?: number;
  submission_id?: string;
  enrollment_id?: string;
  assessment_id?: string;
  sent_at?: string;
  sent_by?: string;
  on_paper?: boolean;
  is_late?: boolean;
  note?: string | null;
  followed_plan?: string | null; // 'yes', 'partly' or 'no' (the database holds text)
  updated_at?: string;
  /** Demo Mode: work a teacher added, shown with the student page off. */
  demo_added?: boolean;
  created_at?: string;
  files?: FvWorkFile[];
  links?: Array<{ url?: string; title?: string; host?: string }>;
  writing?: { chars: number; start?: string; body?: import('./strict/L0-04').WritingDoc };
  kept?: { kind?: string; bytes?: number };
  state?: string;
}

/** The stored work of one class, as _studentWorkStored gives it: Demo Mode's sample, or the server's answer. */
interface FvStoredWork {
  course?: { send_work?: boolean } & Record<string, unknown>;
  assessments?: FvWorkSettings[];
  submissions?: FvWorkSubmission[];
  bucket?: string;
}

/** A class's Send Work switch and per-assessment settings (data-student-work.js). */
type FvWorkSettings = {
  id?: string;
  students_send?: string;
  after_due?: string;
  accept_until?: string | null;
  group_work?: string;
  students_see_markup?: boolean;
  takes_photos?: boolean;
  takes_writing?: boolean;
  takes_recording?: boolean;
  takes_link?: boolean;
  recording_minutes?: number | null;
  recording_minutes_per?: string | null;
  self_groups?: string;
  self_group_max?: number | null;
};

/** One competency (a learning-map tag): a section has one in the flat map (shared/data-learning-map.ts). */
interface FvTag {
  id: string;
  label?: string;
  name?: string;
  shortName?: string;
  code?: string;
  color: string;
  subject: string;
  text?: string;
  i_can_statements?: string[];
  iCanStatements?: string[];
  source_text?: string | null;
  bank_id?: string | null;
  displayOrder?: number;
  sortOrder?: number;
  _legacySectionId?: string;
  iCanText?: string;
  i_can_text?: string;
  display_order?: number;
  class_avg?: number | null;
  classAvg?: number | null;
  coverage_count?: number;
  coverageCount?: number;
  ican?: string;
}

/** A section of the learning map: a competency with its tags (one, in the flat map). */
interface FvSection {
  id: string;
  name: string;
  shortName: string;
  subject: string;
  color: string;
  groupId?: string | null;
  competencyGroupId?: string | null;
  tags: FvTag[];
  outcome?: FvTag;
  displayOrder?: number;
  sortOrder?: number;
  _custom?: boolean;
  short_name?: string;
  competency_group_id?: string | null;
  display_order?: number;
}

/** A learning-map subject (a column of sections). */
interface FvSubject {
  id: string;
  name?: string;
  color?: string;
  displayOrder?: number;
  sortOrder?: number;
  display_order?: number;
  label?: string;
  sections?: FvSection[];
}

/** A group of competencies that counts as one. */
interface FvCompetencyGroup {
  id: string;
  name?: string;
  color?: string;
  displayOrder?: number;
  countsAsOne?: boolean;
  sortOrder?: number;
  display_order?: number;
  counts_as_one?: boolean;
}

/** A class's learning map (shared/data-learning-map.ts). */
interface FvLearningMap {
  subjects: FvSubject[];
  sections: FvSection[];
  competencyGroups?: FvCompetencyGroup[];
  outcomes?: FvTag[];
  _customized?: boolean;
  _version?: number;
  _flatVersion?: number;
  _sectionToTagMap?: Record<string, string>;
  competency_groups?: FvCompetencyGroup[];
}

/** The cache read by a field name held in a variable (shared/data.ts, shared/class-state.ts): course id → the field's value. */
type CacheByField = { [field: string]: Record<string, unknown> };

/** T read or written by a field name held in a variable: the names are checked where they are written down, not here. */
type Loose<T> = T & Record<string, unknown>;

/** T read by a slot name held in a variable: every slot of a sentence's context is a string. */
type Slots<T> = T & Record<string, string>;

/** One score row of a gradebook cell (get_gradebook, get_assessment_detail): the server's names. */
interface FvGradebookScore {
  value?: number | string | null;
  comment?: string | null;
  status?: string | null;
  report_note?: string | null;
  modifier?: number | string | null;
  out_of?: number | null;
}

/** A competency's score in a cell. */
interface FvGradebookTagScore {
  tag_id?: string;
  tagId?: string;
  value?: number | string | null;
  modifier?: number | string | null;
  comment?: string | null;
}

/** A rubric criterion's score in a cell. */
interface FvGradebookRubricScore {
  criterion_id?: string;
  criterionId?: string;
  value?: number | string | null;
  modifier?: number | string | null;
  comment?: string | null;
  beyond?: string | null;
  own?: string | null;
}

/** One student's cell on one assessment: the server's snake case, or the camel case a saved copy holds. */
interface FvGradebookCell {
  enrollment_id?: string;
  enrollmentId?: string;
  score?: FvGradebookScore | null;
  tag_scores?: FvGradebookTagScore[];
  tagScores?: FvGradebookTagScore[];
  rubric_scores?: FvGradebookRubricScore[];
  rubricScores?: FvGradebookRubricScore[];
}

/** What get_gradebook answers, and what the class bundle's gradebook is rebuilt into (shared/data.ts _v2GradebookToCache). */
interface FvGradebookPayload {
  course?: { categories_version?: number | null } | null;
  categories?: FvCategoryRow[];
  students?: import('../shared/data-from-server.ts').RosterRow[];
  assessments?: FvAssessmentRow[];
  modules?: {
    id: string;
    name?: string;
    color?: string | null;
    display_order?: number | null;
    sortOrder?: number;
    created_at?: string;
    created?: string;
  }[];
  cells?: Record<string, Record<string, FvGradebookCell>>;
  row_summaries?: Record<string, unknown>;
}

/** What get_assessment_detail answers: the piece, its competencies and the cells. */
interface FvAssessmentDetail {
  assessment?: FvAssessmentRow & {
    date_assigned?: string | null;
    due_date?: string | null;
    rubric_id?: string | null;
    module_id?: string | null;
    max_points?: number | string | null;
    students_see_factored?: boolean | null;
  };
  linked_tags?: { id?: string }[];
  linkedTags?: { id?: string }[];
  cells?: FvGradebookCell[];
  rubric?: unknown;
}
