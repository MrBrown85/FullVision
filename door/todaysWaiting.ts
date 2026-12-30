// What waited on this device when FullVision moved to the new database, photos and files too: today's code sends it, as it
// did, and the copy between the two databases brings it over. This goes when today's database does.
import '../data-api/layer.ts';
import { resumeBulletinUploads } from '../shared/data-bulletins-queue.ts';
import { _scopeLocalDataToTeacher } from '../shared/data-landing.ts';
import { _resumeHandoutUploads } from '../shared/data-resources.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _sendOnlyFor } from '../shared/data-server-calls.ts';
import { _resumeWorkUploads, _wireWorkQueue } from '../shared/data-student-work.ts';
import { savedTeacher } from './session.ts';
import { leftByAnother, putBack, putBy, takeOldNewClass } from './setAside.ts';

let sendsFor: string | null = null;

/** As the page opens, and again once someone has signed in. In Demo Mode nothing of theirs is here, though they may be
    signed in still. */
export function sendTodays(): void {
  if (inDemoMode()) return;
  const teacher = savedTeacher();
  if (!teacher || teacher.id === sendsFor) return;
  sendsFor = teacher.id;
  takeOldNewClass(teacher.id);
  const left = leftByAnother(teacher.id);
  _scopeLocalDataToTeacher(teacher.id); // what another teacher left here is not sent as this one's
  putBy(left);
  putBack(teacher.id);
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
