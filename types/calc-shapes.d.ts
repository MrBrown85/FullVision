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
  isDraft?: boolean;
  name?: string;
  rubricId?: string;
  rubric_id?: string;
  title?: string;
  maxPoints?: number | null;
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
  pct?: number; // points work only: pooled
  percent?: number; // levels only: the mean of the students' percents
  count: number;
  mixed?: boolean;
}

/** classColumnSpread's answer: every counted value and where they fall. */
interface CalcSpread {
  values: CalcCounted[];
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
  possible?: number; // points work only
  pct: number;
}

/** What columnCountedValue gives: a level with its percent, or points earned out of the student's total. */
interface CalcCountedColumn {
  value: number;
  percent: number;
  earned: number;
  possible: number;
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

/** A quiz question as list_quiz returns it (its key beside it when the teacher reads it). */
interface CalcQuizQuestion {
  id: string;
  kind: string;
  points?: number | string | null;
  body?: CalcQuizBody | null;
  for_everyone?: string | null;
  tag_id?: string | null;
  archived_at?: string | null;
  key?: CalcQuizKey;
  choices?: { id: string; text: string }[] | null;
}

/** A question's body: the four level descriptors, the blanks, the match items, the unit. */
interface CalcQuizBody {
  levels?: unknown[] | null;
  parts?: (string | { id: string })[];
  items?: { id: string; text: string }[];
  unit?: string;
  unit_hidden?: boolean;
  fractions?: boolean;
}

/** A right answer or a student's answer to one question: a choice's ids, a True or False, a number, a Short Answer's
 *  text (a key: its accepted texts), or a blank's or an item's by id (QzAnswer, as save_quiz takes it). */
type CalcQuizValue = QzAnswer;

/** A question's key: its right answer, accepted answers, tolerance and marking rules. */
interface CalcQuizKey {
  answer?: CalcQuizValue;
  accepted?: CalcQuizValue[];
  tolerance?: number | string | null;
  rules?: CalcQuizRules | null;
}

/** The marking switches on a key (Spelling, Unit Required, Others, Scoring). */
interface CalcQuizRules {
  ignore_spaces?: boolean;
  ignore_caps?: boolean;
  ignore_accents?: boolean;
  unit_required?: boolean;
  missing_unit?: string;
  others?: string;
  score?: string;
}

/** What a student answered to one question. */
interface CalcQuizAnswer {
  question_id: string;
  answer?: CalcQuizValue;
  given_points?: number | null;
  given_level?: number | null;
  note?: string | null;
}

/** The teacher's review of one answer (Doesn't Count, Change Points, Count As Right). */
interface CalcQuizReview {
  question_id: string;
  reason?: string | null;
  points?: number | null;
  note?: string | null;
  note_only_me?: boolean;
  updated_at?: string | null;
}

/** A fix a student sent for an answer after the quiz came back. */
interface CalcQuizFix {
  question_id: string;
  answer?: CalcQuizValue;
}

/** One try a student sent: its answers, the teacher's reviews and the fixes. */
interface CalcQuizTry {
  attempt_id?: string;
  try: number;
  sent_at?: string | null;
  answers?: CalcQuizAnswer[];
  reviews?: CalcQuizReview[];
  fixes?: CalcQuizFix[];
}

/** One answer's mark (_quizMarkAnswer): points earned and how it went. */
interface CalcQuizMark {
  earned: number;
  result: string;
  level?: number;
}

/** One sent try, marked (_quizMarkTry): each question's mark and what the try earned, could earn, and waits on. */
interface CalcQuizTryMark {
  attempt_id?: string;
  try: number;
  sent_at?: string | null;
  possible: number;
  questions: Record<string, CalcQuizMark>;
  fixed: Record<string, string>;
  earned: number;
  waiting: number;
  blank: number;
}

/** A quiz's total as quizSuggestions works it out, and what the competencies read it by. */
interface CalcQuizTotal {
  earned: number;
  possible: number;
  state: string;
  level: number;
}

/** What _quizCompetencies reads of the try that counts. */
interface CalcQuizCounted {
  counted: CalcQuizTryMark | null;
  held: boolean;
  last: CalcQuizTryMark | undefined;
  state: string;
  total: CalcQuizTotal;
  complete: boolean;
}

/** A quiz's settings as quizSuggestions reads them. */
interface CalcQuizSettings {
  tagIds?: string[];
  scoring?: string;
  tries?: number;
  counts?: string;
  back?: string | null;
  maxPoints?: number;
}

/** One competency's suggestion from a quiz (_quizCompetencies, filled in by _quizCompetencyByLevel). */
interface CalcQuizCompetency {
  tagId: string;
  questions: number;
  earned: number;
  possible: number;
  state: string;
  level: number;
  levels?: number[];
  fromPoints?: boolean;
}

/** Which competency or folder of the learning map a class view reads: one of the two ids. */
interface CalcCompetencyPick {
  sectionId?: string | null;
  groupId?: string | null;
}

/** A class's grading scale. */
interface CalcScale {}

/** A grade level or number a caller may have nothing for (a blank cell, no evidence yet). */
type CalcNumberish = number | string | null | undefined;

/** One row of getGroupedSections: a folder of competencies and the competencies in it. */
interface CalcGroupedRow {
  group: FvCompetencyGroup;
  sections: CalcSection[];
}

// A course's grade as getCourseLetterData gives it: the mean level, the % shown and its letter.
interface CourseLetter {
  Q: number | null;
  R: number | null;
  S: string | null;
}
// What a rubric criterion rolls up to (_criterionIndex).
interface CriterionInfo {
  tagIds: string[];
  name: string;
  rubricId?: string;
}
// What one piece of work measures now (_pieceIndex).
interface PieceIndexEntry {
  keys: string[];
  fed: Record<string, boolean> | null;
}
// getCountedTagScores with what it was made from (_countedScoresCache).
interface CountedScoresHit {
  scores: CalcEntry[];
  categories: FvCategory[];
  counted: import('../shared/calc.ts').Score[];
}
// What a student counts for in a column (_columnValueCache), and the assessment it was read from.
interface ColumnValueHit {
  assessment: CalcAssessment;
  value: ReturnType<typeof import('../shared/calc.ts')._countedInColumn>;
}
// shared/calc.ts's fourteen caches in the order _swapProfCaches puts them in and gives them back.
type ProfCaches = [
  Record<string, CalcEntry[]>,
  Record<string, Record<string, CriterionInfo> | Record<string, string[]>>,
  Record<string, number>,
  Record<string, Record<string, number>>,
  Record<string, Map<string, CalcAssessment>>,
  Record<string, Map<string, CalcSection>>,
  Record<string, null | number | (number | null)>,
  Record<string, number | null>,
  Record<string, CourseLetter>,
  Record<string, Map<string, PieceIndexEntry>>,
  Record<string, Map<string, number>>,
  Record<string, CalcEntry[]>,
  Record<string, CountedScoresHit>,
  Record<string, ColumnValueHit>,
];
