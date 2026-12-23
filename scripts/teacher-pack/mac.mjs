// What the Mac and iPad app gives the data layer beside window.mjs and host.mjs: photos waiting to send are kept by the
// app (files.mjs), where the web page keeps them in IndexedDB. And it has no grader yet, so no cell says it opens one.
import { leaveOutGrader } from '../../features/gradebook/model/grader.ts';
import { PhotoQueue } from '../../shared/photo-queue.ts';

PhotoQueue.configure({ store: globalThis.FullVisionTeacher.photoStore });
leaveOutGrader();
