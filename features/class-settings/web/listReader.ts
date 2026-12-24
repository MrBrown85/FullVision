import type { ClassListCard } from '../model/classList.ts';
import { readClassList } from '../model/classList.ts';

export interface Read {
  readonly fileName: string;
  readonly card: ClassListCard;
}

/** Reads the files a teacher chooses. A file that is slow to open gives null once another is chosen, or Cancel pressed. */
export function listReader() {
  let wanted: File | null = null;
  return {
    async read(file: File): Promise<Read | null> {
      wanted = file;
      const text = await file.text().catch(() => null);
      if (wanted !== file) return null;
      return { fileName: file.name, card: readClassList(file.name, text, null) };
    },
    stop() {
      wanted = null;
    },
  };
}
