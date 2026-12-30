// Shapes for shared/student-view.ts's reply side: the `page`, `work`, `feedback` and
// `group_work` replies as the student-submit edge function sends them (and as reply()
// builds them from the teacher's cache), before build() turns them into the SvView
// that types/student-page-shapes.d.ts describes. Written so the file passes
// `tsc --strict`. A server field may be missing or of the wrong type: build() reads
// each defensively, so those fields are optional here. No running code reads this file.

/** One competency as the reply sends it. */
interface SvReplyTag {
  label: string;
  code: string;
  i_can: string[];
}

/** One rubric box as the reply sends it. */
interface SvReplyCheck {
  id: string;
  level: number | null;
  label: string;
}

/** One rubric row as the reply sends it: level_N_value and level_N_descriptor are the open keys. */
interface SvReplyCriterion {
  id: string;
  name: string;
  weight: number | null;
  tag_ids: string[];
  checks: SvReplyCheck[];
  [field: string]: string | number | null | string[] | SvReplyCheck[] | undefined;
}

/** A rubric as the reply sends it. */
interface SvReplyRubric {
  id: string;
  name: string;
  style: string;
  criteria: SvReplyCriterion[];
  scale?: NonNullable<FvRubric['scale']>;
}

/** What a student got on one competency or criterion. */
interface SvGradePart {
  value?: number | null;
  modifier?: number | null;
  comment?: string | null;
  beyond?: string | null;
}

/** A returned grade as the reply sends it (and `previous`, the grade before the newest return). */
interface SvGrade {
  value?: number | null;
  modifier?: number | null;
  comment?: string | null;
  out_of?: number | null;
  tags?: Record<string, SvGradePart> | null;
  criteria?: Record<string, SvGradePart> | null;
  checks?: string[];
}

/** A handout or link on a piece, as the reply sends it. */
interface SvReplyResource {
  id?: string;
  kind?: string;
  title?: string;
  url?: string | null;
  page_count?: number | null;
}

/** One piece in a `page` reply. */
interface SvReplyAssessment {
  id: string;
  title?: string;
  date?: string | null;
  due_date?: string | null;
  created_at?: string | null;
  score_mode?: string;
  max_points?: number | null;
  quiz_dropped_points?: number | null;
  weight?: number | null;
  students_see_factored?: boolean;
  rubric_id?: string | null;
  tag_ids?: string[];
  description?: string | null;
  module_name?: string | null;
  category_name?: string | null;
  category_percent?: number | null;
  core_competencies?: Array<{ id?: string; name?: string }>;
  resources?: SvReplyResource[];
  status?: string | null;
  returned_at?: string | null;
  updated_at?: string | null;
  seen_at?: string | null;
  grade?: SvGrade | null;
  previous?: SvGrade | null;
}

/** A questionnaire in a `page` reply. */
interface SvReplyQuestionnaire {
  id?: string;
  title?: string;
  description?: string;
  minutes?: number | null;
  state?: string;
  opens_on?: string;
  closes_on?: string;
  sent_at?: string;
}

/** The class in a `page` reply. */
interface SvReplyCourse {
  id: string;
  name: string;
  block: string;
  grading_system: string;
  grading_scale?: unknown;
  teacher_name?: string;
}

/** A `page` reply. */
interface SvReplyPage {
  ok: boolean;
  v: number;
  student: { enrollment_id: string; first_name: string };
  course: SvReplyCourse;
  tags: Record<string, SvReplyTag>;
  rubrics: SvReplyRubric[];
  assessments: SvReplyAssessment[];
  questionnaires?: SvReplyQuestionnaire[];
}

/** What one `work` entry says of a piece's sent work. */
interface SvReplyWorkSent {
  sent_at?: string;
  pages?: number;
  is_late?: boolean;
  note?: string | null;
  sent_by?: string;
  on_paper?: boolean;
  grading?: boolean;
  can_change?: boolean;
  can_send?: boolean;
  teacher_pages?: number;
  thumbs?: string[];
  files?: unknown[];
  writing?: number;
}

/** One piece in a `work` reply. */
interface SvReplyWorkEntry {
  id: string;
  students_send?: string;
  takes?: Record<string, boolean> | null;
  open?: boolean;
  closes_on?: string;
  late_now?: boolean;
  sent?: SvReplyWorkSent | null;
}

/** A `work` reply. */
interface SvReplyWork {
  ok?: boolean;
  v?: number;
  send_work?: boolean;
  assessments?: SvReplyWorkEntry[];
}

/** A student's reflection on a piece, as the `feedback` reply sends it. */
interface SvReplyReflection {
  makes_sense?: string;
  question?: string;
  plan?: string;
  went_well?: string;
  sent_at?: string;
  answer?: string;
  answered_at?: string;
  sense_now?: string;
  follow_up?: string;
  follow_up_answer?: string;
  follow_up_answered_at?: string;
}

/** A student's revision request on a piece, as the `feedback` reply sends it. */
interface SvReplyRevision {
  state?: string;
  what_to_fix?: string;
  revise_by?: string;
  criterion_ids?: string[];
  first_grade?: SvGrade | null;
  first_sent_at?: string;
  revision_sent_at?: string;
  revision_note?: string;
  revision_late?: boolean;
  asked_at?: string;
  first_thumbs?: string[];
  thumbs?: string[];
}

/** One piece in a `feedback` reply. */
interface SvReplyFeedbackEntry {
  id: string;
  marks?: { pages?: number; notes?: number; work_pages?: number } | null;
  reflection?: SvReplyReflection | null;
  revision?: SvReplyRevision | null;
}

/** A `feedback` reply. */
interface SvReplyFeedback {
  ok?: boolean;
  v?: number;
  reflect_on_feedback?: boolean;
  last_plan?: { plan?: string; sent_at?: string; assessment_id?: string } | null;
  assessments?: SvReplyFeedbackEntry[];
}

/** A `group_work` reply. */
interface SvReplyGroups {
  ok?: boolean;
  assessments?: Array<{
    id: string;
    members?: number;
    sent?: boolean;
    pages?: number;
    you_sent?: boolean;
    first_sent_at?: string | null;
  }>;
}

/** How a piece is scored now, as GradeState.partInUse takes it. */
interface SvScoring {
  kind: string;
  criteria?: string[];
  checks?: string[];
  tags?: string[];
}

/** What one returned piece came to, or would have with `instead` as its grade: the one from before, or a first version's. */
type SvResultOf = (aid: string, instead?: SvGrade | null) => SvResult;

/** One competency of a student's, worked out and worded, and their mark on each piece of work about it. */
interface SvCompetencyGiven {
  id: string;
  /** Out of 4, to put them in order by. 0: none yet. */
  value: number;
  level: number;
  text: string;
  code: string;
  /** The level its Next Step is from. 0: none yet. */
  step: number;
  on: ReadonlyArray<{ work: string; value: number; level: number; text: string; code: string }>;
}

interface SvLearningGiven {
  mode: string;
  overall: SvLearning['overall'];
  trend: SvLearning['trend'];
  categories: ReadonlyArray<{ id: string; text: string; level: number }>;
  competencies: readonly SvCompetencyGiven[];
  steps: SvLearning['steps'];
}

/** A student's grades: layer/student-page/student-grades.ts's, or the old data layer's (shared/student-view-today.ts). */
interface SvGrades {
  result: SvResultOf;
  /** Null: their page doesn't show it. */
  learning: SvLearningGiven | null;
}

/** A rubric row while student-view.js is still filling it in: its boxes and descriptors are set first. */
type SvRowBuilt = SvRow & { checks: SvCheck[]; descriptors: string[] };

/** A student's revision request as revisionOf reads it, before revisionView words it for the page. */
interface SvRevisionIn {
  state: string;
  whatToFix: string;
  reviseBy: string;
  criterionIds: string[];
  firstGrade: SvGrade | null;
  firstSentAt: string;
  sentAt: string;
  note: string;
  late: boolean;
  askedAt: string;
  firstThumbs: string[];
  thumbs: string[];
}

/** A skill while learning() works on it: its level and bank id go before it is handed over. */
type SvSkillBuilt = SvSkill & { value: number; bankId: string | null };

/** The skills of one folder (and course name) on My Learning. */
interface SvSkillGroup {
  subject: string;
  folder: string;
  skills: SvSkillBuilt[];
}

/** What getReturnedScores gives once the class's returned grades are loaded: each student's entries. */
type SvReturnedScores = NonNullable<ReturnType<typeof getReturnedScores>>;

/** A handout or link of a piece in the teacher's cache (getAssessmentResources). */
interface SvCacheResource {
  id: string;
  kind: string;
  title?: string;
  url?: string | null;
  pageCount?: number;
}

/** The page the student page holds (s/student-data.ts): the fields student-view.js reads. */
interface SvStudentPage {
  course: { id: string };
  student: { id: string };
  assessments?: Array<{ id: string }>;
  learning?: unknown;
}

/**
 * What StudentView.fromCache gives. `ready` is false while the class's returned grades are not loaded;
 * the rest is there only when it is true.
 */
interface SvFromCache {
  ready: boolean;
  reply: SvReplyPage;
  feedback: SvReplyFeedback;
  work: SvReplyWork;
  view: SvView;
}
