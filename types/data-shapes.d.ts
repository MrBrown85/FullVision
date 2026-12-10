// Shapes shared by shared/data*.js, written so the data layer passes `tsc --strict`.
// Loose on purpose: a field holds a class's rows, keyed by course id, and the rows'
// own shapes live in the files that read them. Comments only; no running code reads this.

/** The in-memory cache (shared/data.js `_cache`): two global fields, then one object per course-keyed field. */
interface DataCache {
  courses: Record<string, any> | null;
  config: Record<string, any> | null;
  [field: string]: any;
}

/** A course's local-edit counter (shared/data.js `_localWrites`). */
interface LocalWriteRecord {
  at: number;
  fields: Record<string, number>;
}

/** Any object whose keys are ids or names and whose values this file does not look into. */
type AnyMap = Record<string, any>;
