// What waited on this device when FullVision moved to the new database, photos and files too: today's code sends it, as it
// did, and the copy between the two databases brings it over. This goes when today's database does.
import '../data-api/layer.ts';
import { resumeBulletinUploads } from '../shared/data-bulletins-queue.ts';
import { _scopeLocalDataToTeacher } from '../shared/data-landing.ts';
import { _resumeHandoutUploads } from '../shared/data-resources.ts';
import { _sendOnlyFor } from '../shared/data-server-calls.ts';
import { _resumeWorkUploads } from '../shared/data-student-work.ts';
import { savedTeacher } from './session.ts';

let sendsFor: string | null = null;

/** As the page opens, and again once someone has signed in. */
export function sendTodays(): void {
  const teacher = savedTeacher();
  if (!teacher || teacher.id === sendsFor) return;
  sendsFor = teacher.id;
  _scopeLocalDataToTeacher(teacher.id); // what another teacher left here is not sent as this one's
  _sendOnlyFor(teacher.id);
  if (document.readyState !== 'complete') {
    window.addEventListener('load', () => resumeBulletinUploads(), { once: true }); // today's code starts the others itself then
    return;
  }
  resumeBulletinUploads();
  _resumeWorkUploads();
  _resumeHandoutUploads();
}
