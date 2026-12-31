// Shapes for batch 20 of the strict-types work: the data layer's class and term code
// (shared/data-courses-terms.ts), its server-call wrappers (shared/data-rpc-wrappers.ts), assessments
// (shared/data-assessments.ts), the class load (shared/data-class-bundle.ts), the server's rows
// (shared/data-server-rows.ts), the student page's reflections (shared/data-reflect.ts), supabase.js
// and the two small flag and bulletin files. They list the fields those files read, written so they
// pass `tsc --strict`. The data getters are untyped, so each file casts what it reads to these at
// the call site. Types only; no running code reads this file.

// ── data-courses-terms ──

/** A reporting term as it is kept: the server's spelling of the keys. */
interface FvReportingTerm {
  ordinal: number;
  label: string;
  starts_on: string;
  ends_on: string;
  startsOn?: string; // other files read the camelCase spelling too
  endsOn?: string;
}

/** A reporting term as a caller may hand it in: either spelling of the dates, the number as text. */
interface B20TermInput {
  ordinal?: number | string;
  label?: string;
  starts_on?: string;
  startsOn?: string;
  ends_on?: string;
  endsOn?: string;
}

/** A class's block and name: what the class pickers read (a course row or a picker entry). */
interface B20BlockCourse {
  id?: string;
  block?: string | null;
  name?: string;
}

// ── data-rpc-wrappers ──

// ── data-assessments ──

/** A piece of work's collaboration settings as kept on the server (save_collab's p_config). */
interface B20CollabConfig {
  pairs?: string[][];
  groups?: string[][];
  excludedStudents?: string[];
  groupCount?: number;
  gradedSeparately?: string[];
  groupGradeAside?: GroupGradeAside;
  eachStudent?: string[]; // the rows graded for each student (shared/data-group-rows.ts)
  apart?: Record<string, string[]>; // student id → the rows graded apart from the group
}

/** The group's grade set aside, under the student who holds it. */
type GroupGradeAside = Record<string, { entries?: FvScoreEntry[]; checks?: string[] }>;

/** What the collaboration helpers read of a piece of work: a cache row, a backup row or `{ collaboration }`. */
interface B20CollabSource extends B20CollabConfig {
  collaboration?: string;
  collabMode?: string;
}

// ── data-class-bundle ──

// ── data-server-rows ──

// ── data-reflect ──

// ── supabase ──

/** An error from the auth client (shared/supabase.ts reads its name, status and message). */
interface B20AuthError {
  name?: string;
  status?: number; // absent for a network error
  message?: string;
}
