// What a backup the old app made says, and its own reading of one (shared/backup-restore.ts) leaves out. It is put into the
// rows that reading gives, before from-rows.ts makes a class of them.
import type { Row, Rows } from './from-rows.ts';
import { totalLess } from './grades/set-up.ts';
import { withIds, workNames } from './new-ids.ts';
import { isFields, number, text, words } from './reads.ts';
import type { Put } from './reads.ts';

interface Read {
  readonly rows: Rows;
  /** The new id of each in the file. */
  readonly ids: Readonly<Record<string, string>>;
  readonly newId: () => string;
}

const rowsIn = (put: Put): readonly Row[] => (Array.isArray(put) ? put.filter(isFields) : []);
const under = (put: Put): readonly (readonly [string, Put])[] => (isFields(put) ? Object.entries(put) : []);

/** A quiz's total goes without its questions dropped for everyone, as the questions stay behind. */
function withTotals(file: Row, { rows, ids }: Read): readonly Row[] {
  const dropped = new Map(
    rowsIn(file['assessments']).map(({ id, quizDroppedPoints: off }) => [ids[text(id)], number(off)]),
  );
  return (rows['assessments'] ?? []).map(row => {
    const total = row['max_points'];
    return typeof total === 'number'
      ? { ...row, max_points: totalLess(total, dropped.get(text(row['id'])) ?? 0) }
      : row;
  });
}

/** `created`: made on that device and not loaded since. Work copied there has the first one's `created_at` too. */
const savedWork = (file: Row) =>
  rowsIn(file['assessments']).map(({ id, created, created_at: made, display_order: position }, at) => ({
    id: text(id),
    madeAt: words(created) ?? words(made) ?? undefined,
    position: typeof position === 'number' ? position : at,
  }));

/** 0 to 200, as the old app kept them. */
const count = (put: Put): number | null =>
  typeof put === 'number' && Number.isInteger(put) && put >= 0 && put <= 200 ? put : null;

/** Days Absent and Times Late, also where a report has nothing else, and an IE that has no date yet (Colin, December 15 2026:
    it is saved without one). */
function withReports(file: Row, { rows, ids }: Read): readonly Row[] {
  const students = new Set((rows['enrollments'] ?? []).map(({ id }) => id));
  const read = rows['term_ratings'] ?? [];
  const said = under(file['termRatings']).flatMap(([was, reports]) =>
    under(reports).flatMap(([name, report]) => {
      const [, term] = /^term-([1-6])$/.exec(name) ?? [];
      const student = ids[was];
      if (!term || !student || !students.has(student) || !isFields(report)) return [];
      const [absences, lates] = [count(report['absences']), count(report['lates'])];
      const isUndatedIE = report['reportingBasis'] === 'ie' && !text(report['ieDeadline']);
      const place = { enrollment_id: student, term: Number(term) };
      return [{ ...place, absences, lates, ...(isUndatedIE && { reporting_basis: 'ie' }) }];
    }),
  );
  const isOf = (one: Row) => (other: Row) =>
    one['enrollment_id'] === other['enrollment_id'] && one['term'] === other['term'];
  const hasMore = ({ absences, lates, reporting_basis: basis }: Row): boolean =>
    absences !== null || lates !== null || basis !== undefined;
  return [
    ...read.map(row => ({ ...row, ...said.find(isOf(row)) })),
    ...said.filter(row => hasMore(row) && !read.some(isOf(row))),
  ];
}

export function withLeftOut(file: Row, read: Read): Rows {
  const { rows, ids, newId } = read;
  const names = workNames(savedWork(file), newId);
  const now = new Map([...names].flatMap(([was, name]) => (ids[was] ? [[ids[was], name] as const] : [])));
  const whole = { ...rows, assessments: withTotals(file, read), term_ratings: withReports(file, read) };
  return withIds(whole, id => now.get(id) ?? id);
}
