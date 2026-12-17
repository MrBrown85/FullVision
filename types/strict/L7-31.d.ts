// Shapes shared by the files of strict batch L7-31 (data-markup-student.js, data-term-ratings.js). Types only.

/** One page's given marks as the student sees them: _studentMarkupFiles. */
export interface StudentMarkupFile {
  file_id: string;
  marks: FlMarks;
  given_at: string | null;
}

/** The fields a term-rating save carries: any of them, as the caller changed them. Each key is a TERM_RATING_WIRE key (or absences, lates). */
export interface TermRatingPatch {
  narrative?: unknown;
  workHabits?: unknown;
  participation?: unknown;
  socialTraits?: unknown;
  dimensions?: unknown;
  strengths?: unknown;
  growthAreas?: unknown;
  mentionAssessments?: unknown;
  mentionObs?: unknown;
  habits?: unknown;
  approvedAt?: unknown;
  reportingBasis?: unknown;
  ieDeadline?: unknown;
  draftMeta?: unknown;
  focusSectionId?: unknown;
  absences?: unknown;
  lates?: unknown;
}

/** getTermAttendance: totals to date, the change since the last earlier report, and where each came from. */
export interface TermAttendance {
  absences: number | null;
  lates: number | null;
  termUnknown: boolean;
  [field: string]: number | string | boolean | null;
}

/** The card widgets as saved: the keys shown in order, and the keys turned off. */
export interface WidgetConfig {
  order?: string[];
  disabled?: string[];
}
