// The stickers students put on a paper's first page, read from a scan on this computer. The codes come with the class.
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { fieldsOf, numberOf, textOf } from '../data-api/check.ts';
import type { WorkPage } from '../data-api/workPages.ts';

export interface StickerCode {
  readonly code: string;
  readonly studentId: StudentId;
  /** Its sheet was replaced. */
  readonly isRetired: boolean;
}

/** A sticker on a page. */
export interface StickerFound {
  readonly code: string;
  readonly isUpsideDown: boolean;
}

/** A page's sticker, null for none, undefined until it is read. */
interface Read<Id> {
  readonly id: Id;
  found: StickerFound | null | undefined;
}

/** Fetched with the first scan of a class that has stickers. */
const reader = async () => {
  // @ts-expect-error -- a worker's script, written with no types; it puts itself where the reader looks for it
  await import('../shared/scan-label-look.js');
  await import('../shared/scan-label-pool.ts');
  return (await import('../shared/scan-label-read.ts')).ScanLabelRead;
};

/** Reads pages, as many at once as this computer has room for, and tells of each in the order given. It ends early when
 * the scan is closed, or when the reader can't be fetched. */
export async function readStickers<Id>(
  pages: readonly { readonly id: Id; readonly page: WorkPage }[],
  signal: AbortSignal,
  tell: (id: Id, found: StickerFound | null) => void,
): Promise<void> {
  const Reader = await reader();
  const reads = pages.map(({ id }): Read<Id> => ({ id, found: undefined }));
  let [next, told] = [0, 0];
  const lane = async (): Promise<void> => {
    for (let at = next++; at < pages.length && !signal.aborted; at = next++) {
      const [given, read] = [pages[at], reads[at]];
      if (!given || !read) return;
      const { blob, width, height } = given.page;
      const seen: unknown = await Reader.read({ blob, width, height }, { signal });
      const got = fieldsOf(seen);
      read.found = got['code'] ? { code: textOf(got['code']), isUpsideDown: numberOf(got['turn']) === 180 } : null;
      for (let first = reads[told]; first?.found !== undefined; first = reads[++told])
        if (!signal.aborted) tell(first.id, first.found);
    }
  };
  const lanes = numberOf(Reader.lanes()) ?? 1;
  await Promise.all(Array.from({ length: lanes }, lane)).catch((failure: unknown) => {
    const why = fieldsOf(failure)['reason'];
    if (why !== 'stopped' && why !== 'no_reader' && !signal.aborted) throw failure;
  });
}

/** The codes of these classes' stickers. */
export const readStickerCodes = (classIds: readonly ClassId[]): Promise<readonly StickerCode[]> =>
  Promise.resolve(
    classIds.flatMap(id =>
      layer()
        .stickers.list(id)
        .flatMap(({ code, student, isRetired }) => (student ? [{ code, studentId: student, isRetired }] : [])),
    ),
  );
