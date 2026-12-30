// What waited on this device when FullVision moved to the new database, photos and files too: today's code sends it to
// today's tables, as it did. Nothing brings it over from there since Dec 29 2026 (docs/ARCHITECTURE.md, The old tables).
// This goes when today's database does.
import '../data-api/layer.ts';
import { resumeBulletinUploads } from '../shared/data-bulletins-queue.ts';
import { _scopeLocalDataToTeacher } from '../shared/data-landing.ts';
import { _resumeHandoutUploads } from '../shared/data-resources.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _sendOnlyFor } from '../shared/data-server-calls.ts';
import { _resumeWorkUploads, _wireWorkQueue } from '../shared/data-student-work.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { openBefore } from '../layer/before.ts';
import type { Before } from '../layer/before.ts';
import type { TeacherId } from '../layer/ids.ts';
import { savedTeacher } from './session.ts';
import { isHereNow, leftByAnother, putBack, putBy, takeOldNewClass } from './setAside.ts';

let sendsFor: string | null = null;
/** The iPhone app's own copy of it. Null in a browser, whose dot and Sign Out go by today's outbox alone. */
let before: Before | null = null;

/** As the page opens, and again once someone has signed in. In Demo Mode nothing of theirs is here, though they may be
    signed in still. */
export function sendTodays(): void {
  if (inDemoMode()) return;
  const teacher = savedTeacher();
  if (teacher) isHereNow(teacher.id); // at each sign-in, the same teacher's in the same page too
  if (!teacher || teacher.id === sendsFor) return;
  sendsFor = teacher.id;
  takeOldNewClass(teacher.id);
  const left = leftByAnother(teacher.id);
  _scopeLocalDataToTeacher(teacher.id); // what another teacher left here is not sent as this one's
  putBy(left);
  putBack(teacher.id);
  keepBefore(teacher.id);
  _sendOnlyFor(teacher.id);
  _wireWorkQueue(); // so that no other teacher's photo is counted as this one's
  if (document.readyState !== 'complete') {
    window.addEventListener('load', () => resumeBulletinUploads(), { once: true }); // today's code starts the others itself then
    return;
  }
  resumeBulletinUploads();
  _resumeWorkUploads();
  _resumeHandoutUploads();
}

function keepBefore(teacher: TeacherId): void {
  try {
    before = openBefore(teacher);
  } catch (error) {
    reportError(error); // what the phone kept can't be read: today's outbox still has its own, and sends it
  }
  if (!before) return;
  PhotoQueue.configure({ owner: () => sendsFor });
  v2Queue.subscribe((event: unknown) => {
    const { kind, meta } = fieldsOf(event);
    if (kind === 'flush:success') before?.taken(textOf(fieldsOf(meta)['id']));
  });
}

const photosNow = (which: 'queued' | 'failed'): number => numberOf(fieldsOf(PhotoQueue.stats())[which]) ?? 0;

/** Where the iPhone app's old saves are: null once today's tables have them all. */
export function readBefore(): 'on its way' | 'refused' | null {
  if (!before) return null;
  const left = before.left();
  if (photosNow('failed') || left.some(id => !v2Queue.has(id))) return 'refused';
  return left.length || photosNow('queued') ? 'on its way' : null;
}

/** How many of them today's outbox has given up on. It counts the rest itself. */
export function countGivenUp(): number {
  const failed = new Set(listOf(v2Queue.deadLetter()).map(each => textOf(fieldsOf(each)['id'])));
  return before?.left().filter(id => !v2Queue.has(id) && !failed.has(id)).length ?? 0;
}

/** What today's outbox still has goes now, not when its next try is due. One it has given up on is not sent again. */
export function sendBeforeAgain(): void {
  if (before) v2Queue.resume().catch(() => undefined); // the dot says so
}
