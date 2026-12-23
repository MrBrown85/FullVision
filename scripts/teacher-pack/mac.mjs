// What the Mac and iPad app gives the data layer beside window.mjs and host.mjs: photos waiting to send are kept by the
// app (files.mjs), where the web page keeps them in IndexedDB. It has no grader yet, so no cell says it opens one. And a
// new token can bring a name or email changed elsewhere, which the web looks for only while its Settings page is open.
import { watchAccount } from '../../data-api/accountChanges.ts';
import { leaveOutGrader } from '../../features/gradebook/model/grader.ts';
import { PhotoQueue } from '../../shared/photo-queue.ts';

PhotoQueue.configure({ store: globalThis.FullVisionTeacher.photoStore });
leaveOutGrader();
watchAccount();
