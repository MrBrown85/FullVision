// A comment typed over, read back into its sentences: the ones left alone stay what they were, one reworded is the
// teacher's in its place, and new ones are the teacher's own.
import { sentencesOf } from '../../../data-api/commentEngine.ts';
import type { Row } from './rows.ts';
import { earlierRow, typedRow } from './rows.ts';

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** Whether half or more of its words are the old sentence's. */
export function isReword(next: string, old: string): boolean {
  const [now, was] = [wordsOf(next), wordsOf(old)];
  const longer = Math.max(now.length, was.length);
  return longer > 0 && now.filter(word => was.includes(word)).length / longer >= 0.5;
}

interface Unit {
  readonly row: Row;
  readonly text: string;
  /** How many sentences it is: a class line can be several. */
  readonly length: number;
}

/** How many rows can stay, from each place in the rows and the sentences on. */
function staysFrom(units: readonly Unit[], count: number, fits: (unit: Unit, at: number) => boolean): number[][] {
  const table = Array.from({ length: units.length + 1 }, () => Array.from({ length: count + 1 }, () => 0));
  const at = (i: number, j: number) => table[i]?.[j] ?? 0;
  for (let i = units.length - 1; i >= 0; i -= 1)
    for (let j = count - 1; j >= 0; j -= 1) {
      const [unit, line] = [units[i], table[i]];
      if (!unit || !line) continue;
      line[j] = Math.max(at(i + 1, j), at(i, j + 1), fits(unit, j) ? 1 + at(i + 1, j + unit.length) : 0);
    }
  return table;
}

/** What stands where some rows were, once some sentences were typed there. */
function replaced(gone: readonly Row[], typed: readonly string[], isEarlier: (text: string) => boolean): Row[] {
  const fresh = (text: string) => (isEarlier(text) ? earlierRow(text) : typedRow(text));
  if (!gone.length) return typed.map(fresh);
  return gone.slice(0, typed.length).flatMap((row, i) => {
    const text = i === gone.length - 1 ? typed.slice(i).join(' ') : (typed[i] ?? '');
    if (isEarlier(text)) return earlierRow(text);
    if (!isReword(text, row.text)) return sentencesOf(text).map(fresh);
    const isEdited = row.drafted === null || text !== row.drafted;
    const theirs = isEdited ? { isEarlier: false, drafted: row.isEarlier ? null : row.drafted } : {};
    return { ...row, text, isEdited, ...theirs };
  });
}

/** A sentence cut and pasted elsewhere is the same one, with its fact. */
function movedBack(rows: readonly Row[], next: readonly Row[]): readonly Row[] {
  const gone = rows.filter(row => row.step && !next.includes(row));
  return next.map(row => {
    const at = row.step || !row.isEdited ? -1 : gone.findIndex(({ text }) => text === row.text);
    return gone.splice(at, at < 0 ? 0 : 1)[0] ?? row;
  });
}

/** `earlier`: sentences Generate took out that were nobody's: one put back is nobody's again. */
export function alignRows(rows: readonly Row[], text: string, earlier: ReadonlySet<string>): readonly Row[] {
  const typed = sentencesOf(text);
  const units = rows.map((row): Unit => {
    const own = sentencesOf(row.text);
    return { row, text: own.join(' '), length: own.length || 1 };
  });
  const fits = (unit: Unit, at: number) => typed.slice(at, at + unit.length).join(' ') === unit.text;
  const stays = staysFrom(units, typed.length, fits);
  const isEarlier = (words: string) => earlier.has(words) || sentencesOf(words).every(each => earlier.has(each));
  const next: Row[] = [];
  let [gone, fresh]: [Row[], string[]] = [[], []];
  const settle = () => {
    next.push(...replaced(gone, fresh, isEarlier));
    [gone, fresh] = [[], []];
  };
  let [i, j] = [0, 0];
  while (i < units.length || j < typed.length) {
    const unit = units[i];
    const best = stays[i]?.[j] ?? 0;
    if (unit && j < typed.length && fits(unit, j) && best === 1 + (stays[i + 1]?.[j + unit.length] ?? 0)) {
      settle();
      next.push(unit.row);
      [i, j] = [i + 1, j + unit.length];
    } else if (unit && (j >= typed.length || (stays[i + 1]?.[j] ?? 0) >= (stays[i]?.[j + 1] ?? 0))) {
      gone.push(unit.row);
      i += 1;
    } else {
      fresh.push(typed[j] ?? '');
      j += 1;
    }
  }
  settle();
  return movedBack(rows, next);
}
