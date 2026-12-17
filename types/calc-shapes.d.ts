// Shapes shared/calc.js reads from the data layer, which does not type them
// (getAssessments, getScores and the rest return untyped lists). Each has the
// one field calc.js can rely on and lets the rest through, so a typo in a field
// name is not caught; the data layer's own typing is the place to tighten them.

/** A piece of work, as getAssessments gives it. */
interface CalcAssessment {
  id: string;
  [field: string]: any;
}

/** Work being made on the assessment form: the live values, with no id until it is saved. */
interface CalcAssessmentDraft {
  id?: string | null;
  [field: string]: any;
}

/** A competency, folder or section of the learning map. */
interface CalcSection {
  id: string;
  [field: string]: any;
}

/** A student in a class list. */
interface CalcStudent {
  id: string;
  [field: string]: any;
}

/** One score row or counted entry: what a student earned on one piece of work. */
interface CalcEntry {
  [field: string]: any;
}

/** A rubric, or one of its criteria or levels. */
interface CalcRubric {
  [field: string]: any;
}

/** A quiz question, its answer, its settings or a mark made from them. */
interface CalcQuizPart {
  [field: string]: any;
}

/** A class's grading scale. */
interface CalcScale {
  [field: string]: any;
}

/** A grade level or number a caller may have nothing for (a blank cell, no evidence yet). */
type CalcNumberish = number | string | null | undefined;
