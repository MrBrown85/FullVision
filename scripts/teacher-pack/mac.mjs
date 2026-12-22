// What the Mac and iPad app gives the data layer beside window.mjs and host.mjs: photos waiting to send are kept by the
// app (files.mjs), where the web page keeps them in IndexedDB.
import { PhotoQueue } from '../../shared/photo-queue.ts';

PhotoQueue.configure({ store: globalThis.FullVisionTeacher.photoStore });
