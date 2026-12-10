// Shapes for shared/obs-capture.js, shared/data-revisions.js, s/question-kinds.js, s/bulletins.js,
// s/bulletins-view.js and s/handouts.js, written so those files pass `tsc --strict`. Types only; no running code reads this.

/** A label table such as OBS_SENTIMENTS or OBS_CONTEXTS, read by key. */
type ObsCapLabelMap = Record<string, { label: string }>;

/** A student as the capture strip lists them (shared/obs-capture.js studentList). */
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

/* ── shared/data-revisions.js ───────────────────────────────── */

/** The row of the grade_return table a request keeps (the row as it was before Hide). */
interface RevisionGradeRow {
  is_draft?: boolean;
  returned_at?: string | null;
  returned_copy?: unknown;
  previous_copy?: unknown;
  updated_at?: string;
  seen_at?: string | null;
}

/** A Return for Revision request: Demo Mode's stored one, or the server's (`_live`). */
interface RevisionRequest {
  id: string;
  assessment_id: string;
  enrollment_id: string;
  what_to_fix: string;
  revise_by?: string | null;
  criterion_ids?: string[];
  keep_grade?: boolean;
  hidden?: boolean;
  hidden_row?: RevisionGradeRow | null;
  hide_ended_at?: string | null;
  first_submission_id?: string | null;
  first_version?: number;
  first_grade?: unknown;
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
  revision_grade_at_send?: unknown;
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

/** The class's requests, oldest first, and by piece then student (shared/data-revisions.js _revisionsByTime). */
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

/** The server's answer to a revision write (shared/data.js _writeRpc, through the outbox). */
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

/** One cell of the class's grades: a student's entries and ticks on one piece (shared/data-server-rows.js _gradeCells). */
interface RevisionCell {
  entries: unknown[];
  checks: unknown[];
}

/* ── s/question-kinds.js ────────────────────────────────────── */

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
