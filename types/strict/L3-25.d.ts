/** Shapes shared by batch L3-25 (the handouts and links file, and its neighbours). */

/** A handout or link as the class's store keeps it (shared/data-resources.js, _resFromServer). */
export interface ResRow {
  id: string;
  assessment_id: string;
  kind: string;
  title: string;
  url: string | null;
  page_count: number | null;
  bytes?: number | null;
  status: string;
  position: number;
  created_at: string | null;
  pages: string[] | null;
  file?: string | null;
  original?: string | null;
}

/** The class's store of handouts and links: its rows, and the ids removed here whose removal has not landed. */
export interface ResStore {
  rows: ResRow[];
  gone: string[];
}

/** One handout upload on its way (shared/data-resources.js, _handoutStart). */
export interface ResUploadRec {
  key: string;
  cid: string;
  aid: string;
  rid: string;
  local?: string;
  title: string;
  n: number;
  ids: string[];
  batch?: unknown;
  kind: string;
  original: { ids?: string[]; batch?: unknown; bytes?: number } | null;
  placed?: boolean;
}

/** The photo queue's batch for a handout: what _handoutCommit reads. */
export interface ResBatch {
  key: string;
  ids: { resource: string; course: string };
  files: { path: string; order?: number }[];
}

/** A page the photo queue holds, as _handoutCommit reads it. */
export interface ResQueuedPage {
  id: string;
  batch?: unknown;
  order?: number;
}

/** A resource row as the server's list_course_resources and add calls send it. */
export interface ServerRes {
  id?: string;
  assessment_id?: string;
  kind?: string;
  title?: string;
  url?: string | null;
  page_count?: number | null;
  bytes?: number | null;
  status?: string;
  position?: number;
  created_at?: string | null;
  path?: string | null;
  paths?: string[];
  original?: string | null;
  original_path?: string | null;
}

/** A handout or link as the screens read it (getAssessmentResources). */
export interface ResOut {
  id: string;
  assessmentId: string;
  kind: string;
  title: string;
  url: string | null;
  host: string;
  pageCount: number;
  bytes: number;
  hasOriginal: boolean;
  status: 'uploading' | 'ready';
  position: number;
}

/** The resource caches data.js declares as {}: class id to what it holds. */
export interface ResCaches {
  memo: Record<string, { raw: string | null; value: ResStore }>;
  readAt: Record<string, number>;
  reading: Record<string, Promise<void> | undefined>;
}

/** The group a grading list draws as one block (AssignRubricGrading._groupRowFor's view). */
export interface GroupBlockView {
  label: string;
  linked: string[];
  members: string[];
}

/** A row of a group's block: a criterion or a competency, with the score keys its line writes. */
export interface GroupLineRow {
  id: string;
  keys?: string[];
}

/** Who the lines of one row write for: the group's line (undefined on a row Graded Individually, null when no one has it) and each member's own. */
export interface GroupLineSids {
  group: string | null | undefined;
  own: string[];
}

/** Draws one line of a row for a student. */
export type GroupLineDraw = (sid: string, row: GroupLineRow) => string;

/** What the Class Manager hands Points and Proficiency's edit (CmPtsEdit.configure). */
export interface CmPtsEditHost {
  state: import('../../teacher/dash-class-manager.js').CmState;
  render: () => void;
  refreshCheck?: typeof import('../../teacher/cm-grading.js').CmGrading.refreshCheck;
  endedTerm: typeof import('../../teacher/cm-grading.js').CmGrading._cmEndedTerm;
  openCopy: (opts: { only: string }) => void;
}

/** The scale the draft and the ruler hold (the Class Manager's grading scale). */
export type CmPtsScale = import('./L2-22.js').ModelScale;

/** What bootstrap_teacher and list_teacher_courses answered (shared/data-landing.js). */
export interface BootstrapData {
  teacher?: { id?: string; [field: string]: unknown };
  courseRows?: { id: string; is_archived?: boolean; [field: string]: unknown }[];
}

/** A group piece's collab_config as save_collab carries it (shared/data-group-rows-set.js). */
export interface CollabConfig {
  pairs?: unknown[];
  groups?: unknown[];
  excludedStudents?: unknown;
  gradedSeparately?: unknown;
  groupGradeAside?: Record<string, unknown>;
  eachStudent?: unknown;
  apart?: Record<string, unknown>;
  [field: string]: unknown;
}
