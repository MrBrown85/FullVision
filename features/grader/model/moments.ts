// The comments at a moment of a recording, and the moments levels were picked as it played.
import type { MomentId, RowId } from '../../../data-api/ids.ts';
import { toMomentId } from '../../../data-api/ids.ts';
import type { Moment, RecordingPart } from '../../../data-api/recordings.ts';

type Moments = readonly Moment[];

const inOrder = (moments: Moments): Moments => [...moments].sort((a, b) => a.at - b.at);

/** One a criterion's level left when it was picked, which has no words. With words it is a comment like any other. */
const markId = (rowId: RowId): MomentId => toMomentId(`mk-${rowId}`);
export const isMark = ({ id, text }: Moment): boolean => id.startsWith('mk-') && !text.trim();

export const momentAdded = (moments: Moments, moment: Moment): Moments =>
  inOrder([...moments, { ...moment, at: Math.max(0, Math.round(moment.at)) }]);

export const momentWritten = (moments: Moments, id: MomentId, text: string): Moments =>
  moments.map(moment => (moment.id === id ? { ...moment, text } : moment));

export const momentGone = (moments: Moments, id: MomentId): Moments => moments.filter(moment => moment.id !== id);

/** A level was picked at this moment. The criterion has one such: an earlier one goes, unless words were typed into it. */
export function levelMarked(moments: Moments, rowId: RowId, at: number, newId: MomentId): Moments {
  const id = markId(rowId);
  const others = moments.flatMap(moment => {
    if (moment.id !== id) return [moment];
    return isMark(moment) ? [] : [{ ...moment, id: newId }];
  });
  return momentAdded(others, { id, at, rowId, text: '' });
}

/** Where a criterion's time plays from: where its level was picked, or else its first comment. */
export function timeFor(moments: Moments, rowId: RowId): number | null {
  const mine = inOrder(moments.filter(moment => moment.rowId === rowId));
  return (mine.find(isMark) ?? mine[0])?.at ?? null;
}

/** The criterion of the last tagged comment in the recording, which the next is most likely on. */
export const lastRow = (moments: Moments): RowId | null => moments.filter(({ rowId }) => rowId).at(-1)?.rowId ?? null;

/** Those worth saving: one on no criterion needs words. */
export const momentsKept = (moments: Moments): Moments =>
  moments.filter(moment => moment.rowId !== null || moment.text.trim() !== '');

/** A time as it is typed: "2:14", "1:02:10", or in seconds. Null for anything else. */
export function timeTyped(typed: string): number | null {
  const text = typed.trim();
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(text)) return null;
  const [first = 0, ...others] = text.split(':').map(Number);
  if (others.some(each => each > 59)) return null;
  return others.reduce((sum, each) => sum * 60 + each, first) * 1000;
}

/* ── Sent again ───────────────────────────────────────────────── */

export type PartStands = 'same' | 'redone' | 'added';
type Parts = readonly RecordingPart[];

/** Each part now against those sent the first time. */
export const standsNow = (first: Parts, now: Parts): readonly PartStands[] =>
  now.map(({ id }, i) => (first.some(part => part.id === id) ? 'same' : i < first.length ? 'redone' : 'added'));

export const lengthOf = (parts: Parts): number => parts.reduce((sum, { length }) => sum + length, 0);
export const startOf = (parts: Parts, place: number): number => lengthOf(parts.slice(0, place));

/** The part playing at a time: the last at its very end. */
export function partAt(parts: Parts, at: number): number {
  const place = parts.findIndex((_part, i) => at < startOf(parts, i + 1));
  return place < 0 ? parts.length - 1 : place;
}

/** Where a comment made on the first sending falls in the new one: at the same place in a part that is the same, or at the
    start of the part done again in its place. */
export function whereNow(at: number, first: Parts, now: Parts): number {
  const place = partAt(first, at);
  const part = first[place];
  const same = now.findIndex(({ id }) => id === part?.id);
  if (part && same >= 0) return startOf(now, same) + Math.min(part.length, at - startOf(first, place));
  return startOf(now, Math.min(place, now.length - 1));
}
