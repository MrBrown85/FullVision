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
import { fieldsIn, sentAs } from './small.js';
import { todayFrom } from './to-today.js';

const OWN = 'demo';
const sample = JSON.parse(readFileSync(resolve('door/sampleClass.json'), 'utf8'));
const OLD_NAMES =
  /window\s*\.(?:get[A-Z]|save[A-Z]|COURSES|_classReflections|_studentFeedbackDraft|sendStudentRevision|setAssignmentStatus)|\bsaveQuickObs\(/;
const TODAYS = new RegExp(`gb-|localStorage|${OLD_NAMES.source}`);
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

const isDraftOf = (whole, { student, work, given }) => {
  const mark = whole.marks.find(each => each.student === student && each.work === work);
  const parts = Object.fromEntries((mark?.parts ?? []).map(held => [partKey(held), held]));
  return !isAlike(given ?? [], copyOf({ parts, returned: {} }));
};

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

/** In the page: these names as today would have them, and none that today wouldn't. */
const writeThere = kept => {
  // What was here from this and isn't there now goes. The rest is the test's own.
  const mine = JSON.parse(sessionStorage.getItem('a test wrote') ?? '[]');
  for (const name of mine) if (!(name in kept)) localStorage.removeItem(name);
  sessionStorage.setItem('a test wrote', JSON.stringify(Object.keys(kept)));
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

async function plant(evaluate, at, was, now, moment, room) {
  for (const { classId, parts, took, returned } of changesFrom(was, now, await reader(), moment !== undefined)) {
    const all = [...parts.map(part => ['edits', part.edits, part.madeAt]), ['took', took], ['returned', returned]];
    for (const [what, those, madeAt] of all) {
      if (!those.length) continue;
      const about = { classId, at: moment };
      const entry = what === 'took' ? { ...about, took: those } : { ...about, sent: sentAs(those, madeAt, moment) };
      const [{ is, why, passedOver }] = (await at.play(entry))?.outcomes ?? [{ is: 'done' }];
      if (is !== 'done') throw await refusal(at, classId, those, why);
      // A class that holds no grades has nothing to return: what is planted in it is given as it lands.
      const dropped = passedOver?.filter(({ part }) => part !== 'return');
      if (dropped?.length)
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

/** What the old app worked out for itself (from a quiz's answers too), the moments it wrote things at, and where it kept a
    picture. A hand-in comes in here at the moment it is planted, whenever the test says it was sent. A test that looks for one of
    these fails by itself. Those that could matter to what a test proves are written on its own record as "not carried". */
const ITS_OWN =
  /^(created|created_at|modified|updated_at|sent_at|saved_at|posted_at|returned_at|rev|given_rev|sortName|id|shortName|path|thumb_path|thumb_bytes|chars|start|grades_visible|quizAssessing|quizDroppedPoints|_\w+)$/;
/** Kept by the old app and read by none of the new one's pages: what was rated on a report before its habits, a kind of work before
    its categories, and a student's email. When a student joined is the server's own to say, and a follow-up's day is
    when it was added. A competency that is a section by itself has the section's name. */
const RETIRED =
  /^gb-(?:term-ratings-.+\.dims|(?:assessments|scores)-.+\.type|students-.+\.(?:email|enrolledDate)|learningmap-.+\.family|quizzes-.+\.seeded|learningmap-.+\.([^.]+)\.tags\.\1\.name|quick-obs-.+\.followUps\.[^.]+\.date)$/;
/** A copy of the whole of Science 8 to stand beside it comes without its students' work and what is said to its families. */
const LEFT_BEHIND =
  /^gb-(?:bulletins|student-|quiz-(?:tries|written|extras|pictures)|questionnaires|responses|teams|core-self|grade-returns)/;
/** Names alone, and stamps no page shows. */
const ONLY_NAMES =
  /^(id|created|modified|updated_at|sortName|shortName|path|thumb_path|thumb_bytes|chars|start|rev|given_rev|_\w+)$/;
const isNone = put =>
  put === undefined ||
  put === null ||
  put === '' ||
  put === false ||
  (typeof put === 'object' && Object.entries(put).every(([name, each]) => ITS_OWN.test(name) || isNone(each)));
/** What a field that isn't there reads as. */
const UNSAID = {
  mod: 0,
  uses: 0,
  after_due: 'keep',
  students_see_markup: true,
  recording_minutes_per: 'all',
  self_groups: 'no',
  group_work: 'group',
};
/** What a test changed, taking away counted, that isn't so once it was planted. This can't carry it, and the test would run
    on something other than it asked for. */
function lost(before, wanted, got, points, silent, path = []) {
  const name = path.join('.');
  const excused = () => {
    if (!ONLY_NAMES.test(path.at(-1)) && !isNone(wanted) && JSON.stringify(wanted) !== JSON.stringify(got))
      silent.add(name.replace(/(?<=\.)[^.]+(?=\.)/g, '*'));
    return [];
  };
  // When a note was written: to the second, and no further back than a change can wait (layer/demo/server.ts, OLDEST).
  const age = Date.now() - Date.parse(wanted);
  if (/^gb-quick-obs-.+\.created$/.test(name) && before !== wanted && age > 0 && age < 170 * 86_400_000)
    return Math.abs(Date.parse(got) - Date.parse(wanted)) < 2000 ? [] : [`${name}: ${wanted} is ${got}`];
  if (JSON.stringify(before) === JSON.stringify(wanted)) return [];
  if (ITS_OWN.test(path.at(-1)) || RETIRED.test(name)) return excused();
  // A list with no order said is in its own.
  if (path.at(-1) === 'displayOrder' && wanted === undefined) return excused();
  // A note says which work it is about by the work's id. One with only a title comes without it.
  if (path.at(-1) === 'assignmentContext' && wanted && !wanted.assessmentId) return excused();
  if (typeof wanted === 'object' && wanted !== null && typeof got === 'object' && got !== null) {
    // A score goes by what it is on: its id is the old app's own. One in points is on the whole of the work.
    const nameOf = each =>
      each?.assessmentId && each.tagId !== undefined
        ? `${each.assessmentId}/${points.has(each.assessmentId) ? 'whole' : each.tagId}`
        : each?.id;
    // A level of 0 is a row with none, there only for the comment on the whole of the work. Where another row of that work has a
    // level the comment is on that one too, and else it goes by the work: today's layer keeps it under no row.
    const hasNone = each =>
      each?.tagId !== undefined &&
      !points.has(each.assessmentId) &&
      !(each.score || each.critNote || each.critBeyond || each.reportNote);
    const byId = list => {
      if (!Array.isArray(list) || !list.every(nameOf)) return list;
      const rated = new Set(list.filter(each => !hasNone(each)).map(({ assessmentId }) => assessmentId));
      return Object.fromEntries(
        list
          .filter(each => !hasNone(each) || (each.note && !rated.has(each.assessmentId)))
          .map(each => [hasNone(each) ? `${each.assessmentId}/comment` : nameOf(each), each]),
      );
    };
    const [had, put, is] = [before, wanted, got].map(byId);
    const all = new Set([...(typeof had === 'object' && had ? Object.keys(had) : []), ...Object.keys(put)]);
    return [...all].flatMap(key =>
      (key === 'tagId' && (points.has(wanted.assessmentId) || hasNone(wanted))) ||
      (key === 'maxPoints' && wanted.scoreMode === 'complete')
        ? []
        : lost(had?.[key], put[key], is[key], points, silent, [...path, key]),
    );
  }
  const [asked, there] = [wanted, got].map(put => JSON.stringify(isNone(put) ? (UNSAID[path.at(-1)] ?? null) : put));
  return asked === there ? [] : [`${name}: ${asked.slice(0, 80)} is ${there.slice(0, 80)}`];
}
const notCarried = (before, after, kept, silent = new Set()) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(name => before[name] !== after[name] && !NOT_A_CLASS.test(name) && name !== 'gb-config')
    .filter(name => {
      const its = name.replace(/-[^-]+$/, '-sci8');
      const isLeft = name !== its && LEFT_BEHIND.test(name) && after[name] === after[its];
      if (isLeft) silent.add(`${name}, of a copied class`);
      return !isLeft;
    })
    .flatMap(name => {
      const works = fieldsIn(after[name.replace(/^gb-scores-/, 'gb-assessments-')], []);
      const points = new Set(
        Array.isArray(works)
          ? works.filter(({ scoreMode }) => /points|complete/.test(scoreMode)).map(({ id }) => id)
          : [],
      );
      const [had, wanted, got] = [before, after, kept].map(all => fieldsIn(all[name], null));
      // A piece of work names only competencies its class has.
      if (name.startsWith('gb-assessments-')) {
        const map = fieldsIn(after[name.replace('gb-assessments-', 'gb-learningmap-')], null);
        const known = new Set(
          (map?.sections ?? []).flatMap(({ id, tags }) => [id, ...(tags ?? []).map(tag => tag.id)]),
        );
        for (const all of [had, wanted, got])
          for (const each of Array.isArray(all) ? all : [])
            if (each?.tagIds) {
              if (all === wanted && each.tagIds.some(id => !known.has(id)))
                silent.add(`${name}.*.tagIds the class hasn’t`);
              each.tagIds = each.tagIds.filter(id => known.has(id));
            }
      }
      return lost(had, wanted, got, points, silent, [name]);
    });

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
/** In the page: whether this device has its copy of Science 8. What was planted took it, and a page open on it soon has it again. */
const hasCopy = async () => {
  if (!(await indexedDB.databases()).some(({ name }) => name === 'fullvision demo')) return true;
  return new Promise(go => {
    const asked = indexedDB.open('fullvision demo');
    asked.onerror = () => go(true);
    asked.onsuccess = () => {
      const found = asked.result.transaction('classes').objectStore('classes').getKey('sci8');
      found.onsuccess = () => (asked.result.close(), go(found.result !== undefined));
    };
  });
};
async function tell(evaluate) {
  await evaluate(tellPage);
  for (let tries = 0; tries < 12 && !(await evaluate(hasCopy)); tries += 1) await pause(40);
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
    await evaluate(writeThere, kept);
    const names = Object.keys(kept);
    const before = await evaluate(readThere, names);
    const said = await evaluate(wrapped(what), arg);
    const after = await evaluate(readThere, names).catch(() => before);
    const isChanged = [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
      name => before[name] !== after[name] && !NOT_A_CLASS.test(name),
    );
    if (!isChanged) return said;
    await plant(evaluate, at, before, after, log?.now, signed.room);
    const landed = log && (await lookIn(evaluate, signed.room));
    if (log && !landed) return said; // the test left Demo Mode
    const then = log ? await asToday(landed, signed.planted, signed.room) : await signedToday(signed, signed.planted);
    const silent = new Set();
    const missing = notCarried(before, after, then.kept, silent);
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
    await tell(evaluate).catch(() => undefined);
    return said;
  };
  return page;
}
