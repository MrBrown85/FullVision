// Shapes shared by shared/data-categories.js, shared/data-roster.js, shared/data-student-records.js and shared/data-withdrawn.js.
// Types only; no running code reads this file.

/**
 * A grading category as the cache (displayOrder, calcMode), a server or Class Settings row (display_order, calc_mode)
 * or a list kept with a queued save holds it. Every field is optional and open: callers pass rows of several shapes.
 */
export interface CategoryLike {
  id?: string | null;
  name?: unknown;
  weight?: unknown;
  displayOrder?: unknown;
  display_order?: unknown;
  calcMode?: unknown;
  calc_mode?: unknown;
}

/** A category list as kept with a queued save: the least that _categoryListsMatch reads. */
export type CategoryKept = {
  id: string | null;
  name: string;
  weight: number;
  displayOrder: number;
  calcMode: string;
};

/** A category row to compare (_categoryRowsInOrder). */
export interface CategoryOrdered {
  id: string | null;
  name: string;
  weight: number;
  mode: string;
  at: number;
  order: number;
}

/** What Class Settings keeps on this device for a class's categories (gb-category-draft-<cid>). */
export interface CategoryDraft {
  version?: number | null;
  rows?: unknown[];
  opened?: unknown[];
  typed?: unknown[];
  tried?: unknown[];
  note?: { why?: string; from?: string; rest?: boolean };
}

/** Kept with a queued save_categories: the list it was made over, and the copy it came from. */
export interface CategoryGuard {
  expected: CategoryKept[];
  copy?: { from: string; rest: boolean };
}

/** What the outbox hands the category guard (_guardCategorySave). */
export interface CategorySendOptions {
  viaOutbox?: boolean;
  versionAsked?: boolean;
  guard?: CategoryGuard;
  [field: string]: unknown;
}

/** The params of a save_categories call. */
export interface CategorySaveParams {
  p_course_id?: string;
  p_categories?: unknown;
  p_if_version?: number | null;
  p_idempotency_key?: unknown;
}

/** What the guard answers: the outbox hears `answer` instead of sending. */
export interface CategoryGuardAnswer {
  answer: unknown;
}

/** A class module (formerly unit) as the cache holds it (shared/data-student-records.js). */
export interface ModuleRow {
  id?: string;
  name?: string;
  color?: string | null;
  sortOrder?: number | null;
}

/** A student's Core Competency self-assessment, as the teacher enters it. */
export interface CoreSelfEntry {
  level: number | null;
  text?: string;
  goal?: string;
}

/** One entry of a class's Withdrawn list: L1-15's, with where the student sat in the roster. */
export type WithdrawnEntry = import('./L1-15.js').WithdrawnEntry & { index: number };

/** What a _writeRpc call resolves with: the data and the error, as the data layer reads them. */
export interface WriteResult {
  data?: unknown;
  error?: { message?: string; cancelled?: boolean; [key: string]: unknown } | null;
}
