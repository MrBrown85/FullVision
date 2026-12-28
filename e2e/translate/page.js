// The new app's own browser tests, unchanged, on the new data layer. They plant a class and look for what was saved in
// localStorage, where today's app keeps Demo Mode. This stands between the two: before a test's own code runs in the page, what
// the new layer holds is written there as today would have kept it; after it, what the test changed is sent to the new layer as
// a visitor's changes are, by the same rules. on.js puts it in for a run with FV_LAYER=new. It goes when no test reads localStorage
// any more.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isAlike } from '../../layer/change.ts';
import { sampleOf, movedTo } from '../../layer/demo/sample.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { copyOf } from '../../layer/view.ts';
import { partKey } from '../../layer/change.ts';
import { changesFrom } from './to-new.js';
import { todayFrom } from './to-today.js';

const OWN = 'demo';
const sample = JSON.parse(readFileSync(resolve('door/sampleClass.json'), 'utf8'));
const TODAYS = /gb-|localStorage/;
/** What the page keeps for itself under these names, in either layer. */
const NOT_A_CLASS = /^gb-(demo|owner|data-wiped|report-zoom|nav|sidebar)/;

let planRestore = null;
/** The backup's reader is a page's script: it looks for a window as it loads. */
export async function reader() {
  if (planRestore) return planRestore;
  const had = Object.getOwnPropertyDescriptor(globalThis, 'window');
  globalThis.window = globalThis;
  planRestore = (await import('../../shared/backup-restore.ts')).FVBackupRestore.planRestore;
  if (had) Object.defineProperty(globalThis, 'window', had);
  else delete globalThis.window;
  return planRestore;
}

let base = null;
/** What today's Demo Mode keeps, taken once a run from today's own build (e2e/translate/take.js). */
function todays() {
  base ??= Object.fromEntries(
    Object.entries(JSON.parse(readFileSync(process.env.FV_TODAYS_DEMO, 'utf8'))).filter(
      ([name]) => name.startsWith('gb-') && !NOT_A_CLASS.test(name),
    ),
  );
  return base;
}

/** In the page: everything the visitor did, once all of it has been taken in. Null outside Demo Mode. */
async function logIn() {
  if (localStorage.getItem('gb-demo-mode') !== '1') return null;
  const names = (await indexedDB.databases()).map(({ name }) => name);
  const done = asked =>
    new Promise(
      (resolve, reject) => (
        (asked.onsuccess = () => resolve(asked.result)),
        (asked.onerror = () => reject(asked.error))
      ),
    );
  if (names.includes('fullvision demo')) {
    const device = await done(indexedDB.open('fullvision demo'));
    const end = Date.now() + 4000;
    while (Date.now() < end && (await done(device.transaction('waiting').objectStore('waiting').count())))
      await new Promise(go => setTimeout(go, 30));
    device.close();
  }
  const asked = indexedDB.open('fullvision demo log', 1);
  asked.onupgradeneeded = () => {
    for (const store of ['about', 'files']) asked.result.createObjectStore(store);
    asked.result.createObjectStore('entries', { autoIncrement: true });
  };
  const log = await done(asked);
  // A page just opened may not have written yet when it was. Whichever is first says so.
  const about = log.transaction('about', 'readwrite').objectStore('about');
  let opened = await done(about.get('opened'));
  if (opened === undefined) await done(about.put((opened = Date.now()), 'opened'));
  const entries = await done(log.transaction('entries').objectStore('entries').getAll());
  log.close();
  return {
    opened,
    entries,
    now: Date.now(),
    kept: Object.fromEntries(Object.entries({ ...localStorage }).filter(([name]) => name.startsWith('gb-'))),
  };
}

function serverOf({ opened, entries }) {
  let moment = opened;
  const file = movedTo(sample, opened);
  const server = demoServer({
    now: () => moment,
    classIds: () => [file.id],
    classOf: id => (id === file.id ? sampleOf(file) : id === OWN ? { things: file.own } : undefined),
    isOwn: id => id === OWN,
  });
  return {
    server,
    async play(entry) {
      moment = Math.max(moment, entry.at);
      if (entry.sent) return server.exchange({ ...structuredClone(entry.sent), classId: entry.classId, since: null });
      if (entry.took) return void server.take(entry.classId, entry.took);
      if (entry.arrived) return server.door.arrived(entry.classId, entry.arrived).catch(() => null);
      return null;
    },
    async all() {
      const ids = [...(await server.classes()).map(({ id }) => id), OWN];
      return Object.fromEntries(
        await Promise.all(
          ids.map(async id => [id, await server.exchange({ device: 'a-test', classId: id, since: null, changes: [] })]),
        ),
      );
    },
    replay: () => entries,
  };
}

const isDraftOf = (whole, { student, work, given }) => {
  const mark = whole.marks.find(each => each.student === student && each.work === work);
  const parts = Object.fromEntries((mark?.parts ?? []).map(held => [partKey(held), held]));
  return !isAlike(given ?? [], copyOf({ parts, returned: {} }));
};

/** What the new layer holds now, in today's words, and the server it is on. */
async function asToday(log) {
  const at = serverOf(log);
  const first = await at.all();
  for (const entry of log.entries) await at.play(entry);
  return { at, kept: todayFrom(todays(), await at.all(), first, isDraftOf) };
}

/** In the page: these names as today would have them, and none that today wouldn't. */
const writeThere = kept => {
  for (const [name, text] of Object.entries(kept)) localStorage.setItem(name, text);
};
const readThere = names =>
  Object.fromEntries(
    Object.entries({ ...localStorage })
      .filter(([name]) => name.startsWith('gb-') && !names.includes(name))
      .concat(names.map(name => [name, localStorage.getItem(name)]))
      .filter(([, text]) => text !== null),
  );

/** The same for a teacher signed in, whose server is in Node. */
async function signedToday(signed) {
  await signed.begun;
  return { at: signed, kept: todayFrom(signed.kept, await signed.all(), signed.first, isDraftOf) };
}

/** Names each change the server turned down. */
export async function refusal(at, classId, edits, why) {
  const bad = [];
  for (const edit of edits) {
    const sent = { device: 'a-look', changes: [{ id: randomUUID(), age: 0, edits: [edit] }] };
    if ((await at.play({ classId, at: Date.now(), sent })).outcomes[0].is !== 'done') bad.push(edit);
  }
  return new Error(
    `translator: planted in ${classId}, refused: ${why}: ${JSON.stringify(bad.slice(0, 4)).slice(0, 600)}`,
  );
}

async function plant(evaluate, at, was, now, moment) {
  for (const { classId, edits, took, returned } of changesFrom(was, now, await reader())) {
    for (const [what, those] of Object.entries({ edits, took, returned })) {
      if (!those.length) continue;
      const about = { classId, at: moment };
      const entry =
        what === 'took'
          ? { ...about, took: those }
          : { ...about, sent: { device: 'a-test', changes: [{ id: randomUUID(), age: 0, edits: those }] } };
      const [{ is, why, passedOver }] = (await at.play(entry))?.outcomes ?? [{ is: 'done' }];
      if (is !== 'done') throw await refusal(at, classId, those, why);
      if (passedOver?.length && process.env.FV_TRANSLATE_LOUD)
        console.log('passed over', JSON.stringify(passedOver).slice(0, 300));
      if (moment === undefined) continue; // signed in: the server has it now
      await evaluate(async entry_ => {
        const done = asked =>
          new Promise(
            (resolve, reject) => (
              (asked.onsuccess = () => resolve(asked.result)),
              (asked.onerror = () => reject(asked.error))
            ),
          );
        const log = await done(indexedDB.open('fullvision demo log'));
        await done(log.transaction('entries', 'readwrite').objectStore('entries').add(entry_));
        log.close();
        // The device's copy goes, so the page opened next has what was planted from the start.
        if (!(await indexedDB.databases()).some(({ name }) => name === 'fullvision demo')) return;
        const device = await done(indexedDB.open('fullvision demo'));
        const copy = device.transaction(['classes', 'marks', 'about'], 'readwrite');
        copy.objectStore('classes').delete(entry_.classId);
        copy.objectStore('marks').delete(IDBKeyRange.bound([entry_.classId], [entry_.classId, []]));
        copy.objectStore('about').delete('class list');
        await new Promise(go => (copy.oncomplete = go));
        device.close();
      }, entry);
    }
  }
}

/** In the page: a test that makes localStorage full makes the device's own copy full as well. */
export const fullToo = () => {
  const native = Storage.prototype.setItem;
  const { add } = IDBObjectStore.prototype;
  const put = IDBObjectStore.prototype.put;
  const orFull = keep =>
    function (...what) {
      if (this.name === 'waiting' && Storage.prototype.setItem !== native)
        for (const name of ['gb-scores-sci8', 'gb-assessments-sci8', 'gb-obs-templates-teacher'])
          Storage.prototype.setItem.call(sessionStorage, name, '');
      return keep.apply(this, what);
    };
  IDBObjectStore.prototype.add = orFull(add);
  IDBObjectStore.prototype.put = orFull(put);
};

const isAbout = (what, arg) =>
  TODAYS.test(String(what)) || (arg !== undefined && /"gb-/.test(JSON.stringify(arg) ?? ''));

export function between(page, signed) {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (what, arg) => {
    if (!isAbout(what, arg)) return evaluate(what, arg);
    const began = Date.now();
    const log = await evaluate(logIn).catch(() => null);
    if (process.env.FV_TRANSLATE_LOUD)
      console.log('read', Date.now() - began, String(what).slice(0, 60).replace(/\s+/g, ' '));
    if (!log && !signed.begun) return evaluate(what, arg);
    const { at, kept } = log ? await asToday(log) : await signedToday(signed);
    await evaluate(writeThere, kept);
    const names = Object.keys(kept);
    const before = await evaluate(readThere, names);
    const said = await evaluate(what, arg);
    const after = await evaluate(readThere, names).catch(() => before);
    const isChanged = [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
      name => before[name] !== after[name] && !NOT_A_CLASS.test(name),
    );
    if (isChanged) await plant(evaluate, at, before, after, log?.now);
    if (process.env.FV_TRANSLATE_LOUD) console.log('whole', Date.now() - began, isChanged);
    return said;
  };
  return page;
}
