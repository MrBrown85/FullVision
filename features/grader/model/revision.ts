// Another try, in the Grader: what was asked and what came back, over the cards; what each criterion was the first time; and
// asking for one.
import type { RowId } from '../../../data-api/ids.ts';
import type { Marking } from '../../../data-api/marking.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Revision, RevisionResult } from '../../../data-api/revisions.ts';
import { LABELS } from './labels.ts';

/** Before and After, for one criterion. */
interface ComparedRow {
  readonly name: string;
  /** "No change" where it stayed, and — for none. */
  readonly before: string;
  readonly after: string;
}

export interface GraderRevision {
  /** "Revision, Sent Nov 9 (a day early)". */
  readonly title: string;
  readonly asked: string;
  /** "Leo’s note:", with the note. '' for none. */
  readonly noteBy: string;
  readonly note: string;
  readonly rows: readonly ComparedRow[];
  /** Null until the new one is graded. */
  readonly result: RevisionResult | null;
}

function early(days: number): string {
  if (days === 0) return 'on the day';
  const late = days < 0;
  const many = Math.abs(days);
  return `${many === 1 ? 'a day' : `${many} days`} ${late ? 'late' : 'early'}`;
}

/** Null until it is in. */
export function revisionOf(revision: Revision | null, name: string): GraderRevision | null {
  if (!revision || revision.stands === 'open') return null;
  const { day, daysEarly, asked, note, rows, result } = revision;
  const compared = rows.filter(({ before, after }) => before || after);
  return {
    title: `Revision, Sent${day && ` ${day}`}${daysEarly === null ? '' : ` (${early(daysEarly)})`}`,
    asked,
    noteBy: note && `${name}’s note:`,
    note,
    rows: result
      ? compared.map(row => ({
          name: row.name,
          before: row.before === row.after ? LABELS.noChange : row.before || '—',
          after: row.after || '—',
        }))
      : [],
    result: result && { ...result, after: result.after || '—' },
  };
}

/** On a card, under its levels. */
export interface CardWas {
  /** "Was Developing + on the Oct 30 version". */
  readonly words: string;
  /** It is still to be graded again. */
  readonly isToPick: boolean;
  /** The level it was, to outline while a recording sent again is open. Null for none. */
  readonly outlined: number | null;
}

export function wasOn(revision: Revision | null, rowId: RowId, isOutlined = false): CardWas | null {
  const row = revision?.rows.find(each => each.rowId === rowId);
  if (!revision || !row?.before) return null;
  const which = revision.firstDay ? `${revision.firstDay} version` : 'first version';
  const outlined = isOutlined ? row.beforeKey : null;
  return { words: `Was ${row.before} on the ${which}`, isToPick: row.isToPick, outlined };
}

/** The foot's words while nothing is in: "Returned for Revision · Revise by Tue, Nov 10". */
export const revisingWords = (revision: Revision | null): string =>
  [LABELS.returnedForRevision, revision?.reviseBy && `Revise by ${revision.reviseBy}`].filter(Boolean).join(' · ');

interface ReviseChoice {
  readonly rowId: RowId | null;
  readonly name: string;
}

/** What can be asked for again: the whole of it, or one criterion of a rubric with two or more. Empty for no choice. */
export function reviseChoices(
  { classId, assessmentId }: Cell,
  read: (...ids: Parameters<typeof readMarking>) => Marking | null = readMarking,
): readonly ReviseChoice[] {
  const marking = read(classId, assessmentId);
  if (!marking || marking.kind === 'competencies' || marking.rows.length < 2) return [];
  const rows = marking.rows.map(({ id, name }) => ({ rowId: id, name: `${name} only` }));
  return [{ rowId: null, name: LABELS.wholeAssignment }, ...rows];
}
