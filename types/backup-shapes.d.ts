// Shapes for shared/backup-restore.ts, written so that file passes `tsc --strict`. Types only; no running code reads this.
// A backup is JSON a teacher saved, so every field is optional and a few are read under two spellings
// (camelCase as Download Class Backup writes it, snake_case from older files); both are listed.

/** A subject (a column of folders) in the backup's learning map. */
interface BackupSubject {
  id: string;
  name?: string;
  sortOrder?: number | null;
  displayOrder?: number | null;
  color?: string | null;
}

/** A competency folder group. */
interface BackupGroup {
  id: string;
  name?: string;
  color?: string | null;
  sortOrder?: number | null;
  displayOrder?: number | null;
  countsAsOne?: boolean;
}

/** One competency (a tag) in a section. */
interface BackupTag {
  id: string;
  code?: string | null;
  label?: string | null;
  text?: string | null;
  i_can_statements?: unknown[];
  source_text?: string | null;
  bank_id?: string | null;
  sortOrder?: number | null;
  displayOrder?: number | null;
}

/** A section (folder) of the learning map. */
interface BackupSection {
  id: string;
  name?: string;
  subject?: string;
  groupId?: string | null;
  competencyGroupId?: string | null;
  sortOrder?: number | null;
  displayOrder?: number | null;
  color?: string | null;
  tags?: BackupTag[];
}

interface BackupLearningMap {
  subjects?: BackupSubject[];
  competencyGroups?: BackupGroup[];
  sections?: BackupSection[];
}

interface BackupCategory {
  id: string;
  name?: string;
  weight?: number | string | null;
  displayOrder?: number | null;
  calcMode?: string;
  calc_mode?: string;
}

interface BackupModule {
  id: string;
  name?: string;
  color?: string | null;
  sortOrder?: number | null;
}

/** A rubric checkbox. */
interface BackupCheck {
  id: string;
  level?: number | string | null;
  label?: string | null;
  displayOrder?: number | null;
}

interface BackupCriterion {
  id: string;
  name?: string;
  label?: string;
  /** The descriptors, by level number. */
  levels?: Record<string, string | null | undefined>;
  /** The points a level is worth, by level number. */
  levelValues?: Record<string, number | string | null | undefined>;
  weight?: number | string | null;
  displayOrder?: number | null;
  comments?: unknown[];
  gradeIndividually?: boolean;
  tagIds?: string[];
  checks?: BackupCheck[];
}

interface BackupRubric {
  id: string;
  name?: string;
  title?: string;
  style?: string;
  scale?: unknown[];
  overallComments?: unknown[];
  tagIds?: string[];
  criteria?: BackupCriterion[];
  copyGroup?: string | null;
}

interface BackupStudent {
  id: string;
  personId?: string | null;
  /** Set by planRestore, from the backup's own personId, before ids are remapped. */
  originalPersonId?: string | null;
  firstName?: string;
  lastName?: string | null;
  preferred?: string | null;
  pronouns?: string | null;
  studentNumber?: string | number | null;
  email?: string | null;
  dateOfBirth?: string | null;
  designations?: unknown[];
  rosterPosition?: number | null;
  isFlagged?: boolean;
  enrolledDate?: string | null;
}

interface BackupAssessment extends B20CollabSource {
  id: string;
  title?: string;
  description?: string | null;
  date?: string | null;
  assigned_at?: string | null;
  dueDate?: string | null;
  due_date?: string | null;
  scoreMode?: string;
  score_mode?: string;
  maxPoints?: number | string | null;
  max_points?: number | string | null;
  weight?: number | string | null;
  evidenceType?: string | null;
  categoryId?: string | null;
  category_id?: string | null;
  rubricId?: string | null;
  rubric_id?: string | null;
  moduleId?: string | null;
  display_order?: number | null;
  coreCompetencyIds?: string[];
  tagIds?: string[];
  tag_ids?: string[];
  copyGroup?: string | null;
}

/** One score cache entry: a competency, a rubric criterion (tagId) or the whole piece. */
interface BackupScoreEntry {
  assessmentId?: string;
  tagId?: string;
  score?: number | string | null;
  mod?: number | null;
  note?: string | null;
  reportNote?: string | null;
  critNote?: string | null;
  critBeyond?: string | null;
  critOwn?: string | null;
  outOf?: number | string | null;
}

interface BackupFollowUp {
  id: string;
  kind?: string;
  text?: string | null;
  created?: string | null;
}

interface BackupObservation {
  id: string;
  text?: string | null;
  sentiment?: string;
  context?: string | null;
  created?: string | null;
  dims?: unknown[];
  level?: number | string | null;
  templateId?: string | null;
  competencyId?: string;
  assignmentContext?: { assessmentId?: string };
  followUps?: BackupFollowUp[];
}

interface BackupReflection {
  text?: string | null;
  confidence?: number | string | null;
}

interface BackupOverride {
  level?: number | string | null;
  reason?: string | null;
}

interface BackupTermRating {
  narrative?: string | null;
  workHabits?: number | string | null;
  participation?: number | string | null;
  socialTraits?: unknown[];
  habits?: Record<string, number | string | null | undefined>;
  approvedAt?: string | null;
  reportingBasis?: string;
  ieDeadline?: string | null;
  draftMeta?: object | null;
  strengths?: string[];
  growthAreas?: string[];
  mentionAssessments?: string[];
  mentionObs?: string[];
}

/** The class's settings (what the cache holds as courseConfigs). */
interface BackupConfig {
  calcMethod?: string | null;
  decayWeight?: number | string | null;
  recentScoreLimit?: number | string | null;
  gradingScale?: object | null;
  categoryWeights?: object | null;
  reportingTerms?: object | null;
  roundPercent?: boolean;
  levelOrder?: string;
  foldersCountAsOne?: boolean;
  coursesCountEqually?: boolean;
  return_grades?: string | null;
  student_page_enabled?: boolean;
}

/** The class's own row, from before the settings moved to `config`. */
interface BackupCourseInfo {
  name?: string;
  description?: string | null;
  gradeLevel?: string | number | null;
  color?: string | null;
  gradingSystem?: string;
  calcMethod?: string | null;
  decayWeight?: number | string | null;
  timezone?: string | null;
  lateWorkPolicy?: string | object | null;
  block?: string | number | null;
  curriculumTags?: unknown[];
}

/** The report layout; `_preset` names the preset, every other key is a block's settings. */
type BackupReportConfig = { _preset?: string } & Record<string, unknown>;

/** A class backup file as read. Every id in it is a string; the rest depends on the teacher's data. */
interface BackupFile {
  course: string;
  courseInfo?: BackupCourseInfo;
  config?: BackupConfig;
  learningMap: BackupLearningMap;
  students: BackupStudent[];
  categories?: BackupCategory[];
  assessments?: BackupAssessment[];
  modules?: BackupModule[];
  rubrics?: BackupRubric[];
  /** Scores by enrollment id. */
  scores?: Record<string, BackupScoreEntry[]>;
  /** NS, EXC or LATE, by 'enrollment:assessment'. */
  statuses?: Record<string, string>;
  /** Ticked rubric checkbox ids, by 'enrollment:assessment'. */
  rubricChecks?: Record<string, string[]>;
  flags?: Record<string, boolean>;
  notes?: Record<string, string | null>;
  /** Goals by enrollment id, then section id. */
  goals?: Record<string, Record<string, string | null>>;
  reflections?: Record<string, Record<string, BackupReflection>>;
  overrides?: Record<string, Record<string, BackupOverride>>;
  observations?: Record<string, BackupObservation[]>;
  termRatings?: Record<string, Record<string, BackupTermRating>>;
  customTags?: string[];
  reportConfig?: BackupReportConfig | null;
  /** When the file was saved, when the writer recorded it (older files do not). */
  savedAt?: string;
}

/** What remapBackup returns: the backup with new ids, and the old id to new id map. */
interface BackupRemap {
  backup: BackupFile;
  ids: Record<string, string>;
}

/** One server row, whose columns depend on the table. */
type BackupRow = Record<string, unknown>;

/** The server rows import_json_restore takes, by table name. */
type BackupPayload = Record<string, BackupRow[]>;

/** What planRestore returns. `cache` is the backup's sections by the cache field each fills. */
interface BackupPlan {
  cid: string;
  course: BackupCourseRow;
  cache: Record<string, unknown>;
  payload: BackupPayload;
  ids: Record<string, string>;
}

/** The class row a restore makes, in COURSES shape. */
interface BackupCourseRow {
  id: string;
  name: string;
  description: string;
  gradeLevel: string;
  color: string | null | undefined;
  archived: boolean;
  displayOrder: number;
  gradingSystem: string;
  calcMethod: string;
  decayWeight: number;
  timezone: string;
  lateWorkPolicy: BackupCourseInfo['lateWorkPolicy'];
  block: string;
  curriculumTags: unknown[];
}

/** What restoreClassFromBackup returns: `sent` resolves with the server's counts, or null in Demo Mode. */
interface BackupRestoreResult {
  cid: string;
  course: BackupCourseRow;
  sent: Promise<unknown>;
}
