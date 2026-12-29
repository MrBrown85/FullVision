// A teacher's marks on one page, one writing or one recording, as each of the files that draw them reads and saves them.
import type { MarkupId } from '../layer/ids.ts';
import type { Json } from '../layer/change.ts';
import type { ClassId, PageId } from './ids.ts';
import { toPageId } from './ids.ts';
import { layer } from './parts.ts';

type Markups = ReturnType<typeof layer>['markups'];
export type Spot = Parameters<Markups['read']>[1];

/** One, with what it draws and nothing else beside its id. */
export interface Put {
  readonly id: string;
  readonly [field: string]: Json;
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a mark goes by one id, whatever it is drawn on
const asMarkup = (id: string): MarkupId => id as MarkupId;

export const putsAt = (classId: ClassId, spot: Spot): readonly Put[] =>
  layer()
    .markups.read(classId, spot)
    .map(({ id, put }) => ({ ...put, id }));

/** Leaves the spot with these. `had`: those the screen had, so any made on another device since stays. */
export function keepAt(classId: ClassId, spot: Spot, puts: readonly Put[], had: readonly string[]): void {
  layer().markups.save(
    classId,
    spot,
    puts.map(({ id, ...put }) => ({ id: asMarkup(id), put })),
    had.map(asMarkup),
  );
}

/** Where a page is, while the work it is in is in. */
export function spotOf(classId: ClassId, pageId: PageId): Spot | null {
  const { things } = layer();
  const file = things.list(classId, 'file').find(({ id }) => toPageId(id) === pageId);
  const handin = file?.handin && things.read(classId, 'handin', file.handin);
  return file && handin ? { handin: handin.id, file: file.id } : null;
}
