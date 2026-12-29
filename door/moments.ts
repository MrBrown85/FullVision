// The teacher's comments at moments of one sending of a recording, and where each criterion's level was picked as it played.
// A mark of that kind goes by its criterion (`mk-…`), as the page names it. When the recording is sent again the page puts
// the first sending's comments on the new one too: there each has an id of its own, and the page still knows it by the first.
import type { Moment } from '../data-api/soundParts.ts';
import type { HandinId } from '../layer/ids.ts';
import { isOn, number, text } from '../layer/reads.ts';
import { slotId } from '../layer/slot.ts';
import { keyOf, WHOLE } from './classGrades.ts';
import type { ClassId } from './ids.ts';
import { toMomentId, toRowId } from './ids.ts';
import { layer } from './parts.ts';
import type { Put } from './pinned.ts';
import { keepAt, putsAt } from './pinned.ts';

interface Sent {
  readonly id: HandinId;
}
const MARK = 'mk-';

/** What the page has read or saved of each sending, by the ids they are kept under. */
const shown = new Map<HandinId, Set<string>>();
function show(sent: Sent, ids: readonly string[]): void {
  shown.set(sent.id, new Set([...(shown.get(sent.id) ?? []), ...ids]));
}

const ownId = (sent: Sent, id: string): string => slotId('markup', sent.id, id);
const idsOn = (classId: ClassId, sent: Sent | null): readonly string[] =>
  sent ? putsAt(classId, { handin: sent.id }).map(({ id }) => id) : [];

const momentOf = (put: Put, id: string): Moment => {
  const row = text(put['criterion']);
  const isMark = isOn(put['isMark']);
  const rowId = row ? toRowId(row) : isMark ? WHOLE : null;
  return { id: toMomentId(isMark ? `${MARK}${rowId}` : id), at: number(put['at']), rowId, text: text(put['text']) };
};

/** `first`: the sending before it, whose comments may have been put on this one. */
export function momentsOn(classId: ClassId, sent: Sent, first: Sent | null): readonly Moment[] {
  const puts = putsAt(classId, { handin: sent.id }).filter(put => 'at' in put);
  const names = new Map(idsOn(classId, first).map(id => [ownId(sent, id), id]));
  show(
    sent,
    puts.map(({ id }) => id),
  );
  return puts.map(put => momentOf(put, names.get(put.id) ?? put.id)).sort((one, other) => one.at - other.at);
}

/** Leaves the sending with these, and with any added on another device since they were read. One with no words is kept
    only where a level was picked. */
export function keepMoments(classId: ClassId, sent: Sent, first: Sent | null, moments: readonly Moment[]): void {
  const before = idsOn(classId, first);
  const puts = moments.flatMap(({ id, at, rowId, text: words }): readonly Put[] => {
    const isMark = id.startsWith(MARK);
    if (!isMark && !words.trim()) return [];
    const row = rowId ? keyOf(rowId) : '';
    const own = isMark || before.includes(id) ? ownId(sent, id) : id;
    return [
      {
        id: own,
        at: Math.max(0, Math.round(at)),
        text: words,
        ...(row && { criterion: row }),
        ...(isMark && { isMark }),
      },
    ];
  });
  const had = [...(shown.get(sent.id) ?? [])];
  show(
    sent,
    puts.map(({ id }) => id),
  );
  keepAt(classId, { handin: sent.id }, puts, had);
}

/** Whether a comment was ever made at a moment of it. */
export const isBegunOn = (classId: ClassId, sent: Sent): boolean =>
  layer().markups.isBegun(classId, { handin: sent.id }, 'at');
