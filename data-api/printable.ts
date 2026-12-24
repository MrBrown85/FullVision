// What there is to print of a piece of work, or of a rubric by itself, and for whom.
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RubricId, StudentId } from './ids.ts';
import { toAssessmentId, toRubricId, toStudentId } from './ids.ts';
import './layer.ts';
import { pieceTotal } from '../shared/calc.ts';
import { formatPoints, isCompletionScored, isScoreEntered } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { displayNameWithLast } from '../shared/data-utilities.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { pieceOf } from './piece.ts';
import type { NameOnSheet } from './rubricSheets.ts';
import { asHandout, dateOf, entriesOf, givenOn, roster } from './rubricSheets.ts';
import type { SheetRubric } from './rubricShown.ts';
import { ownRubric, rowsOf, rubricOn, shapeOf } from './rubricShown.ts';

/** Work a sheet can be printed for. */
export interface PrintedWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** "Oct 10, 2026" */
  readonly date: string;
}

/** The work that uses a rubric, newest first. */
export const readPrintedWork = kept((classId: ClassId, rubricId: RubricId): readonly PrintedWork[] =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => piece['rubricId'] === rubricId)
    .sort((one, other) => textOf(other['date']).localeCompare(textOf(one['date'])))
    .map(piece => ({
      id: toAssessmentId(piece['id']),
      title: textOf(piece['title']) || 'Untitled',
      date: dateOf(piece),
    })),
);

/** What there is to print of a piece of work. */
export interface Printable {
  readonly title: string;
  readonly kind: 'rubric' | 'points' | 'complete';
  /** The rubric of the teacher's own that it uses. */
  readonly rubricId: RubricId | null;
  /** "Lab Rubric · 3 Criteria", "Out of 20" or "Complete or Incomplete". */
  readonly about: string;
  readonly hasDescription: boolean;
  readonly rubric: SheetRubric | null;
}

function printableOf(classId: ClassId, rubric: Fields | null, piece: Fields | null): Printable | null {
  const top = {
    title: textOf(piece?.['title']) || textOf(rubric?.['name']) || 'Untitled',
    hasDescription: textOf(piece?.['description']).trim() !== '',
  };
  if (rubric) {
    const count = listOf(rubric['criteria']).length;
    const own = rowsOf(rubric) === 'criteria' ? toRubricId(rubric['id']) : null;
    const about = `${textOf(rubric['name'])} · ${count} ${count === 1 ? 'Criterion' : 'Criteria'}`;
    return { ...top, kind: 'rubric', rubricId: own, about, rubric: shapeOf(classId, rubric) };
  }
  if (!piece) return null;
  return isCompletionScored(piece)
    ? { ...top, kind: 'complete', rubricId: null, about: 'Complete or Incomplete', rubric: null }
    : { ...top, kind: 'points', rubricId: null, about: `Out of ${formatPoints(pieceTotal(piece))}`, rubric: null };
}

/** Null for a reading benchmark, which prints a sheet of its own, and for what is gone. */
export const readPrintable = kept((classId: ClassId, assessmentId: AssessmentId): Printable | null => {
  const piece = pieceOf(classId, assessmentId);
  if (readAssessment(classId, assessmentId)?.scoring === 'dibels') return null;
  return printableOf(classId, rubricOn(classId, piece), piece);
});

export const readPrintableRubric = kept((classId: ClassId, rubricId: RubricId): Printable | null =>
  printableOf(classId, ownRubric(classId, rubricId), null),
);

export interface SheetStudent {
  readonly id: StudentId;
  readonly name: string;
  readonly isScored: boolean;
}

/** The class by last name, and who has something to print. */
export const readSheetStudents = asHandout((classId: ClassId, assessmentId: AssessmentId): readonly SheetStudent[] => {
  const piece = pieceOf(classId, assessmentId);
  const rubric = rubricOn(classId, piece);
  const isScored = (id: StudentId): boolean => {
    const entries = entriesOf(classId, id, assessmentId);
    if (!rubric) return entries.some(entry => isScoreEntered(piece, entry));
    return listOf(rubric['criteria']).some(row => givenOn(fieldsOf(row), entries).level > 0);
  };
  return roster(classId).map(student => ({
    id: toStudentId(student['id']),
    name: displayNameWithLast(student),
    isScored: isScored(toStudentId(student['id'])),
  }));
});

/** Whether the class's drafts and returned grades have loaded. Until then nothing can be printed. */
export const canPrint = (classId: ClassId): boolean => ReportScores.ready(classId);

/** What the teacher last chose, kept on this device in the shape today's app keeps it. */
export interface KeptPrinting {
  /** full, half or quarter. '' before the first. */
  readonly size: string;
  readonly name: NameOnSheet;
  readonly include: Readonly<Record<string, boolean>>;
}

const KEPT = 'rubric-print-options';

export function readKeptRubricPrinting(): KeptPrinting {
  const { layout, nameStyle, include } = fieldsOf(_safeParseLS(KEPT, null));
  const parts = Object.entries(fieldsOf(include)).filter(([, isOn]) => typeof isOn === 'boolean');
  return {
    size: textOf(layout),
    name: nameStyle === 'first' ? 'first' : 'preferred',
    include: Object.fromEntries(parts.map(([part, isOn]) => [part, isOn === true])),
  };
}

export function keepRubricPrinting({ size, name, include }: KeptPrinting): void {
  _safeLSSet(KEPT, JSON.stringify({ layout: size, nameStyle: name, include }));
}
