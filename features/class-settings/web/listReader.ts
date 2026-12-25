import type { ClassListCard } from '../model/classList.ts';
import { readClassList } from '../model/classList.ts';
import { rowsIn } from '../model/listCells.ts';
import type { ReadList } from '../model/listColumns.ts';
import { readColumns } from '../model/listColumns.ts';

export interface Read {
  readonly fileName: string;
  /** Each file read has its own: the same one chosen again is checked afresh. */
  readonly turn: number;
  readonly card: ClassListCard;
  /** What is in it, when it has rows. */
  readonly list: ReadList | null;
}

/** Reads the files a teacher chooses. A file that is slow to open gives null once another is chosen, or Cancel pressed. */
export function listReader() {
  let wanted: File | null = null;
  let turn = 0;
  return {
    async read(file: File): Promise<Read | null> {
      wanted = file;
      const text = await file.text().catch(() => null);
      if (wanted !== file) return null;
      const card = readClassList(file.name, text, null);
      const hasRows = card.kind === 'read' || card.kind === 'no names';
      turn += 1;
      return { fileName: file.name, turn, card, list: hasRows ? readColumns(rowsIn(text ?? '')) : null };
    },
    stop() {
      wanted = null;
    },
  };
}
