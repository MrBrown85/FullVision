// What waited on this device when FullVision moved to the new database, photos and files too: today's code sends it to
// today's tables, as it did. Nothing brings it over from there since Dec 29 2026 (docs/ARCHITECTURE.md, The old tables).
// This goes when today's database does.
import '../data-api/layer.ts';
import { keepRefusedWork } from '../data-api/keptRefused.ts';
import { AppBadgeTeacher } from '../shared/app-badge-teacher.ts';
import { resumeBulletinUploads } from '../shared/data-bulletins-queue.ts';
import { _scopeLocalDataToTeacher } from '../shared/data-landing.ts';
import { _resumeHandoutUploads } from '../shared/data-resources.ts';
import { _sendOnlyFor } from '../shared/data-server-calls.ts';
import { _resumeWorkUploads } from '../shared/data-student-work.ts';
import { QuizPictures } from '../shared/data-quiz-pictures-send.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { openBefore } from '../layer/before.ts';
import type { Before } from '../layer/before.ts';
import type { TeacherId } from '../layer/ids.ts';
import { savedTeacher } from './session.ts';

let sendsFor: string | null = null;
/** The iPhone app's own copy of it. Null in a browser, whose dot and Sign Out go by today's outbox alone. */
let before: Before | null = null;

/** As the page opens, and again once someone has signed in. */
export function sendTodays(): void {
  const teacher = savedTeacher();
  if (!teacher || teacher.id === sendsFor) return;
  sendsFor = teacher.id;
  _scopeLocalDataToTeacher(teacher.id); // what another teacher left here is not sent as this one's
  keepBefore(teacher.id);
  startTodaysParts();
  _sendOnlyFor(teacher.id);
  QuizPictures.resume(); // its own start, as the page loads, can come before this
  if (document.readyState !== 'complete') {
    window.addEventListener('load', () => resumeBulletinUploads(), { once: true }); // today's code starts the others itself then
    return;
  }
  resumeBulletinUploads();
  _resumeWorkUploads();
  _resumeHandoutUploads();
}

/** What today's code does only where it is asked to. */
function startTodaysParts(): void {
  // Pages the server refuses stay on this device. The phone's web page lets them go, as it did: the iPhone app doesn't.
  if (before || !fieldsOf(window)['__MOBILE']) keepRefusedWork();
  // Signing out takes this device off the App Icon Count's push, which was asked for before Dec 29 2026.
  AppBadgeTeacher.soon();
}

function keepBefore(teacher: TeacherId): void {
  try {
    before = openBefore(teacher);
  } catch (error) {
    reportError(error); // what the phone kept can't be read: today's outbox still has its own, and sends it
  }
  if (!before) return;
  // On the phone it counts no other teacher's. In a browser it has to: Sign Out there deletes everyone's.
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
