// Shapes for teacher/report-blocks.ts (the report's blocks), written so that file passes
// `tsc --strict`. Students, assessments, sections, tags and scores are the shapes in
// data-shapes.d.ts; these are what the blocks pass between their own functions, and what
// a report asks of a block. No running code reads this file.

/** The report a block is drawn for: its term, and a comment still being typed. */
interface ReportBlockCtx {
  termId: string;
  termLabel?: string;
  /** The questionnaire's unsaved draft of the Teacher Comment. */
  narrativeOverride?: string | null;
}

/** What the report's designer sets on one block (each is read by the block named in report-blocks.js). */
interface ReportBlockOptions {
  size?: string;
  school?: boolean;
  dates?: boolean;
  teacher?: boolean;
  studentNumber?: boolean;
  studentPage?: boolean;
  name?: string;
  student?: boolean;
  rated?: boolean;
  desc?: boolean;
  scale?: boolean;
  evidence?: boolean;
  noEvidence?: string;
  assignments?: boolean;
  ican?: boolean;
  areas?: string;
  area?: string;
  latest?: boolean;
  startNow?: boolean;
  best?: boolean;
  toward?: boolean;
  list?: boolean;
  score?: boolean;
  word?: string | boolean;
  change?: boolean;
  assessed?: boolean;
  family?: boolean;
  order?: string;
  overall?: boolean;
  rows?: string;
  facts?: boolean;
  wording?: Partial<ReportWording>;
  writeLines?: number | string;
  intro?: boolean | string;
  period?: string;
  late?: boolean;
  blank?: boolean;
  goal?: boolean;
  title?: string;
  strength?: boolean;
  core?: boolean;
  text?: string;
}

/** One statement of a form the student fills in: its label, and the prompt and group it prints under. */
interface ReportWordingItem {
  label?: string;
  prompt?: string;
  group?: string;
}

/** The words of a block that prints a form (the Parent Response and the Student Reflections); each form adds its own fields. */
interface ReportWording {
  title: string;
  intro: string;
  [field: string]: any; // any: left open: three forms with different fields, edited by field name (teacher/report-one-*.ts); closing it needs a union per form
}

/** A BC Core Competency (CORE_COMPETENCIES). */
interface ReportCoreCompetency {
  id: string;
  label: string;
  group: string;
}

/** One reflection the student wrote, with its questions and answers (StudentVoice.profile). */
interface ReportReflection {
  kind: string;
  title?: string;
  items: Array<{
    q: { kind: string; core_ids?: string[] };
    v?: { json?: { why?: Record<string, string> } } | null;
  }>;
}

/** One reporting term of the class (getReportingTerms). */
interface ReportBlockTerm {
  ordinal: number;
  label?: string;
  starts_on: string;
  ends_on: string;
}

/** A student's saved term rating, as the blocks read it. */
interface ReportTermRating {
  narrative?: string;
  approvedAt?: string;
  ieDeadline?: string;
  focusSectionId?: string;
  habits?: Record<string, number>;
}

/** One work habit (CommentBank.HABITS). */
interface ReportHabit {
  key: string;
  name: string;
  desc?: string;
}

/** A competency group with its sections, as getGroupedSections lists it. */
interface ReportGroup {
  group: FvCompetencyGroup & { name: string; color: string };
  sections: FvSection[];
}

/** getGroupedSections: the groups, and the sections in none. */
interface ReportGrouped {
  groups: ReportGroup[];
  ungrouped: FvSection[];
}

/** A scored piece of work on a competency: its highest mark, or its whole mark. */
interface ReportWork {
  a: FvAssessment;
  score: number;
  /** The piece's date. */
  d?: string;
  ownPct?: number | null;
  /** The text the piece prints in place of a mark. */
  text?: string;
}

/** A competency (or a group's average) with its level then and now and the work it rests on. */
interface ReportProfRow {
  sec?: FvSection;
  name: string;
  then: number;
  now: number;
  ev: { count: number; list: ReportWork[] };
  /** The competencies a group row stands for. */
  count?: number;
}

/** The Focus Area (_areaRows, focusAreaBare). */
interface ReportAreaRow {
  sec: FvSection;
  name: string;
  then: number;
  now: number;
  thenLabel: string;
  /** Set when the questionnaire picked it. */
  picked?: boolean;
  /** Set when the biggest change, or the lowest level, picked it. */
  by?: string;
}

/** The levels at the last report (_lastReportLevels). */
interface ReportLastLevels {
  label: string;
  levels: number[];
}

/** A student's mark on one competency of one piece, as getTagScores gives it: a level, never empty. */
type ReportScore = FvScoreEntry & { assessmentId: string; tagId: string; score: number };

/** A term's attendance (getTermAttendance), with this term's share when it is known. */
interface ReportAttendance {
  absences: number | null;
  lates: number | null;
  termUnknown: boolean;
  absencesThisTerm?: number | null;
  latesThisTerm?: number | null;
}
