// What the Mac and iPad app gives the data layer beside window.mjs and host.mjs: photos waiting to send are kept by the
// app (files.mjs), and so are the pages of printed reports, where the web page keeps them in IndexedDB. And a new token can bring a name or email changed elsewhere,
// which the web looks for only while its Settings page is open.
import { watchAccount } from '../../data-api/accountChanges.ts';
import { AppLevel, FV_APP_LEVEL } from '../../shared/app-level.ts';
import { tellData } from '../../shared/data-heard.ts';
import { v2Queue } from '../../shared/offline-queue.ts';
import { PhotoQueue } from '../../shared/photo-queue.ts';
import { ReportIssues } from '../../teacher/report-issues.ts';

PhotoQueue.configure({ store: globalThis.FullVisionTeacher.photoStore });
const { copies } = globalThis.FullVisionHost;
ReportIssues.keepIn({
  get: id => JSON.parse(copies.get(id) || 'null'),
  put: record => {
    if (!copies.put(record.id, JSON.stringify(record))) throw new Error('The disk is full.');
  },
  delete: id => copies.drop(id),
});
watchAccount();
// A browser has this. Without it ExcelJS takes the engine's promises for faulty ones and puts its own in their place, which
// wait on queueMicrotask, which waits on them (window.mjs), for ever.
globalThis.PromiseRejectionEvent = class extends Event {};
// A browser has this too. The app hears of a failure nobody waits for as it hears of the data layer's own (Engine+Host.swift).
globalThis.reportError = failure => globalThis.Sentry.captureException(failure);
// The curriculum bank's words for a level are fetched only where there is a page to fetch them into
// (shared/competency-wording.ts, loadBank). They are in this pack, so a head that takes nothing is enough.
globalThis.document.head = { append: noPage, appendChild: noPage };
function noPage() {
  throw new Error('The app has no page to load a script into.');
}
// Where the web's download looks for ExcelJS (data-api/allMyData.ts), which runs only once it is looked for.
Object.defineProperty(globalThis, 'ExcelJS', {
  get: () => import('../../vendor/exceljs.min.js').then(library => library.default),
});

// The server refuses a copy of the app too old to save (shared/app-level.ts, appFetch, hears it on the web). Its saves wait,
// as they do there, but nothing is loaded again: a Mac's newer copy is a new app (data-api/updated.ts, isTooOld).
const client = globalThis._supabase;
const ask = client.rpc;
client.rpc = async (...asks) => {
  const answer = await ask(...asks);
  const needs = answer.error?.hint === 'fv_app_old' ? Number(answer.error.details) : 0;
  if (needs > FV_APP_LEVEL) {
    AppLevel.needs = needs;
    v2Queue.holdForReload();
    tellData('saving');
  }
  return answer;
};
