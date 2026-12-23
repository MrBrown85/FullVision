// Shapes for batch 20 of the strict-types work: the data layer's class and term code
// (shared/data-courses-terms.ts), its server-call wrappers (shared/data-rpc-wrappers.ts), assessments
// (shared/data-assessments.ts), the class load (shared/data-class-bundle.ts), the server's rows
// (shared/data-server-rows.ts), the student page's reflections (shared/data-reflect.ts), supabase.js
// and the two small flag and bulletin files. They list the fields those files read, written so they
// pass `tsc --strict`. The data getters are untyped, so each file casts what it reads to these at
// the call site. Types only; no running code reads this file.

// ── data-courses-terms ──

/** What a write call resolves with (shared/data.ts _writeRpc); only the keys these files read are named. */
interface B20WriteResult {
  data?: any; // any: the server's answer to any write; each caller reads the shape of its own call
  error?: (RpcError & { cancelled?: boolean }) | null;
}

/** What createCourse reads of the new class's fields. */
interface B20CourseInput {
  name?: string;
  gradingSystem?: string;
  calcMethod?: string;
  decayWeight?: number | string;
  description?: string;
  gradeLevel?: string;
  timezone?: string;
  lateWorkPolicy?: string | null; // the policy's text
  block?: string | null;
}

/** What updateCourse reads of the fields it changes. */
interface B20CourseUpdates {
  name?: string;
  description?: string;
  gradeLevel?: string;
  color?: string;
  gradingSystem?: string;
  calcMethod?: string;
  decayWeight?: number | string;
  timezone?: string;
  lateWorkPolicy?: string | null;
  block?: string | null;
  curriculumTags?: string[] | null;
  archived?: boolean;
}

/** A reporting term as it is kept: the server's spelling of the keys. */
interface FvReportingTerm {
  ordinal: number;
  label: string;
  starts_on: string;
  ends_on: string;
  startsOn?: string; // other files read the camelCase spelling too
  endsOn?: string;
}

/** A reporting term as a caller may hand it in: either spelling of the dates, the number as text. */
interface B20TermInput {
  ordinal?: number | string;
  label?: string;
  starts_on?: string;
  startsOn?: string;
  ends_on?: string;
  endsOn?: string;
}

/** A class's block and name: what the class pickers read (a course row or a picker entry). */
interface B20BlockCourse {
  id?: string;
  block?: string | null;
  name?: string;
}

/** The day-stamp of the "class opened" notes (shared/data-courses-terms.ts _classOpenedToday). */
interface B20ClassOpened {
  day: string;
  ids: Record<string, boolean>;
}

/** One class-load timing (window.__fvPerf). */
interface B20LoadTiming {
  name: string;
  cid: string;
  ms: number;
  at: string;
}

// ── data-rpc-wrappers ──

/** What upsertCategory reads of a category. */
interface B20CategoryParams {
  id?: string | null;
  courseId?: string;
  name?: string;
  weight?: number | string | null;
  displayOrder?: number | string | null;
}

/** A row handed to saveCategories: a cache row (calcMode) or a Class Settings row (calc_mode). */
interface B20CategoryRow {
  id?: string;
  name?: string;
  weight?: number | string | null;
  calcMode?: string;
  calc_mode?: string;
}

/** A category as sent to save_categories. */
interface B20CategoryWire {
  id?: string;
  name: string;
  weight: number;
  calc_mode: string;
}

/** One checkbox of a rubric level, as the caller hands it in. */
interface B20CheckParams {
  id?: string;
  level?: number | string;
  label?: string | null;
  displayOrder?: number | string | null;
}

/** One checkbox as sent to upsert_rubric. */
interface B20CheckWire {
  id?: string;
  level: number;
  label: string;
  display_order: number;
}

/** A rubric row as the caller hands it to upsertRubric. */
interface B20CriterionParams {
  id?: string;
  name?: string;
  level1Descriptor?: string | null;
  level2Descriptor?: string | null;
  level3Descriptor?: string | null;
  level4Descriptor?: string | null;
  level5Descriptor?: string | null;
  level6Descriptor?: string | null;
  level1Value?: number | string | null;
  level2Value?: number | string | null;
  level3Value?: number | string | null;
  level4Value?: number | string | null;
  weight?: number | string | null;
  displayOrder?: number | string | null;
  linkedTagIds?: string[];
  checks?: B20CheckParams[];
  comments?: { level: number; text: string }[];
  gradeIndividually?: boolean;
}

/** A rubric row as sent to upsert_rubric. */
interface B20CriterionWire {
  id?: string;
  name: string;
  level_1_descriptor: string | null;
  level_2_descriptor: string | null;
  level_3_descriptor: string | null;
  level_4_descriptor: string | null;
  level_5_descriptor: string | null;
  level_6_descriptor: string | null;
  level_1_value?: number;
  level_2_value?: number;
  level_3_value?: number;
  level_4_value?: number;
  weight: number;
  display_order: number;
  linked_tag_ids: string[];
  checks: B20CheckWire[];
  comments?: { level: number; text: string }[];
  grade_individually?: boolean;
}

/** What upsertRubric reads of a rubric. */
interface B20RubricParams {
  id?: string | null;
  courseId?: string;
  name?: string;
  criteria?: B20CriterionParams[];
  copyGroup?: string | null;
  style?: string;
  linkedTagIds?: string[] | null;
  scale?: unknown[] | null;
  overallComments?: string[] | null;
}

/** The arguments of upsert_rubric. */
interface B20RubricArgs {
  p_id: string | null | undefined;
  p_course_id: string | undefined;
  p_name: string;
  p_criteria: B20CriterionWire[];
  p_copy_group: string | null | undefined;
  p_style: string;
  p_linked_tag_ids: string[] | null;
  p_scale: unknown[];
  p_overall_comments?: string[];
}

/** What saveReportTemplate reads. */
interface B20ReportTemplateParams {
  id?: string | null;
  name?: string | null;
  form?: Record<string, any> | null; // any: the report form builder's own shape
}

/** What saveCommentTemplate reads. */
interface B20CommentTemplateParams {
  id?: string | null;
  text?: string | null;
  slots?: unknown[] | null;
  condition?: Record<string, any> | null; // any: as form
  uses?: number | string | null;
}

/** One student's sheet of an issued report. */
interface B20ReportIssueStudent {
  enrollmentId?: string;
  sheets?: number | string;
  hash?: string | null;
  html?: string | null;
}

/** What createReportIssue reads. */
interface B20ReportIssueParams {
  courseId?: string;
  term?: number | string;
  termLabel?: string | null;
  paper?: string;
  form?: Record<string, any> | null; // any: as form
  students?: (B20ReportIssueStudent | null)[];
  idempotencyKey?: string;
  madeMsAgo?: number | null; // a copy sent after the day it was printed: how long ago that was
}

/** What upsertGuardian reads. */
interface B20GuardianParams {
  id?: string | null;
  studentId?: string;
  name?: string | null;
  relationship?: string | null;
  email?: string | null;
  phone?: string | null;
  language?: string | null;
  consentAt?: string | null;
  consentSource?: string | null;
}

/** What upsertQuestionnaire reads. */
interface B20QuestionnaireParams {
  id?: string | null;
  courseId?: string;
  kind?: string;
  title?: string | null;
  templateId?: string | null;
  theme?: string | null;
  reportPeriod?: number | string | null;
  parentId?: string | null;
  opensOn?: string | null;
  closesOn?: string | null;
  isOn?: boolean;
  myedComment?: string | null;
  questions?: unknown[] | null;
}

/** What getObservations reads of its options. */
interface B20ObservationOpts {
  filters?: Record<string, unknown>;
  page?: number;
  pageSize?: number;
}

// ── data-assessments ──

/** A piece of work's collaboration settings as kept on the server (save_collab's p_config). */
interface B20CollabConfig {
  pairs?: string[][];
  groups?: string[][];
  excludedStudents?: string[];
  groupCount?: number;
  gradedSeparately?: string[];
  groupGradeAside?: GroupGradeAside;
  eachStudent?: string[]; // the rows graded for each student (shared/data-group-rows.ts)
  apart?: Record<string, string[]>; // student id → the rows graded apart from the group
}

/** The group's grade set aside, under the student who holds it. */
type GroupGradeAside = Record<string, { entries?: FvScoreEntry[]; checks?: string[] }>;

/** What the collaboration helpers read of a piece of work: a cache row, a backup row or `{ collaboration }`. */
interface B20CollabSource extends B20CollabConfig {
  collaboration?: string;
  collabMode?: string;
}

/** The arguments of create_assessment: the last four go only when set. */
type B20CreateAssessmentParams = {
  p_course_id: string;
  p_title: string;
  p_category_id: string | null | undefined;
  p_description: string | null | undefined;
  p_date_assigned: string | null | undefined;
  p_due_date: string | null | undefined;
  p_score_mode: string;
  p_max_points: number | null;
  p_weight: number;
  p_evidence_type: string | null | undefined;
  p_rubric_id: string | null | undefined;
  p_module_id: string | null | undefined;
  p_tag_ids: string[];
  p_copy_group?: string | null;
  p_core_competency_ids?: string[];
  p_is_draft?: boolean;
  p_students_see_factored?: boolean;
};

/** The arguments of update_assessment. */
type B20UpdateAssessmentParams = {
  p_id: string;
  p_patch: Record<string, unknown>;
  p_tag_ids?: string[];
};

/** The fields update_assessment's patch carries (a type, not an interface, so it reads as a plain map). */
type B20AssessmentPatch = {
  title: string;
  description: string;
  category_id: string | null | undefined;
  date_assigned: string | null | undefined;
  due_date: string | null | undefined;
  score_mode: string;
  max_points: string | null;
  weight: string;
  evidence_type: string | null | undefined;
  rubric_id: string | null | undefined;
  module_id: string | null | undefined;
  display_order: number;
  core_competency_ids: string[];
  is_draft: boolean;
  students_see_factored: boolean;
  copy_group?: string | null;
};

// ── data-class-bundle ──

/** One row of the server's tables, as it arrives: open, since the server may add columns. */
type B20ServerRow = Record<string, any>; // any: a row as the server sends it; every table has its own columns

/** A piece of work as get_class_bundle's gradebook lists it. */
interface B20BundleAssessment {
  id: string;
  score_mode?: string;
  tag_ids?: string[];
  quiz_assessing?: number[];
  quiz_dropped_points?: number | string;
  quiz_later?: Array<[number, string]>;
}

/** The gradebook part of get_class_bundle: lists, and compact rows that point into them by position. */
interface B20BundleGradebook {
  students?: { enrollment_id: string }[];
  assessments?: B20BundleAssessment[];
  tag_index?: string[];
  criterion_index?: string[];
  check_index?: string[];
  score_rows?: any[][]; // any: [student, assessment, …score values]; each column has its own type
  tag_rows?: any[][]; // any: as score_rows
  criterion_rows?: any[][]; // any: as score_rows
  check_rows?: number[][];
  print_rows?: any[][]; // any: as score_rows
  course?: B20ServerRow;
}

/** One cell of get_gradebook's shape, rebuilt from the compact rows. */
interface B20BundleCell {
  score: any; // any: the score row's values (_bundleScoreOf)
  tag_scores: B20ServerRow[];
  rubric_scores: B20ServerRow[];
}

/** A term rating row of the bundle. */
interface B20BundleTermRating {
  enrollment_id?: string;
  term?: number;
  narrative_html?: string | null;
  habits?: Record<string, unknown> | null;
  approved_at?: string | null;
  reporting_basis?: string;
  ie_deadline?: string | null;
  draft_meta?: Record<string, unknown> | null;
  work_habits_rating?: number | null;
  participation_rating?: number | null;
  social_traits?: string[];
  strength_tags?: string[];
  growth_tags?: string[];
  mention_assessments?: string[];
  mention_observations?: string[];
  created_at?: string;
  updated_at?: string;
}

/** What get_class_bundle returns; each section keeps the shape of the call it replaces. */
interface B20Bundle {
  gradebook?: B20BundleGradebook;
  rubrics?: B20ServerRow;
  learning_map?: B20ServerRow;
  withdrawn_students?: unknown;
  observations?: B20ServerRow;
  profiles?: NonNullable<RpcResult<'list_course_student_profiles'>['data']>;
  term_ratings?: B20BundleTermRating[];
  report_config?: B20ServerRow | null;
  custom_tags?: string[];
  observation_templates?: FvObsTemplate[];
  course_config?: B20ServerRow | null;
  version?: number | string | null;
}

/** A queued update_course write, as the outbox copy gives it. */
interface B20QueuedEntry {
  payload?: { p_course_id?: string; p_patch?: import('./strict/L6-30').CoursePatch }; // the patch is an open map of columns
}

// ── data-server-rows ──

/** One student's row on one piece of work in the Draft and Returned rows (shared/data-draft-returned.ts). */
interface B20GradeRow {
  is_draft: boolean;
  returned_at?: string;
  returned_copy?: GsCopy | null; // a kept copy of the grade (GradeState.copyOf)
  previous_copy?: GsCopy | null;
  updated_at?: string;
  seen_at?: string;
  held_note_at?: string;
  held_note?: string;
  taken_back_at?: string;
}

/** The rows of a class: assessment id → student id → row. */
type B20GradeRows = Record<string, Record<string, B20GradeRow>>;

/** A grade's one part (a competency's or a criterion's): the level, the + or −, the line, and Went Beyond. */
interface B20GradePart {
  value: number | null;
  modifier: number;
  comment: string | null;
  beyond?: string | null;
  own?: string;
}

/** A grade as a copy keeps it (what _gradeOf builds); a quiz part may be laid over it. */
interface B20GradeCopy {
  value: number | null;
  out_of?: number;
  modifier: number;
  comment: string | null;
  tags: Record<string, B20GradePart>;
  criteria: Record<string, B20GradePart>;
  checks: string[];
}

/** One student's score entries and ticks on one piece of work (_gradeCells). */
interface B20GradeCell {
  entries: FvScoreEntry[];
  checks: string[];
}

/** What _gradeBefore keeps of the grades before a save: the ticks, one cell, or the whole scores. */
interface B20GradeBefore {
  checks?: Record<string, string[]>; // the saved ticks, as read back
  cells?: { sid: string; aid: string; entries: FvScoreEntry[] }[];
  scores?: Record<string, FvScoreEntry[]>; // the saved scores, as read back
}

// ── data-reflect ──

/** The class's two feedback switches. */
interface B20FeedbackOptions {
  reflect_on_feedback: boolean;
  show_my_learning: boolean;
}

/** A student's reflection on returned work: Demo Mode keeps it as sent, a signed-in class has the server's row (list_course_feedback). */
interface B20Reflection {
  id?: string;
  assessment_id: string;
  enrollment_id: string;
  makes_sense?: string;
  question?: string | null;
  plan?: string | null;
  went_well?: string | null;
  sent_at?: string;
  answer?: string | null;
  answered_at?: string | null;
  sense_now?: string | null;
  sense_now_at?: string | null;
  follow_up?: string | null;
  follow_up_answer?: string | null;
  follow_up_answered_at?: string | null;
  waiting?: boolean;
}

/** A reflection as the teacher's screens read it (_reflectionRow), with `next` where the Learner Profile asks. */
interface B20ReflectionRow {
  id?: string;
  assessment_id: string;
  enrollment_id: string;
  makes_sense?: string;
  question: string | null;
  plan: string | null;
  went_well: string | null;
  sent_at?: string;
  answer: string | null;
  answered_at: string | null;
  sense_now: string | null;
  sense_now_at: string | null;
  follow_up: string | null;
  follow_up_answer: string | null;
  follow_up_answered_at: string | null;
  waiting: boolean;
  next?: { assessment_id?: string; followed_plan: string | boolean | null } | null;
}

/** What a student sends as a reflection (reflect). */
interface B20ReflectionIn {
  makes_sense?: string;
  question?: unknown;
  plan?: unknown;
  went_well?: unknown;
}

/** What a student sends as a reply (reply). */
interface B20ReplyIn {
  sense_now?: string;
  follow_up?: unknown;
}

/** A marked page of the class, as list_course_feedback lists it. */
interface B20MarkupRow {
  file_id?: string;
  assessment_id?: string;
  enrollment_id?: string;
  rev?: number;
  given_rev?: number | null;
  given_at?: string | null;
  waiting?: boolean;
}

/** One student's Student Page options: Show Overall Grade as a word and when the page was paused. */
interface B20SpoRow {
  show_overall_grade: string;
  paused_at: string | null;
}

/** A queued write as _workQueued gives it. */
interface B20WorkQueued {
  id?: string; // an outbox entry's id
  payload: QueuePayload;
  created_at?: string;
}

// ── supabase ──

/** An error from the auth client (shared/supabase.ts reads its name, status and message). */
interface B20AuthError {
  name?: string;
  status?: number; // absent for a network error
  message?: string;
}
