// @ts-check
/* device-only-count.js — how much teacher data is kept only on this device, counted for Sentry once a day
   (docs/plans/device-only-to-server-plan.md, slice 1). It reads, counts and sends one line; it changes nothing.

   Held now, by the plan's letters ("What is only on a device today"):
     A1  term ratings that hold the nine old disposition ratings (dims)
     A2  term ratings of a student not yet on the server (a local id)
     A3  term ratings with Incomplete Evidence and no date
     C   goals, reflections, Core Competency self-assessments and goal dates of a student not yet on the server
     D   No School days, and the pieces they moved
     E   Suggested for Your Bank: the reports it is kept for, the sentences offered, the Keep and Skip answers
     F   Undo Last Marking: rows and columns
     G   What Quiz Confirm wrote: quizzes and cells
     H   category changes not yet saved
     I   backups before a change of shape
     J   classes' own sentence starters from before Oct 22, and those the teacher's list lacks
   Since the last report, each time a class load did what slice 12 removes (noteDeviceOnlyLoad):
     A2  a term rating sent up at a load
     B   a load that kept a report layout the server has none of, with no save of it waiting
     K   class settings sent up at a load; a curriculum link sent up at start-up
   Sizes in KB (1,000 characters, rounded up): D to I, the largest E and I value, and every key by its kind in
   shared/storage-kinds.js (copy, only here, view, unknown).

   Sent: one Sentry message, "Device-only count. …", level info, grouped as one issue. Kinds, counts and sizes only:
   no class, student or piece id, no name, no value. Every number is held under 100,000, so the scrubbing in
   shared/sentry-init.js (which masks six digits or more) leaves the line whole.

   When: at most once a day on this device, by its own clock: a minute after a teacher page opens, then each hour
   while it stays open, the first look on a new day reports. Only signed in, never in Demo Mode, never offline
   (a Sentry file that cannot load turns reporting off for the rest of the page). The day counts as used, and the
   tallies come off, only once Sentry's SDK has loaded and taken the line; where it never loads (a content blocker)
   nothing is marked and the device never reports. The line loads the SDK (vendor/sentry, 92 KB) if nothing on the
   page has, and it stays started for that page. The day and the tallies are kept
   in 'device-only-count', which sign-out leaves: it holds no teacher data, and once a day means on this device.
   It is the browser's, not the teacher's: on a shared computer one teacher's tallies may go out in the next
   teacher's session (counts only).
   The student page loads none of this. */
import { ClassCopies } from './class-copies.js';
import { UUID, deviceOnlyCounts, isObj, keysOf } from './device-only-held.js';

const NOTE = 'device-only-count';
const CAP = 99999;
const FIRST_LOOK_MS = 60 * 1000;
const LOOK_EVERY_MS = 60 * 60 * 1000;

/** What a load did that slice 12 removes, as the report names it. */
const LOAD_EVENTS = {
  A2: 'A2 sent',
  B: 'B kept',
  'K settings': 'K settings sent',
  'K link': 'K links sent',
};
/** @typedef {keyof typeof LOAD_EVENTS} LoadEvent */

/** @param {number} n */
const capped = n => Math.min(CAP, Math.max(0, Math.round(n) || 0));
/** @param {number} chars */
const kb = chars => capped(Math.ceil(chars / 1000));

/** @returns {any} */
function win() {
  return window;
}

/** Signed in and not in Demo Mode: only then is anything counted or sent. */
function signedIn() {
  try {
    const w = win();
    if (w.isDemoMode && w.isDemoMode()) return false;
    return !!(w._writesEnabled && w._writesEnabled());
  } catch (e) {
    return false;
  }
}

/** This device's day, by its own clock. @param {number} now */
function dayOf(now) {
  const d = new Date(now);
  const two = (/** @type {number} */ n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}

/** @returns {{ day?: string, since?: Record<string, number> }} */
function readNote() {
  try {
    const v = JSON.parse(localStorage.getItem(NOTE) || 'null');
    return isObj(v) ? v : {};
  } catch (e) {
    return {};
  }
}
/** @param {{ day?: string, since?: Record<string, number> }} note */
function writeNote(note) {
  try {
    localStorage.setItem(NOTE, JSON.stringify(note));
  } catch (e) {
    /* storage full or closed: the count is best effort */
  }
}

/** A class load did one of the things slice 12 removes. @param {LoadEvent} what */
export function noteDeviceOnlyLoad(what) {
  try {
    if (!(what in LOAD_EVENTS) || !signedIn()) return;
    const note = readNote();
    const since = isObj(note.since) ? note.since : {};
    since[what] = capped((Number(since[what]) || 0) + 1);
    note.since = since;
    writeNote(note);
  } catch (e) {
    /* counting must never reach the load */
  }
}

/** A class load found no saved layout on the server (B): it counts when this device holds one whose save is not
 * waiting in the outbox, and answers true then (the load sends it once, shared/student-records-sync.js).
 * @param {string} cid @returns {boolean} */
export function noteDeviceOnlyLayout(cid) {
  try {
    if (!UUID.test(String(cid)) || !signedIn()) return false;
    const layout = ClassCopies.parsed('report-config', cid, null);
    if (!isObj(layout) || !Object.keys(layout).some(k => k !== '_preset')) return false;
    const q = win().v2Queue;
    const queued = q && q.queued ? q.queued('save_report_config') : [];
    const waits =
      Array.isArray(queued) && queued.some(e => isObj(e) && isObj(e.payload) && e.payload.p_course_id === cid);
    if (!waits) noteDeviceOnlyLoad('B');
    return !waits;
  } catch (e) {
    return false; // counting must never reach the load
  }
}

/** @typedef {Record<string, number>} Counts */

/* The size of what this device keeps, on the daily line only when it is high: localStorage past 2.5 million
   characters, or the origin's storage (the saved class copies in IndexedDB too) past half its quota (plan "Room").
   The browser's estimate answers late, so it is read ahead of each look. Sizes by kind, in MB; no ids. */
/** @type {{ use: number, quota: number }} */
let estimated = { use: 0, quota: 0 };
/** Reads the origin's storage use, for the next look. */
export function lookAtStorage() {
  try {
    const estimate = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : null;
    if (!estimate) return;
    estimate.then(
      e => (estimated = { use: Number(e.usage) || 0, quota: Number(e.quota) || 0 }),
      () => {},
    );
  } catch (e) {
    /* the size line is best effort */
  }
}

/** @param {Counts} size characters by kind @returns {string} */
function storageLine(size) {
  const chars = Object.keys(size).reduce((sum, k) => sum + (Number(size[k]) || 0), 0);
  if (!(chars > 2.5e6 || (estimated.quota > 0 && estimated.use > estimated.quota / 2))) return '';
  const mb = (/** @type {number} */ n) => capped(Math.ceil(n / 1e6));
  return (
    ' Storage MB: localStorage ' + mb(chars) + ', origin ' + mb(estimated.use) + ', quota ' + mb(estimated.quota) + '.'
  );
}

/** The one line Sentry gets. @param {{ held: Counts, size: Counts }} counts @param {Record<string, unknown>} since */
export function deviceOnlyReport(counts, since) {
  /** @param {Counts} list @param {(n: number) => number} as */
  const line = (list, as) =>
    Object.keys(list)
      .map(k => k + ' ' + as(list[k]))
      .join(', ');
  /** @type {Counts} */
  const loads = {};
  /** @type {LoadEvent[]} */ (Object.keys(LOAD_EVENTS)).forEach(k => (loads[LOAD_EVENTS[k]] = Number(since[k]) || 0));
  return (
    'Device-only count. Held: ' +
    line(counts.held, capped) +
    '. Since last report: ' +
    line(loads, capped) +
    '. KB: ' +
    line(counts.size, kb) +
    '.' +
    storageLine(counts.size)
  );
}

/** A report this page handed to Sentry that the SDK has not yet taken: its day, the tallies it carried, and how many
 * times the page has looked for the SDK since. @type {{ day: string, since: Record<string, number>, looks: number, waiting: boolean } | null} */
let handed = null;
const SDK_LOOK_MS = 5000;
const SDK_LOOKS = 24; // two minutes

/** Sentry's SDK has loaded and started (a client), not only sentry-init.js's stand-in, which holds a report until
 * the SDK arrives and drops it if the SDK never does (a content blocker, the network). @param {any} sentry */
function sdkStarted(sentry) {
  try {
    return !!(sentry && typeof sentry.getClient === 'function' && sentry.getClient());
  } catch (e) {
    return false;
  }
}

/** Once the SDK has the report, the day is used and the tallies it carried come off; any noted since stay. Until
 * then nothing is marked: a page whose SDK never loads leaves the day unused and the tallies kept, for the next
 * page. This page never hands over a second report while one waits. */
function settleHanded() {
  const h = handed;
  if (!h) return;
  if (!sdkStarted(win().Sentry)) {
    // One look waiting at a time; after two minutes only the hourly look asks again.
    if (h.waiting || h.looks >= SDK_LOOKS) return;
    h.waiting = true;
    h.looks++;
    setTimeout(() => {
      h.waiting = false;
      settleHanded();
    }, SDK_LOOK_MS);
    return;
  }
  handed = null;
  const note = readNote();
  /** @type {Record<string, number>} */
  const since = isObj(note.since) ? note.since : {};
  Object.keys(h.since).forEach(k => {
    const left = (Number(since[k]) || 0) - (Number(h.since[k]) || 0);
    if (left > 0) since[k] = left;
    else delete since[k];
  });
  writeNote({ day: h.day, since: since });
}

/** Hands Sentry the day's report, once on this device's day, when signed in and online. Answers whether it handed
 * one over. @param {number} [now] */
export function reportDeviceOnlyCounts(now = Date.now()) {
  try {
    if (handed) {
      settleHanded();
      return false;
    }
    if (!signedIn() || navigator.onLine === false) return false;
    const sentry = win().Sentry;
    if (!sentry || typeof sentry.captureMessage !== 'function') return false;
    const note = readNote();
    const day = dayOf(now);
    if (note.day === day) return false;
    /** @type {Record<string, number>} */
    const since = {};
    keysOf(note.since).forEach(k => (since[k] = Number(/** @type {any} */ (note.since)[k]) || 0));
    const text = deviceOnlyReport(deviceOnlyCounts(), since);
    sentry.captureMessage(text, { level: 'info', fingerprint: ['device-only-count'] });
    handed = { day: day, since: since, looks: 0, waiting: false };
    settleHanded();
    return true;
  } catch (e) {
    return false;
  }
}

/** Looks a minute after the page opens, then hourly. Answers a function that stops it. */
export function startDeviceOnlyCount() {
  lookAtStorage();
  const first = setTimeout(() => reportDeviceOnlyCounts(), FIRST_LOOK_MS);
  const hourly = setInterval(() => {
    lookAtStorage(); // for the next look: the browser answers late
    reportDeviceOnlyCounts();
  }, LOOK_EVERY_MS);
  return () => {
    clearTimeout(first);
    clearInterval(hourly);
  };
}

export const stopDeviceOnlyCount = startDeviceOnlyCount();
export { deviceOnlyCounts };

// The bridge: the classic files and tests that run a file's text read these as globals.
Object.assign(window, { noteDeviceOnlyLoad, noteDeviceOnlyLayout });
