/* Shapes shared by teacher/cm-grading-bars.ts, cm-reflect-answers.js and cm-relink.js. */

/** One old course the crosswalk says the bank dropped or renamed. */
export interface CrosswalkCourse {
  name?: string;
  now?: string;
  dropped?: boolean;
  decided?: boolean;
  successors: string[];
}

/** One old competency (its code and wording) with the new bank ids that replace it. */
export interface CrosswalkRow {
  code: string;
  raw: string;
  to: string[];
  kind?: string;
}

/** curriculum_crosswalk.json, as Re-link reads it. */
export interface Crosswalk {
  courses: Record<string, CrosswalkCourse>;
  pairs: Record<string, CrosswalkRow[]>;
}

/* ── teacher/cm-reflect-answers.ts: a reflection, its answers, and what the Summary counts ── */
