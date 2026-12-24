// Sticker sheets: what a sticker says, and which sheets print.
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { PAGE_LABELS } from './pageLabels.ts';

/** The Avery 5167 page: 4 across and 20 down. */
export const [ACROSS, DOWN] = [4, 20];

/** What the code in a sticker's QR starts with, so a scan knows it for ours. */
export const STICKER_MARK = 'FVS';

/** "Rowan F." */
export const stickerName = ({ firstName, lastName }: PageStudent): string =>
  firstName === lastName ? firstName : `${firstName} ${lastName.charAt(0).toUpperCase()}${lastName && '.'}`.trim();

const plain = (text: string) =>
  ` ${text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/** "Science 8 · A". A name that already says its block says it once. */
export const stickerClass = (name: string, block: string): string =>
  !block || plain(name).includes(plain(block)) ? name : `${name} · ${block}`;

/** Those who have a code and are picked, in the class list's order. `picked` is null for everyone. */
export const toPrint = (
  students: readonly PageStudent[],
  codes: ReadonlyMap<StudentId, string>,
  picked: readonly StudentId[] | null,
): readonly PageStudent[] => students.filter(({ id }) => codes.has(id) && (!picked || picked.includes(id)));

export const sheetsSaid = (count: number): string => {
  if (!count) return PAGE_LABELS.noneInPile;
  return count === 1 ? '1 sheet · 80 stickers' : `${count} sheets · 80 stickers each`;
};

export const askNewSticker = ({ firstName }: PageStudent) => ({
  title: `New Code for ${firstName}?`,
  message: `${firstName}’s old stickers stop working as soon as the new code is made. A paper with an old sticker on it will need ${firstName}’s name typed when you split the scan. Print the new sheet and hand it out.`,
  yes: PAGE_LABELS.makeNewCode,
  isDanger: true,
});
export const newStickerSaid = ({ firstName }: PageStudent, code: string, refused: string): string =>
  code
    ? `${firstName} has a new code. Their old stickers no longer work.`
    : refused || `Sticker sheets are not available right now. ${firstName}’s code did not change.`;
