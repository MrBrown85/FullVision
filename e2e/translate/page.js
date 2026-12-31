// The new app's browser tests plant a class and look for what was saved in localStorage, where the old app kept Demo Mode. The
// app is on the new data layer. This stands between the two: before a test's own code runs in the page, what the new layer
// holds is written there as the old app would have kept it; after it, what the test changed is sent to the new layer as a
// visitor's changes are, by the same rules. What it can't carry over fails the test: a class with less in it than the test
// put there would prove nothing. It goes when no test reads localStorage any more.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { sampleOf, movedTo } from '../../layer/demo/sample.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { changesFrom } from './to-new.js';
import { NOT_A_CLASS, notCarried } from './lost.js';
import { isDraftOf, sentAs } from './small.js';
import { todayFrom } from './to-today.js';

const OWN = 'demo';
const sample = JSON.parse(readFileSync(resolve('data-api/sampleClass.json'), 'utf8'));
const OLD_NAMES =
  /window\s*\.(?:get[A-Z]|save[A-Z]|COURSES|_classReflections|_studentFeedbackDraft|sendStudentRevision|setAssignmentStatus|setStudentPageSwitch|updateCourse|Grader)|\bsaveQuickObs\(/;
const TODAYS = new RegExp(`gb-|localStorage|${OLD_NAMES.source}`);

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

/** In the page: everything the visitor did, and what is still on its way. Null outside Demo Mode. */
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
  let waiting = [];
  if (names.includes('fullvision demo')) {
    const device = await done(indexedDB.open('fullvision demo'));
    waiting = await done(device.transaction('waiting').objectStore('waiting').getAll());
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
    waiting,
    now: Date.now(),
    kept: Object.fromEntries(Object.entries({ ...localStorage }).filter(([name]) => name.startsWith('gb-'))),
  };
}

const pause = ms => new Promise(go => setTimeout(go, ms));
/** The same, once all of it has been taken in. The wait is here, as a test may have stopped the page's clock: there nothing more
    is taken in, and what was on its way is played after the rest. */
async function lookIn(evaluate, room) {
  for (let tries = room.isStopped ? 1 : 100; ; tries -= 1) {
    const log = await evaluate(logIn);
    if (!log?.waiting.length) return log;
    if (tries <= 1) {
      room.isStopped = true;
      return log;
    }
    await pause(30);
  }
}

function serverOf({ opened }) {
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
  };
}

/** What the new layer holds now, in today's words, and the server it is on. */
async function asToday(log, since, room) {
  // The log only grows: what was played into this test's server stays there, and the rest is played after it.
  // What was planted is in it already, unless the page did something at the same moment.
  if (room.planted && log.entries.length === room.played + room.planted) room.played = log.entries.length;
  else if (room.planted) room.at = null;
  room.planted = 0;
  const isKnown = room.at && room.opened === log.opened && room.played <= log.entries.length;
  if (!isKnown) {
    const at = serverOf(log);
    Object.assign(room, { at, opened: log.opened, played: 0, first: await at.all() });
  }
  const { at, first } = room;
  for (; room.played < log.entries.length; room.played += 1) await at.play(log.entries[room.played]);
  // One that lands later has the same id, and is known by it.
  for (const { id, classId, madeAt, undoes, edits } of log.waiting) {
    const change = { id, age: 0, edits, ...(undoes && { undoes }) };
    await at.play({ classId, at: madeAt, sent: { device: 'a-test', changes: [change] } });
  }
  const now = await at.all();
  const [base, was] = since ? [since.kept, since.now] : [todays(log.opened), first];
  return { at, now, kept: todayFrom(base, now, was, isDraftOf) };
}

/** A class is a million letters, and a look changes few of them: only what isn't there yet is sent. */
const sumOf = text => {
  let sum = 5381;
  for (let at = 0; at < text.length; at += 1) sum = (Math.imul(sum, 33) ^ text.charCodeAt(at)) | 0;
  return `${text.length} ${sum}`;
};
/** In the page: which of these names don't have the words with this sum. Playwright sends its text, so `sumOf` goes in it. */
const notThere = new Function(
  'sums',
  `const sumOf = ${sumOf};
  return Object.keys(sums).filter(name => !(name in localStorage) || sumOf(localStorage.getItem(name)) !== sums[name]);`,
);
/** In the page: these names as today would have them, and none that today wouldn't. Answers with the test's own. */
const writeThere = ({ names, put }) => {
  // What was here from this and isn't there now goes. The rest is the test's own.
  const mine = JSON.parse(sessionStorage.getItem('a test wrote') ?? '[]');
  for (const name of mine) if (!names.includes(name)) localStorage.removeItem(name);
  sessionStorage.setItem('a test wrote', JSON.stringify(names));
  for (const [name, text] of Object.entries(put)) localStorage.setItem(name, text);
  const all = Object.entries({ ...localStorage }).filter(([name]) => name.startsWith('gb-'));
  window.__beforeTheTest = Object.fromEntries(all);
  return Object.fromEntries(all.filter(([name]) => !names.includes(name)));
};
/** In the page: what the test changed, null for what it took away. Null when another page has come since. */
const changedThere = () => {
  const was = window.__beforeTheTest;
  if (!was) return null;
  const now = Object.fromEntries(Object.entries({ ...localStorage }).filter(([name]) => name.startsWith('gb-')));
  return Object.fromEntries(
    [...new Set([...Object.keys(was), ...Object.keys(now)])]
      .filter(name => was[name] !== now[name])
      .map(name => [name, now[name] ?? null]),
  );
};
const allThere = () =>
  Object.fromEntries(Object.entries({ ...localStorage }).filter(([name]) => name.startsWith('gb-')));

async function layDown(evaluate, kept) {
  const sums = Object.fromEntries(Object.entries(kept).map(([name, text]) => [name, sumOf(text)]));
  const missing = await evaluate(notThere, sums);
  const put = Object.fromEntries(missing.map(name => [name, kept[name]]));
  return { ...kept, ...(await evaluate(writeThere, { names: Object.keys(kept), put })) };
}
async function takeUp(evaluate, before) {
  const changed = await evaluate(changedThere);
  if (!changed) return evaluate(allThere);
  return Object.fromEntries(Object.entries({ ...before, ...changed }).filter(([, text]) => text !== null));
}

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

async function plant(evaluate, at, was, now, moment, room) {
  for (const { classId, sent, took, returned } of changesFrom(was, now, await reader(), moment !== undefined, at.who)) {
    const entries = [
      ...sent.map(changes => ({ sent: sentAs(changes, moment) })),
      ...(took.length ? [{ took }] : []),
      ...(returned.length ? [{ sent: sentAs([{ edits: returned }], moment) }] : []),
    ].map(each => ({ classId, at: moment, ...each }));
    for (const entry of entries) {
      const outcomes = (await at.play(entry))?.outcomes ?? [];
      const bad = outcomes.findIndex(({ is }) => is !== 'done');
      if (bad >= 0) throw await refusal(at, classId, entry.sent.changes[bad].edits, outcomes[bad].why);
      // A class that holds no grades has nothing to return: what is planted in it is given as it lands.
      const dropped = outcomes.flatMap(({ passedOver }) => passedOver ?? []).filter(({ part }) => part !== 'return');
      if (dropped.length)
        throw new Error(`translator: passed over in ${classId}: ${JSON.stringify(dropped).slice(0, 600)}`);
      if (moment === undefined) continue; // signed in: the server has it now
      room.planted += 1;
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
    Goals: ['goals', {}],
    Flags: ['flags', {}],
    CourseSubmissions: ['student-work', { submissions: [] }],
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
  const setUp = (cid, changed) => names.saveCourseConfig(cid, { ...names.getCourseConfig(cid), ...changed });
  Object.assign(names, {
    getActiveCourse: () => new URLSearchParams(location.search).get('course') ?? Object.keys(courses()).at(-1),
    getReportingTerms: cid => names.getCourseConfig(cid).reportingTerms ?? [],
    getReturnSettings: cid => {
      const { return_grades = null, student_page_enabled = false } = names.getCourseConfig(cid);
      return { return_grades, student_page: student_page_enabled };
    },
    saveReturnSettings: setUp,
    setStudentPageSwitch: (cid, isOn) => setUp(cid, { student_page_enabled: isOn }),
    updateCourse: (cid, changed) => write('courses', { ...courses(), [cid]: { ...courses()[cid], ...changed } }),
    Grader: {
      setStatus: (...asked) => names.setAssignmentStatus(...asked),
      /** Only to take a score off. */
      clearPoints: (cid, student, work) => {
        const all = names.getScores(cid);
        names.saveScores(cid, { ...all, [student]: all[student].filter(each => each.assessmentId !== work) });
      },
    },
  });
  Object.assign(names, {
    _studentFeedbackDraft: cid => ({ revisions: {}, ...read(`student-feedback-${cid}`, {}) }),
    /** The student's page sends a revision: one version more. */
    sendStudentRevision: (cid, student, work, files, note) => {
      const all = read(`student-work-${cid}`, {});
      const was = names.getStudentSubmission(cid, student, work);
      const id = `${was.id}-again`;
      const pages = files.map(page => ({ ...page, id: `${id}-${page.id}` }));
      const sent = { ...was, id, files: pages, note, version: (was.version ?? 1) + 1, sent_by: 'student' };
      write(`student-work-${cid}`, { ...all, submissions: [...all.submissions, sent] });
      return { ok: true };
    },
    _classReflections: cid =>
      Object.values(read(`student-feedback-${cid}`, {}).reflections ?? {}).flatMap(by => Object.values(by)),
    setAssignmentStatus: (cid, student, work, status) => {
      const all = read(`statuses-${cid}`, {});
      if (status) all[`${student}:${work}`] = status;
      else delete all[`${student}:${work}`];
      write(`statuses-${cid}`, all);
    },
    getScoreReportNote: (cid, student, work) =>
      read(`scores-${cid}`, {})[student]?.find(each => each.assessmentId === work && each.reportNote)?.reportNote ?? '',
  });
  const had = Object.fromEntries(Object.keys(names).map(name => [name, Object.getOwnPropertyDescriptor(window, name)]));
  // The app has a few of these itself, fixed in place: those are set, and set back.
  const isFixed = name => had[name]?.configurable === false;
  const was = Object.fromEntries(
    Object.keys(names)
      .filter(isFixed)
      .map(name => [name, window[name]]),
  );
  for (const [name, value] of Object.entries(names))
    if (isFixed(name)) window[name] = value;
    else Object.defineProperty(window, name, { value, configurable: true, writable: true });
  try {
    return run();
  } finally {
    for (const [name, own] of Object.entries(had))
      if (isFixed(name)) window[name] = was[name];
      else if (own) Object.defineProperty(window, name, own);
      else delete window[name];
  }
};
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
  typeof what === 'function' && OLD_NAMES.test(String(what))
    ? // Playwright sends a function as its text, so one is made of the two.
      new Function('asked', `return (${withOldNames})(() => (${what})(asked), ${JSON.stringify(SCIENCE)})`)
    : what;

/** In the page: it is told as if another tab had changed it. */
const tellPage = () => document.dispatchEvent(new Event('visibilitychange'));
/** In the page: whether this device has its class list and all of each class it holds, up to the number the server is at. What was
    planted took both, and an open page soon has them again. A test's next press is on a page that has heard, and its next page
    opens on them: with an older list it knows of no class planted beside the open one. */
const hasHeard = async numbers => {
  if (!(await indexedDB.databases()).some(({ name }) => name === 'fullvision demo')) return true;
  return new Promise(go => {
    const asked = indexedDB.open('fullvision demo');
    asked.onerror = () => go(true);
    asked.onsuccess = () => {
      const look = asked.result.transaction(['classes', 'about']);
      const list = look.objectStore('about').get('class list');
      const ids = Object.keys(numbers);
      const held = ids.map(id => look.objectStore('classes').get(id));
      look.oncomplete = () => {
        asked.result.close();
        const listed = (list.result ?? []).map(({ id }) => id);
        const has = held.map(({ result }) => result);
        go(
          listed.length === ids.length &&
            ids.every(id => listed.includes(id)) &&
            has.some(number => number !== undefined) &&
            ids.every((id, at) => (has[at] === undefined ? id !== 'sci8' : has[at] >= numbers[id])),
        );
      };
    };
  });
};
async function tell(evaluate, now) {
  const numbers = Object.fromEntries(
    Object.entries(now)
      .filter(([id]) => id !== OWN)
      .map(([id, { number }]) => [id, number]),
  );
  await evaluate(tellPage);
  for (let tries = 0; tries < 50 && !(await evaluate(hasHeard, numbers)); tries += 1) await pause(40);
}

/** @param {(page: import('@playwright/test').Page) => boolean} isOurs whether this is a page of the new app */
export function between(page, signed, isOurs, note = () => {}) {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (what, arg) => {
    // Signed out, the page holds no class, and a test looks at what was left behind.
    const isSignedOut = page.url().endsWith('/login.html');
    if (!isOurs(page) || isSignedOut || !isAbout(what, arg)) return evaluate(what, arg);
    const log = await lookIn(evaluate, signed.room).catch(() => null);
    if (!log && !signed.begun) return evaluate(what, arg);
    // Once a test has put its own there, what the app does is laid over that: `signed` is one for every page of a test.
    if (signed.planted && signed.planted.opened !== log?.opened) signed.planted = null;
    const { at, kept } = log
      ? await asToday(log, signed.planted, signed.room)
      : await signedToday(signed, signed.planted);
    const before = await layDown(evaluate, kept);
    const said = await evaluate(wrapped(what), arg);
    const after = await takeUp(evaluate, before).catch(() => before);
    const isChanged = [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
      name => before[name] !== after[name] && !NOT_A_CLASS.test(name),
    );
    if (!isChanged) return said;
    await plant(evaluate, at, before, after, log?.now, signed.room);
    const landed = log && (await lookIn(evaluate, signed.room));
    if (log && !landed) return said; // the test left Demo Mode
    const then = log ? await asToday(landed, signed.planted, signed.room) : await signedToday(signed, signed.planted);
    const silent = new Set();
    const missing = notCarried(before, after, then.kept, silent, log?.now);
    for (const each of silent) note(each);
    if (missing.length)
      throw new Error(
        `translator: can’t carry ${missing.length} of what the test put there: ${missing.slice(0, 6).join(' | ')}`,
      );
    signed.planted = {
      opened: log?.opened,
      now: then.now,
      kept: Object.fromEntries(Object.entries(after).filter(([name]) => !NOT_A_CLASS.test(name))),
    };
    await tell(evaluate, then.now).catch(() => undefined);
    return said;
  };
  return page;
}
