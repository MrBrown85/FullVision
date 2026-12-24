// The words typed over a printed comment and not saved yet, by class, report and student. They are kept for as long as
// FullVision is open, whatever page or class is on screen, and only a save or Discard takes them away.
import { useSyncExternalStore } from 'react';
import { rowKeyOf } from '../../../data-api/changes.ts';
import { askBeforeClosing } from '../../../data-api/closing.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';

/** `base`: the comment as it was saved when they were typed. */
export interface Draft {
  readonly words: string;
  readonly base: string;
}

const ABOUT = 'report comment';
const listeners = new Set<() => void>();
let drafts: ReadonlyMap<string, Draft> = new Map();

/** The same place still, once the server has named a new class or student. */
export const placeKey = ({ classId, report, studentId }: CommentPlace): string =>
  [rowKeyOf(classId), report, rowKeyOf(studentId)].join('|');

export const draftAt = (place: CommentPlace): Draft | null => drafts.get(placeKey(place)) ?? null;

/** Null takes it away. */
export function keepDraft(place: CommentPlace, draft: Draft | null): void {
  const next = new Map(drafts);
  if (draft) next.set(placeKey(place), draft);
  else next.delete(placeKey(place));
  drafts = next;
  keepUnsaved(ABOUT, drafts.size > 0);
  askBeforeClosing(ABOUT, drafts.size > 0);
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Draws again as they change. */
export const useDrafts = (): void => void useSyncExternalStore(listen, () => drafts);
