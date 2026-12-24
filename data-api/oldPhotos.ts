// The classes whose photos the server will delete soon, because nobody has opened the class for a year. Opening one keeps
// them. The days and the words are shared/photo-expiry.ts's, which today's page and the phone show too.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _callRpcWithAuthGuard } from '../shared/data-server-calls.ts';
import { _useSupabase } from '../shared/data-state.ts';
import { PhotoExpiry } from '../shared/photo-expiry.ts';

export interface OldPhotos {
  readonly classId: ClassId;
  /** "Photos in Science 8 will be deleted on Dec 17 because the class hasn't been opened for a year. Open it to keep them." */
  readonly words: string;
}

/** The soonest first, without the class now open or any opened since. `_open`: the class now open. */
export const readOldPhotos = kept((_open: ClassId): readonly OldPhotos[] =>
  PhotoExpiry.lines().map(({ cid, text }) => ({ classId: toClassId(cid), words: textOf(text) })),
);

let isAsked = false;

/** Asks once. An answer that fails says nothing. */
export async function lookForOldPhotos(): Promise<void> {
  if (isAsked) return;
  isAsked = true;
  if (inDemoMode() || !_useSupabase) return PhotoExpiry.load();
  const { data } = fieldsOf(await _callRpcWithAuthGuard('list_course_photo_expiry', {}).catch(() => null));
  const rows = listOf(data).map(row => {
    const { course_id, last_opened_at, photos } = fieldsOf(row);
    return { course_id: textOf(course_id), last_opened_at: textOf(last_opened_at), photos: numberOf(photos) ?? 0 };
  });
  PhotoExpiry._reset(rows);
  noteChoice();
}
