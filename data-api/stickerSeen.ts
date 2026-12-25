// A sticker on a page the Mac app has looked at: it finds the codes itself, and only what is written in them comes here.
import { textOf } from './check.ts';
import './layer.ts';
// Written with no types; it puts itself where the reader looks for it.
import '../shared/scan-label-look.js';
import '../shared/scan-label-pool.ts';
import { ScanLabelRead } from '../shared/scan-label-read.ts';
import type { StickerFound } from './stickers.ts';

/** A code found on a page. */
export interface CodeSeen {
  readonly text: string;
  readonly isUpsideDown: boolean;
}

/** Two students' stickers on one page name nobody, and a handout's own code is passed over. */
export function stickerSeen(seen: readonly CodeSeen[]): StickerFound | null {
  const found = new Map(
    seen.flatMap(({ text, isUpsideDown }) => {
      const code = textOf(ScanLabelRead.stickerCode(text));
      return code ? [[code, isUpsideDown] as const] : [];
    }),
  );
  const [only] = found;
  return only && found.size === 1 ? { code: only[0], isUpsideDown: only[1] } : null;
}
