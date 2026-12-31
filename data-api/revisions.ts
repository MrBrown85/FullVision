// Another try at a piece of work: asking for it, taking that back, and what the first one was given. The student keeps the
// first grade until the new one is returned.
import type { Cell } from './marks.ts';
import { readMark } from './marks.ts';
import type { Marking } from './marking.ts';
import { readMarking } from './marking.ts';
import type { Held } from '../layer/change.ts';
import { givenOn } from '../layer/grades/cell.ts';
import type { Marked } from '../layer/grades/marked.ts';
import { readMark as gradedAs } from '../layer/grades/marked.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { copyIn } from '../layer/revision.ts';
import { scoreLevelText } from '../shared/constants.ts';
import { formatShortDate, parseLocalDate } from '../shared/names-and-dates.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { keyOf, onPiece } from './classGrades.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ClassId, StudentId, RowId } from './ids.ts';
import { isTakingBack, keepReturned, readReturnState, takeBackNow } from './returns.ts';
import type { Again } from './sentWork.ts';
import { againOf } from './sentWork.ts';
import { isDraft, returning, revisionState, takesRevisions } from './standing.ts';
import { shortDay } from './waiting.ts';

/** open: asked for, and nothing in. in: in, and not graded yet. grading: its grade is a draft. returned: done. */
type RevisionStands = 'open' | 'in' | 'grading' | 'returned';

/** One criterion's or competency's level on each try, in words. '' for none. */
export interface RevisionRow {
  readonly rowId: RowId;
  readonly name: string;
  readonly before: string;
  /** The level's own key (Marking.levels). Null for none. */
  readonly beforeKey: number | null;
  readonly after: string;
  /** Asked about, and not graded again yet. */
  readonly isToPick: boolean;
}

export interface Revision {
  readonly stands: RevisionStands;
  /** "Tue, Nov 10". '' for no day. */
  readonly reviseBy: string;
  readonly asked: string;
  readonly note: string;
  /** "Nov 9". '' until it is in. */
  readonly day: string;
  /** Days it came before Revise By, or after it when below 0. Null with no day to hold it to. */
  readonly daysEarly: number | null;
  /** "Oct 30": the first try's. '' when it isn't known. */
  readonly firstDay: string;
  readonly rows: readonly RevisionRow[];
  /** The whole grade on each, once the new one is graded. */
  readonly result: RevisionResult | null;
}

export interface RevisionResult {
  readonly before: string;
  readonly after: string;
  /** The student can't see the new one yet. */
  readonly isDraft: boolean;
}

/** What is asked for. */
export interface RevisionAsk {
  readonly whatToFix: string;
  /** "2026-11-10", or ''. */
  readonly reviseBy: string;
  /** Only this row, or null for the whole piece. */
  readonly rowId: RowId | null;
}

const LONGEST = 2000;

const at = ({ studentId, assessmentId }: Cell) => ({ student: studentId, work: assessmentId });

/** "Tue, Nov 10". '' for no day. */
function byDay(day: string | null): string {
  return day
    ? parseLocalDate(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : '';
}

const levelAt = ({ hasOwnLevels, levels }: Marking, level: number, plusMinus: number) =>
  levels.find(each => each.level === level && (!hasOwnLevels || each.plusMinus === plusMinus));

/** "Developing +", or a rubric's own name for it. */
function levelWords(marking: Marking, level: number, plusMinus: number): string {
  if (!level) return '';
  const own = marking.hasOwnLevels && levelAt(marking, level, plusMinus);
  return own ? own.name : scoreLevelText(level, plusMinus);
}

/** The mark as it was when they were asked. */
const firstMark = (grades: Grades, piece: Piece, first: readonly Held[]): Marked =>
  gradedAs(piece, { parts: {}, returned: { given: first } }, 'returned', grades.of.today);

function rowsOf(cell: Cell, { asked }: Again, isGradedAgain: boolean): readonly RevisionRow[] {
  const marking = readMarking(cell.classId, cell.assessmentId);
  if (!marking) return [];
  const before = onPiece(cell.classId, cell.assessmentId, null, (grades, piece) =>
    firstMark(grades, piece, copyIn(asked)),
  );
  const now = readMark(cell).levels;
  return marking.rows.map(({ id, name }) => {
    const was = before?.levels.get(keyOf(id));
    const given = [was?.level ?? 0, was?.kept ?? 0] as const;
    const isAsked = !asked.criteria.length || asked.criteria.includes(keyOf(id));
    return {
      rowId: id,
      name,
      before: levelWords(marking, ...given),
      beforeKey: levelAt(marking, ...given)?.key ?? null,
      after: levelWords(marking, now[id]?.level ?? 0, now[id]?.plusMinus ?? 0),
      isToPick: !isGradedAgain && was !== undefined && isAsked,
    };
  });
}

/** "2.8", "18", "✓". '' for nothing given. */
function shown(grades: Pick<Grades, 'of' | 'mark'>, studentId: StudentId, piece: Piece): string {
  const given = givenOn(grades, studentId, piece);
  if (given.kind === 'level' || given.kind === 'points') return given.text;
  return given.kind === 'complete' ? '✓' : given.kind === 'incomplete' ? '✗' : '';
}

const resultOf = (cell: Cell, { asked }: Again): RevisionResult | null =>
  onPiece(cell.classId, cell.assessmentId, null, (grades, piece) => ({
    before: shown({ of: grades.of, mark: () => firstMark(grades, piece, copyIn(asked)) }, cell.studentId, piece),
    after: shown(grades, cell.studentId, piece),
    isDraft: isDraft(cell),
  }));

const STANDS = { open: 'open', sent: 'in', grading: 'grading', returned: 'returned' } as const;

const DAY = 86_400_000;

/** Null where nothing was asked for, or where Missing or Excused shows in its place. */
export const readRevision = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Revision | null => {
    const cell = { classId, studentId, assessmentId };
    const again = takesRevisions(classId) ? againOf(cell) : null;
    const state = returning().revisionOf(classId, at(cell))?.state;
    if (!again || !state || readMark(cell).locked) return null;
    const { asked, first, second } = again;
    const sent = second?.at ? dayOfMoment(classId, second.at) : '';
    const by = asked.reviseBy;
    const isGradedAgain = state === 'grading' || state === 'returned';
    return {
      stands: STANDS[state],
      reviseBy: byDay(by),
      asked: asked.whatToFix,
      note: second?.note ?? '',
      day: sent && formatShortDate(sent),
      daysEarly: by && sent ? Math.round((Date.parse(by) - Date.parse(sent)) / DAY) : null,
      firstDay: second ? shortDay(classId, first?.at) : '',
      rows: second ? rowsOf(cell, again, isGradedAgain) : [],
      result: second && isGradedAgain ? resultOf(cell, again) : null,
    };
  },
);

/** Whether another try can be asked for: one student's own work, in a class that takes work, with none asked for now, and
    no status on it that leaves nothing to return. */
export const mayRevise = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): boolean => {
  const cell = { classId, studentId, assessmentId };
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  if (!scoring || scoring === 'dibels' || !may(classId, 'edit') || !takesRevisions(classId)) return false;
  if (gradedWith(cell).length > 1 || revisionState(cell)) return false;
  return readReturnState(classId, studentId, assessmentId) !== null || readMark(cell).status === null;
});

const FAILED = 'This couldn’t be returned for revision. Try again.';

/** Returns the work, with its marks, and asks for another try. '' once it has, or what to say. */
export function askForRevision(cell: Cell, asks: RevisionAsk): Promise<string> {
  const { whatToFix, reviseBy, rowId } = asks;
  const { classId, studentId, assessmentId } = cell;
  if (!mayRevise(classId, studentId, assessmentId)) return Promise.resolve(FAILED);
  // It returns the work, so it settles a waiting Take Back as any Return does (returns.ts).
  if (isTakingBack(classId, assessmentId, studentId)) keepReturned();
  else takeBackNow();
  const asked = returning().revise(classId, at(cell), {
    whatToFix: whatToFix.slice(0, LONGEST),
    reviseBy: reviseBy || null,
    criteria: rowId ? [keyOf(rowId)] : [],
  });
  return Promise.resolve(asked ? '' : FAILED);
}

/** Withdraws the request. Pages already sent stay. */
export function takeBackRevision(cell: Cell): Promise<string> {
  if (may(cell.classId, 'edit')) returning().cancelRevision(cell.classId, at(cell));
  return Promise.resolve('');
}
