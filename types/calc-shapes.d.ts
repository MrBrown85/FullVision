// Shapes shared/calc.ts reads from the data layer, which does not type them
// (getAssessments, getScores and the rest return untyped lists). Each has the
// one field calc.js can rely on and lets the rest through, so a typo in a field
// name is not caught; the data layer's own typing is the place to tighten them.

/** A piece of work, as getAssessments gives it. */
interface CalcAssessment {
  id: string;
  assigned_at?: string;
  categoryId?: string | null;
  category_id?: string | null;
  created?: string;
  created_at?: string;
  date?: string;
  dateAssigned?: string;
  date_assigned?: string;
  dueDate?: string;
  name?: string;
  rubricId?: string;
  rubric_id?: string;
  title?: string;
}

/** Work being made on the assessment form: the live values, with no id until it is saved. */
interface CalcAssessmentDraft {
  id?: string | null;
  categoryId?: string | null;
  category_id?: string | null;
  rubric?: CalcRubric | null;
  rubricId?: string;
  rubric_id?: string;
  title?: string;
  weight?: number | string | null;
  scoreMode?: string;
  maxPoints?: number | null;
}

/** A competency, folder or section of the learning map. */
interface CalcSection {
  id: string;
  name?: string;
  shortName?: string;
  subject?: string;
  color?: string;
  tags: FvTag[];
}

/** A student in a class list. */
interface CalcStudent {
  id: string;
  preferred?: string;
  firstName?: string;
  lastName?: string;
}

/** One score row or counted entry: what a student earned on one piece of work. */
interface CalcEntry extends FvScoreEntry {
  criterionId?: string;
  categoryId?: string | null;
  category_id?: string | null;
  wholeRubric?: boolean;
  rubricAverage?: number;
}

/** A column of the class grid or a printed sheet: one piece of work, read as points or as a level. */
interface CalcColumn {
  assessment: CalcAssessment;
  measure?: string;
  tagIds?: string[];
}

/** classColumnAverage's answer: the mean level, or for points work the mean points and the percent. */
interface CalcColumnAverage {
  avg: number;
  pct?: number | null;
  count?: number;
  mixed?: boolean;
}

/** classColumnSpread's answer: every counted value and where they fall. */
interface CalcSpread {
  points?: boolean;
  mixed?: boolean;
  low: number;
  high: number;
  lowPct: number;
  highPct: number;
  median: number;
  medianPct: number;
  count: number;
}

/** One student's counted value on a column (classColumnSpread). */
interface CalcCounted {
  sid: string;
  value: number;
  possible: number;
  pct?: number;
}

/** One boundary of a grading scale: the lowest percent of a proficiency band. */
interface CalcBoundary {
  min: number;
  proficiency: string;
}

/** A change to how a folder counts (previewFolderCountChange). */
interface CalcFolderChange {
  groupId?: string;
  on?: boolean;
}

/** A rubric, or one of its criteria or levels. */
interface CalcRubric {
  criteria?: CalcRubric[];
  displayOrder?: number;
  id?: string;
  label?: string;
  levelValues?: Record<string, number | string | null> | null;
  name?: string;
  tagIds?: string[];
  weight?: number | string | null;
}

/** A quiz question, its answer, its settings or a mark made from them. */
interface CalcQuizPart {}

/** A class's grading scale. */
interface CalcScale {}

/** A grade level or number a caller may have nothing for (a blank cell, no evidence yet). */
type CalcNumberish = number | string | null | undefined;

/** One row of getGroupedSections: a folder of competencies and the competencies in it. */
interface CalcGroupedRow {
  group: FvCompetencyGroup;
  sections: CalcSection[];
}
