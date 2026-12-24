// The stickers students put on a paper's first page, read from a scan on this computer. Only the class's own list of codes
// is asked of the server.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { listScanLabels } from '../shared/data-scan-labels.ts';
import type { WorkPage } from './workPages.ts';

export interface StickerCode {
  readonly code: string;
  readonly studentId: StudentId;
  /** Its sheet was replaced. */
  readonly isRetired: boolean;
}

/** The codes of these classes' stickers. None when there are none, or when either class's couldn't be read. */
export async function readStickerCodes(classIds: readonly ClassId[]): Promise<readonly StickerCode[]> {
  const answers = await Promise.all(classIds.map(async (id): Promise<unknown> => listScanLabels(id)));
  const lists = answers.map(answer => {
    const { data, error, refused } = fieldsOf(answer);
    return error || refused ? null : listOf(fieldsOf(data)['labels']).map(fieldsOf);
  });
  if (lists.includes(null)) return [];
  return lists
    .flatMap(list => list ?? [])
    .map(label => ({
      code: textOf(label['code']),
      studentId: toStudentId(label['enrollment_id']),
      isRetired: label['retired'] === true,
    }));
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
  const lanes = numberOf(Reader.lanes() as unknown) ?? 1;
  await Promise.all(Array.from({ length: lanes }, lane)).catch((failure: unknown) => {
    const why = fieldsOf(failure)['reason'];
    if (why !== 'stopped' && why !== 'no_reader' && !signal.aborted) throw failure;
  });
}
