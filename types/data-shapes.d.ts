// Shapes shared by shared/data*.js, written so the data layer passes `tsc --strict`.
// Each lists the fields the data layer reads and writes (shared/data.ts's builders:
// _canonicalRosterRowsToStudents, _assessmentFromDetail, _scoreEntryFromCanonical, the
// student-work answers in shared/data-student-work.ts), not the database row, because
// the client objects differ from it. A field the code reads in both spellings
// (course_id || courseId) is declared in both, optional: that is the known two-spellings
// debt, recorded as it is. The index signature lets the rest through (shapes that other
// files add stay legal); tighten it when those files are typed. No running code reads this.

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

/** T read or written by a field name held in a variable: the names are checked where they are written down, not here. */
type Loose<T> = T & Record<string, unknown>;

/** T read by a slot name held in a variable: every slot of a sentence's context is a string. */
type Slots<T> = T & Record<string, string>;
