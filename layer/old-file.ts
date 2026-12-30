// What a backup the old app made says, and its own reading of one (shared/backup-restore.ts) leaves out. It is put into the
// rows that reading gives, before from-rows.ts makes a class of them.
import type { Row, Rows } from './from-rows.ts';
import { totalLess } from './grades/quiz.ts';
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

export function withLeftOut(file: Row, read: Read): Rows {
  const { rows, ids, newId } = read;
  const names = workNames(savedWork(file), newId);
  const now = new Map([...names].flatMap(([was, name]) => (ids[was] ? [[ids[was], name] as const] : [])));
  const whole = { ...rows, assessments: withTotals(file, read) };
  return withIds(whole, id => now.get(id) ?? id);
}
