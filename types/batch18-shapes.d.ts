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
