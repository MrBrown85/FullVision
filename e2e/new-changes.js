// What the new web app has changed in a class: what it has sent to the server, and what still waits on the device to be sent.
import { ON_LIVE_LAYER } from './new-app.js';

/** Who is signed in. */
const teacher = page =>
  page.evaluate(() => {
    const session = Object.keys(localStorage).find(key => /^sb-.+-auth-token$/.test(key));
    return JSON.parse(localStorage.getItem(session)).user.id;
  });
/** On the live layer: the changes on this device that no answer has come for, one edit after another (layer/browser-store.ts). */
export const editsWaiting = async page =>
  page.evaluate(
    own =>
      new Promise((resolve, reject) => {
        const asked = indexedDB.open(`fullvision ${own}`);
        asked.onerror = () => reject(asked.error);
        asked.onsuccess = () => {
          const all = asked.result.transaction('waiting').objectStore('waiting').getAll();
          all.onsuccess = () => {
            asked.result.close();
            resolve(all.result.filter(({ classId }) => classId !== own).flatMap(({ edits }) => edits));
          };
        };
      }),
    await teacher(page),
  );

/** Every change a page has made to a class since it was opened, for a test that says none was. On today's layer those are the
    calls of this name. The live layer has one call for them all, a moment later, so what waits is among them. The teacher's own
    place, which keeps the class last open, is no class. */
export async function changesMade(page, call) {
  if (!ON_LIVE_LAYER)
    return page.evaluate(
      wanted => window.__e2eRpcLog.filter(({ name }) => name === wanted).map(({ params }) => params),
      call,
    );
  await page.waitForTimeout(200); // data-api/sending.ts, SOON
  const sent = await page.evaluate(
    own =>
      window.__e2eRpcLog
        .filter(({ name, params }) => name === 'exchange' && params.p_class !== own)
        .flatMap(({ params }) => params.p_changes.flatMap(({ edits }) => edits)),
    await teacher(page),
  );
  return [...sent, ...(await editsWaiting(page))];
}
