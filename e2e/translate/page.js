// The new app's browser tests plant a class and look for what was saved in localStorage, where the old app kept Demo Mode. The
// app is on the new data layer. This stands between the two: before a test's own code runs in the page, what the new layer
// holds is written there as the old app would have kept it; after it, what the test changed is sent to the new layer as a
// visitor's changes are, by the same rules. What it can't carry over fails the test: a class with less in it than the test
// put there would prove nothing. It goes when no test reads localStorage any more.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isAlike } from '../../layer/change.ts';
import { sampleOf, movedTo } from '../../layer/demo/sample.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { copyOf } from '../../layer/view.ts';
import { partKey } from '../../layer/change.ts';
import { changesFrom } from './to-new.js';
import { fieldsIn } from './small.js';
import { todayFrom } from './to-today.js';

const OWN = 'demo';
const sample = JSON.parse(readFileSync(resolve('door/sampleClass.json'), 'utf8'));
const TODAYS = /gb-|localStorage|window\s*\.(?:get[A-Z]|save[A-Z]|COURSES)/;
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

const DAY = 24 * 3_600_000;
let old = null;
const bases = new Map();
/** What the old Demo Mode kept, its days moved to when this one was opened, as layer/demo/sample.ts moves the class's. */
function todays(opened) {
  old ??= JSON.parse(gunzipSync(readFileSync(resolve('e2e/translate/old-demo.json.gz'))));
  const dayAt = moment => new Intl.DateTimeFormat('sv-SE').format(moment);
  const days = Math.round((Date.parse(dayAt(opened)) - Date.parse(dayAt(Date.parse(old.made)))) / DAY);
  if (!bases.has(days)) {
    const later = day => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
    const moved = text => text.replace(/(?<![\w-])\d{4}-\d\d-\d\d(?![\d-])/g, later);
    const kept = Object.fromEntries(Object.entries(old.kept).map(([name, text]) => [name, moved(text)]));
    const today = dayAt(opened);
    const config = JSON.parse(kept['gb-courseconfig-sci8']);
    // The last term ends with the school year, whatever day it is.
    config.reportingTerms.at(-1).ends_on =
      `${today.slice(5) > '06-30' ? Number(today.slice(0, 4)) + 1 : today.slice(0, 4)}-06-30`;
    bases.set(days, { ...kept, 'gb-courseconfig-sci8': JSON.stringify(config) });
  }
  return bases.get(days);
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
async function asToday(log, since) {
  const at = serverOf(log);
  const first = await at.all();
  for (const entry of log.entries) await at.play(entry);
  const now = await at.all();
  const [base, was] = since ? [since.kept, since.now] : [todays(log.opened), first];
  return { at, now, kept: todayFrom(base, now, was, isDraftOf) };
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
async function signedToday(signed, since) {
  await signed.begun;
  const now = await signed.all();
  const [base, was] = since ? [since.kept, since.now] : [signed.kept, signed.first];
  return { at: signed, now, kept: todayFrom(base, now, was, isDraftOf) };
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
  for (const { classId, edits, took, returned } of changesFrom(was, now, await reader(), moment !== undefined)) {
    for (const [what, those] of Object.entries({ edits, took, returned })) {
      if (!those.length) continue;
      const about = { classId, at: moment };
      const entry =
        what === 'took'
          ? { ...about, took: those }
          : { ...about, sent: { device: 'a-test', changes: [{ id: randomUUID(), age: 0, edits: those }] } };
      const [{ is, why, passedOver }] = (await at.play(entry))?.outcomes ?? [{ is: 'done' }];
      if (is !== 'done') throw await refusal(at, classId, those, why);
      if (passedOver?.length && what === 'edits')
        throw new Error(`translator: passed over in ${classId}: ${JSON.stringify(passedOver).slice(0, 600)}`);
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

/** What a test wrote that isn't there once it was planted: this can't carry it, so the test would run on less than it asked
    for. Moments and what the old app worked out for itself are passed over. */
const ITS_OWN = /^(created|modified|updated_at|rev|given_rev|sortName|created_at|uses|id|shortName|_\w+)$/;
const isNone = put =>
  put === undefined ||
  put === null ||
  put === '' ||
  put === false ||
  (typeof put === 'object' && !Object.keys(put).length);
function lost(before, wanted, got, path = []) {
  if (JSON.stringify(before) === JSON.stringify(wanted) || ITS_OWN.test(path.at(-1))) return [];
  if (typeof wanted === 'object' && wanted !== null && typeof got === 'object' && got !== null) {
    // A score goes by what it is on: its id is the old app's own.
    const nameOf = each =>
      each?.assessmentId && each.tagId !== undefined ? `${each.assessmentId}/${each.tagId}` : each?.id;
    const byId = list =>
      Array.isArray(list) && list.every(nameOf) ? Object.fromEntries(list.map(each => [nameOf(each), each])) : list;
    const [had, put, is] = [before, wanted, got].map(byId);
    return Object.keys(put).flatMap(key => lost(had?.[key], put[key], is[key], [...path, key]));
  }
  return (isNone(wanted) && isNone(got)) || String(wanted) === String(got)
    ? []
    : [`${path.join('.')}: ${JSON.stringify(wanted)?.slice(0, 80)} is ${JSON.stringify(got)?.slice(0, 80)}`];
}
/** The names whose every field is carried. Of the rest, only a change to one is said. */
const notCarried = (before, after, kept) =>
  Object.keys(after)
    .filter(name => before[name] !== after[name] && !NOT_A_CLASS.test(name) && name !== 'gb-config')
    .flatMap(name => lost(...[before, after, kept].map(all => fieldsIn(all[name], null)), [name]));

/** In the page: the old app's functions that tests call, on what is written there. They stand in its place only while the test's
    code runs, as the app's own are the new layer's. */
const withOldNames = (run, science) => {
  const read = (name, none) => JSON.parse(localStorage.getItem(`gb-${name}`) ?? 'null') ?? none;
  const write = (name, put) => localStorage.setItem(`gb-${name}`, JSON.stringify(put));
  const courses = () => {
    const all = read('courses', {});
    return Object.keys(all).length ? all : { sci8: science };
  };
  const kinds = {
    Students: ['students', []],
    Assessments: ['assessments', []],
    Rubrics: ['rubrics', []],
    Modules: ['modules', []],
    Categories: ['categories', []],
    LearningMap: ['learningmap', {}],
    CourseConfig: ['courseconfig', {}],
    Scores: ['scores', {}],
    QuickObs: ['quick-obs', {}],
  };
  const names = Object.fromEntries(
    Object.entries(kinds).flatMap(([kind, [name, none]]) => [
      [`get${kind}`, cid => read(`${name}-${cid}`, none)],
      [`save${kind}`, (cid, put) => write(`${name}-${cid}`, put)],
    ]),
  );
  Object.assign(names, {
    COURSES: courses(),
    saveCourses: put => write('courses', put),
    getSections: cid => read(`learningmap-${cid}`, {}).sections ?? [],
    getRubricById: (cid, id) => read(`rubrics-${cid}`, []).find(each => each.id === id),
    getStudentSubmission: (cid, student, work) =>
      read(`student-work-${cid}`, {}).submissions?.findLast(
        each => each.enrollment_id === student && each.assessment_id === work && each.state === 'sent',
      ) ?? null,
  });
  const had = Object.fromEntries(Object.keys(names).map(name => [name, Object.getOwnPropertyDescriptor(window, name)]));
  for (const [name, value] of Object.entries(names))
    Object.defineProperty(window, name, { value, configurable: true, writable: true });
  try {
    return run();
  } finally {
    for (const [name, was] of Object.entries(had))
      if (was) Object.defineProperty(window, name, was);
      else delete window[name];
  }
};
const USES_OLD_NAMES = /window\s*\.(?:get[A-Z]|save[A-Z]|COURSES)/;
const SCIENCE = {
  id: 'sci8',
  name: 'Science 8',
  block: 'A',
  gradingSystem: 'proficiency',
  calcMethod: 'average',
  decayWeight: 0.65,
  curriculumTags: ['SCI8'],
};
const wrapped = what =>
  typeof what === 'function' && USES_OLD_NAMES.test(String(what))
    ? // Playwright sends a function as its text, so one is made of the two.
      new Function('asked', `return (${withOldNames})(() => (${what})(asked), ${JSON.stringify(SCIENCE)})`)
    : what;

/** In the page: it is told as if another tab had changed it. */
const tellPage = () => document.dispatchEvent(new Event('visibilitychange'));

/** @param {(page: import('@playwright/test').Page) => boolean} isOurs whether this is a page of the new app */
export function between(page, signed, isOurs) {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (what, arg) => {
    if (!isOurs(page) || !isAbout(what, arg)) return evaluate(what, arg);
    const log = await evaluate(logIn).catch(() => null);
    if (!log && !signed.begun) return evaluate(what, arg);
    // Once a test has put its own there, what the app does is laid over that: `signed` is one for every page of a test.
    if (signed.planted && signed.planted.opened !== log?.opened) signed.planted = null;
    const { at, kept } = log ? await asToday(log, signed.planted) : await signedToday(signed, signed.planted);
    await evaluate(writeThere, kept);
    const names = Object.keys(kept);
    const before = await evaluate(readThere, names);
    const said = await evaluate(wrapped(what), arg);
    const after = await evaluate(readThere, names).catch(() => before);
    const isChanged = [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
      name => before[name] !== after[name] && !NOT_A_CLASS.test(name),
    );
    if (!isChanged) return said;
    await plant(evaluate, at, before, after, log?.now);
    const then = log ? await asToday(await evaluate(logIn), signed.planted) : await signedToday(signed, signed.planted);
    const missing = notCarried(before, after, then.kept);
    if (missing.length)
      throw new Error(
        `translator: can’t carry ${missing.length} of what the test put there: ${missing.slice(0, 6).join(' | ')}`,
      );
    signed.planted = {
      opened: log?.opened,
      now: then.now,
      kept: Object.fromEntries(Object.entries(after).filter(([name]) => !NOT_A_CLASS.test(name))),
    };
    await evaluate(tellPage).catch(() => undefined);
    return said;
  };
  return page;
}
