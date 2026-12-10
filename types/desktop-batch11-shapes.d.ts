// Shapes for teacher/router.js, teacher/dash-overview.js, teacher/assign-list.js,
// teacher/add-work-class.js, teacher/rubric-bank.js and teacher/report-one.js, written so
// those files pass `tsc --strict`. The shared client shapes (FvCourse, FvStudent,
// FvAssessment, FvRubric and the rest) are in data-shapes.d.ts. No running code reads this file.

/** A page module the router opens: what it calls on the page. */
interface RouterPage {
  init?: (params: Record<string, string>) => void;
  destroy?: Function;
}

/** One entry of the router's on-demand table: a page's scripts, or a feature's. */
interface RouterSpec {
  page?: string;
  title?: string;
  needs?: string[];
  scripts: string[];
}

/** A button press held while its scripts load. */
interface RouterPress {
  run: () => unknown;
  page: RouterPage | null;
}

/** What the Dashboard's top bar and overview panel are drawn from (teacher/dash-overview.js). */
interface DashOverviewOpts {
  cid: string;
  allStudents: FvStudent[];
  classAvg?: number | null;
  classChange?: { dir: number; text: string; since: string } | null;
  missing?: unknown[];
}

/** The Students heading's search, Show and sort controls. */
interface DashStudentControlsOpts {
  sortMode: string;
  searchQuery: string;
  showFlaggedOnly: boolean;
  flagCount: number;
  extraSort?: { value: string; label: string } | null;
}

/** One part of the class's grade mix: its students and the level or letter it stands for. */
interface DashDistribution {
  ids: string[];
  level: string | number;
  label: string;
}

/** classWorkCounts's answer (teacher/grader-work.js): what waits in a class. */
interface DashWorkCounts {
  tograde: number;
  toreturn: number;
  groups?: number;
  revised?: number;
  oldest?: string | null;
}

/** A student's question the Inbox holds (DashInboxQuestions.questionsIn). */
interface DashInboxQuestion {
  enrollment_id: string;
  assessment_id: string;
}

/** One row of Questions From Students. */
interface DashQuestionRow {
  cid: string;
  st: FvStudent;
  a: FvAssessment;
  text: string;
  at: string;
}

/** A category as the Assignments List reads it. */
interface AssignCategory {
  id: string;
  name?: string;
  weight?: number | string;
  displayOrder?: number;
  [field: string]: any;
}

/** A module as the Assignments List reads it. */
interface AssignModule {
  id: string;
  name?: string;
  [field: string]: any;
}
