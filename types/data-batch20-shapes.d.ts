// Shapes for batch 20 of the strict-types work: the data layer's class and term code
// (shared/data-courses-terms.js), its server-call wrappers (shared/data-rpc-wrappers.js), assessments
// (shared/data-assessments.js), the class load (shared/data-class-bundle.js), the server's rows
// (shared/data-server-rows.js), the student page's reflections (shared/data-reflect.js), supabase.js
// and the two small flag and bulletin files. They list the fields those files read, written so they
// pass `tsc --strict`. The data getters are untyped, so each file casts what it reads to these at
// the call site. Types only; no running code reads this file.

// ── data-courses-terms ──

/** What a write call resolves with (shared/data.js _writeRpc); only the keys these files read are named. */
interface B20WriteResult {
  data?: any; // the server's answer, open
  error?: (RpcError & { cancelled?: boolean }) | null;
}

/** What createCourse reads of the new class's fields. */
interface B20CourseInput {
  name?: string;
  gradingSystem?: string;
  calcMethod?: string;
  decayWeight?: number | string;
  description?: string;
  gradeLevel?: string;
  timezone?: string;
  lateWorkPolicy?: any; // an object the policy editor makes, or null
  block?: string | null;
}

/** What updateCourse reads of the fields it changes. */
interface B20CourseUpdates {
  name?: string;
  description?: string;
  gradeLevel?: string;
  color?: string;
  gradingSystem?: string;
  calcMethod?: string;
  decayWeight?: number | string;
  timezone?: string;
  lateWorkPolicy?: any;
  block?: string | null;
  curriculumTags?: string[] | null;
  archived?: boolean;
  [field: string]: any;
}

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

/** The day-stamp of the "class opened" notes (shared/data-courses-terms.js _classOpenedToday). */
interface B20ClassOpened {
  day: string;
  ids: Record<string, boolean>;
}

/** One class-load timing (window.__fvPerf). */
interface B20LoadTiming {
  name: string;
  cid: string;
  ms: number;
  at: string;
}
