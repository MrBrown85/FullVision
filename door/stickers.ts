// The stickers students put on a paper's first page, read from a scan on this computer. The codes come with the class.
import type { StickerCode } from '../data-api/stickers.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export { readStickers } from '../data-api/stickers.ts';
export type { StickerCode, StickerFound } from '../data-api/stickers.ts';

/** The codes of these classes' stickers. */
export const readStickerCodes = (classIds: readonly ClassId[]): Promise<readonly StickerCode[]> =>
  Promise.resolve(
    classIds.flatMap(id =>
      layer()
        .stickers.list(id)
        .flatMap(({ code, student, isRetired }) => (student ? [{ code, studentId: student, isRetired }] : [])),
    ),
  );
