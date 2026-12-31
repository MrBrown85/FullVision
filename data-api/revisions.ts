// Another try at a piece of work: asking for it, taking that back, and what the first one was given. Every rule is
// shared/data-revisions.ts's. The student keeps the first grade until the new one is returned.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import './layer.ts';
import { assessmentCellValue, formatLevel } from '../shared/calc.ts';
import { scoreLevelText } from '../shared/constants.ts';
import { getRevisionFirstCell } from '../shared/data-grades.ts';
import { getRevisionRequest, getSubmissionVersions } from '../shared/data-revisions.ts';
import { formatShortDate, parseLocalDate } from '../shared/data-utilities.ts';
import { courseDayOf } from '../shared/data.ts';
import { GradeState } from '../shared/grade-state.ts';
import { Grader, GraderWork } from '../shared/grader.ts';
import { gradedWith } from './groups.ts';
import type { Cell } from './marks.ts';
import { readMark } from './marks.ts';
import type { Marking } from './marking.ts';
import { readMarking } from './marking.ts';
import { pieceOf } from './piece.ts';
import { isTakingBack, keepReturned, takeBackNow } from './returns.ts';

/** The newest request on one student's piece, as the data layer has it. Null for none, or one taken back. */
export function requestOf({ classId, studentId, assessmentId }: Cell): Fields | null {
  if (!GraderWork.revisionsOnInClass(classId)) return null;
  const asked = fieldsOf(getRevisionRequest(classId, studentId, assessmentId));
  return asked['id'] && asked['state'] !== 'cancelled' ? asked : null;
}

/** Whether the second try is in. */
export const isRevisionIn = (asked: Fields | null): asked is Fields =>
  asked !== null && Boolean(asked['revision_submission_id']) && asked['state'] !== 'open';

/** The first try. */
export function firstSentOf({ classId, studentId, assessmentId }: Cell, asked: Fields): Fields | null {
  const all = listOf(getSubmissionVersions(classId, studentId, assessmentId)).map(fieldsOf);
  return all.find(one => one['id'] === asked['first_submission_id']) ?? all[0] ?? null;
}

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

const dayIn = (classId: ClassId, time: unknown): string => (time ? textOf(courseDayOf(classId, textOf(time))) : '');
const shortDay = (day: string): string => day && textOf(formatShortDate(day));

function byDay(day: unknown): string {
  const date = parseLocalDate(textOf(day));
  if (!day || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

const levelAt = ({ hasOwnLevels, levels }: Marking, level: number, plusMinus: number) =>
  levels.find(at => at.level === level && (!hasOwnLevels || at.plusMinus === plusMinus));

/** "Developing +", or a rubric's own name for it. */
function levelWords(marking: Marking, level: number, plusMinus: number): string {
  if (!level) return '';
  const own = marking.hasOwnLevels && levelAt(marking, level, plusMinus);
  return own ? own.name : textOf(scoreLevelText(level, plusMinus));
}

function rowsOf(cell: Cell, asked: Fields): readonly RevisionRow[] {
  const marking = readMarking(cell.classId, cell.assessmentId);
  if (!marking) return [];
  const first = fieldsOf(asked['first_grade']);
  const all = { ...fieldsOf(first['tags']), ...fieldsOf(first['criteria']) };
  const named = listOf(asked['criterion_ids']).map(toRowId);
  const now = readMark(cell).levels;
  return marking.rows.map(({ id, name }) => {
    const was = fieldsOf(Object.entries(all).find(([key]) => key === id)?.[1]);
    const given = [numberOf(was['value']) ?? 0, numberOf(was['modifier']) ?? 0] as const;
    const before = levelWords(marking, ...given);
    const isAsked = !named.length || named.includes(id);
    return {
      rowId: id,
      name,
      before,
      beforeKey: levelAt(marking, ...given)?.key ?? null,
      after: levelWords(marking, now[id]?.level ?? 0, now[id]?.plusMinus ?? 0),
      isToPick: asked['state'] === 'sent' && before !== '' && isAsked,
    };
  });
}

function shownIn(classId: ClassId, value: unknown): string {
  const cell = fieldsOf(value);
  if (cell['kind'] === 'level') return textOf(formatLevel(classId, numberOf(cell['value']) ?? 0));
  return cell['kind'] === 'none' ? '' : textOf(cell['text']);
}

function resultOf({ classId, studentId, assessmentId }: Cell, asked: Fields): RevisionResult | null {
  if (asked['state'] !== 'grading' && asked['state'] !== 'returned') return null;
  const first: unknown = getRevisionFirstCell(classId, studentId, assessmentId);
  if (!first) return null;
  return {
    before: shownIn(classId, first),
    after: shownIn(classId, assessmentCellValue(classId, studentId, handBack(pieceOf(classId, assessmentId) ?? {}))),
    isDraft: GradeState.stateOf(classId, studentId, assessmentId) === GradeState.DRAFT,
  };
}

const STANDS = { open: 'open', sent: 'in', grading: 'grading', returned: 'returned' } as const;
const DAY = 86_400_000;

/** Null where nothing was asked for, or where Missing or Excused shows in its place. */
export const readRevision = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Revision | null => {
    const cell = { classId, studentId, assessmentId };
    const asked = requestOf(cell);
    const state = asked && oneOf(asked['state'], ['open', 'sent', 'grading', 'returned']);
    if (!asked || !state || readMark(cell).locked) return null;
    const isIn = isRevisionIn(asked);
    const sent = isIn ? dayIn(classId, asked['revision_sent_at']) : '';
    const first = isIn ? firstSentOf(cell, asked) : null;
    const by = textOf(asked['revise_by']).slice(0, 10);
    return {
      stands: STANDS[state],
      reviseBy: byDay(by),
      asked: textOf(asked['what_to_fix']),
      note: textOf(asked['revision_note']),
      day: shortDay(sent),
      daysEarly: by && sent ? Math.round((Date.parse(by) - Date.parse(sent)) / DAY) : null,
      firstDay: shortDay(dayIn(classId, first?.['sent_at'] || first?.['created_at'] || asked['first_returned_at'])),
      rows: isIn ? rowsOf(cell, asked) : [],
      result: isIn ? resultOf(cell, asked) : null,
    };
  },
);

/** Whether another try can be asked for: one student's own work, in a class that takes work, with none asked for now, and
    no status on it that leaves nothing to return. */
export const mayRevise = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): boolean => {
  const cell = { classId, studentId, assessmentId };
  const students = [...gradedWith(cell)];
  if (!may(classId, 'edit')) return false;
  const area = GraderWork.returnArea(classId, handBack(pieceOf(classId, assessmentId)), studentId, students, {
    revisions: true,
  });
  return Boolean(fieldsOf(area)['revise']);
});

/** What is asked for. */
export interface RevisionAsk {
  readonly whatToFix: string;
  /** "2026-11-10", or ''. */
  readonly reviseBy: string;
  /** Only this row, or null for the whole piece. */
  readonly rowId: RowId | null;
}

const newKey = (): string => crypto.randomUUID();

/** Returns the work, with its marks, and asks for another try. '' once it has, or what to say. */
export async function askForRevision(cell: Cell, asks: RevisionAsk): Promise<string> {
  const { classId, studentId, assessmentId } = cell;
  if (!mayRevise(classId, studentId, assessmentId)) return FAILED;
  // It returns the work, so it settles a waiting Take Back as any Return does (returns.ts).
  if (isTakingBack(classId, assessmentId, studentId)) keepReturned();
  else takeBackNow();
  const request = {
    what_to_fix: asks.whatToFix.slice(0, 2000),
    revise_by: asks.reviseBy || null,
    criterion_ids: asks.rowId ? [asks.rowId] : [],
  };
  const answer = fieldsOf(await Grader.returnForRevision(classId, studentId, assessmentId, request, newKey()));
  noteChoice();
  if (answer['result'] === 'made' || answer['result'] === 'already_open') return '';
  return answer['result'] === 'invalid' ? 'Check What to Fix and the date, then try again.' : FAILED;
}
const FAILED = 'This couldn’t be returned for revision. Try again.';

/** Withdraws the request. Pages already sent stay. '' once it has, or what to say. */
export async function takeBackRevision(cell: Cell): Promise<string> {
  const { classId, studentId, assessmentId } = cell;
  const id = textOf(requestOf(cell)?.['id']);
  if (!id || !may(classId, 'edit')) return '';
  const answer = fieldsOf(await Grader.cancelRevision(classId, studentId, assessmentId, id, newKey()));
  noteChoice();
  return oneOf(answer['result'], ['cancelled', 'not_open']) ? '' : 'This couldn’t be taken back. Try again.';
}
