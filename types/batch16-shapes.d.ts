// Shapes for teacher/dash-insights.js, teacher/report-one-panel.js, teacher/report-one-page.js,
// teacher/report-one-words.js and teacher/report-one-comment.js, written so those files pass
// `tsc --strict`. The shared client shapes (FvCourse, FvStudent, FvSection and the rest) are in
// data-shapes.d.ts. No running code reads this file.

/** One competency or folder as a column of the dashboard (DashInsights.columns). */
interface DashCol {
  key: string;
  which: { sectionId?: string; groupId?: string };
  label: string;
  title: string;
  note?: string;
  color: string;
  sectionIds: string[];
}

/** A next step, with the competency it is for named when its column is a folder. */
interface DashNext {
  text: string;
  label: string;
}

/** The segment of a column's bar a teacher opened: the column, and its level. */
interface DashPop {
  key: string;
  level: number;
}

/** One piece of work labelled Missing ('ns') or Late ('late') for a student. */
interface DashMissingItem {
  kind: string;
  student: FvStudent;
  assessment: FvAssessment;
}

/** The grid's sort: a column key and its direction. */
interface DashGridSort {
  key: string;
  dir: string;
}
