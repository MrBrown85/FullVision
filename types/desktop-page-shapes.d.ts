// Shapes for the desktop pages teacher/page-assignments.ts, teacher/page-student.ts and
// teacher/page-gradebook.ts, written so those files pass `tsc --strict`. They list what each
// page holds in its state object and the few helper shapes its handlers share. The shared
// client shapes (FvCourse, FvStudent, FvAssessment, FvScoreEntry, FvRubric) are in
// data-shapes.d.ts. A field only this page assigns (and never reads) is `unknown`.
// No running code reads this file.

// ── page-gradebook ──

/** A grading category (an entry of getCategories). */
interface FvCategory {
  id: string;
  name?: string;
  displayOrder?: number;
  weight?: number;
}

/** A proficiency level used as the key of PROF_COLORS, PROF_TINT and PROF_LABELS (0 is none). */
type ProfLevel = 0 | 1 | 2 | 3 | 4;

// ── page-student ──
