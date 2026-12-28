// Whose name is written at the top of a page, from the lines the iPhone read there.
import type { FileMatch } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';

const LABEL = /\bname\b[\s:._-]*(.*)$/i;

/** The line marked Name first, then a line that is one student's name and nothing else. Two students' names are no one's.
 * A space goes on the end, or "J.Smith" would lose its last part as a file's kind. */
export function nameOn(lines: readonly string[], match: (words: string) => FileMatch): StudentId | null {
  const read = lines.map(line => {
    const labelled = LABEL.exec(line)?.[1];
    return { isLabelled: labelled !== undefined, ...match(`${labelled ?? line} `) };
  });
  const sure = read.filter(({ kind }) => kind === 'one');
  const [named = null] = sure.find(({ isLabelled }) => isLabelled)?.studentIds ?? [];
  if (named) return named;
  const all = new Set(sure.flatMap(({ studentIds }) => studentIds));
  if (all.size) return all.size === 1 ? ([...all][0] ?? null) : null;
  const close = read.filter(({ isLabelled, kind }) => isLabelled && kind === 'close');
  return close.at(-1)?.studentIds[0] ?? null;
}
