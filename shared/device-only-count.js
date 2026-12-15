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
   (a Sentry file that cannot load turns reporting off for the rest of the page). The day and the tallies are kept
   in 'device-only-count', which sign-out leaves: it holds no teacher data, and once a day means on this device.
   The student page loads none of this. */
import { ClassCopies } from './class-copies.js';
import { storageRowOf } from './storage-kinds.js';

const NOTE = 'device-only-count';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

/** @param {unknown} v @returns {v is Record<string, any>} */
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** @param {unknown} v */
const keysOf = v => (isObj(v) ? Object.keys(v) : []);
/** @param {unknown} v */
const filled = v => (isObj(v) ? Object.keys(v).length > 0 : Array.isArray(v) ? v.length > 0 : !!v);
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
 * waiting in the outbox. @param {string} cid */
export function noteDeviceOnlyLayout(cid) {
  try {
    if (!UUID.test(String(cid)) || !signedIn()) return;
    const layout = ClassCopies.parsed('report-config', cid, null);
    if (!isObj(layout) || !Object.keys(layout).some(k => k !== '_preset')) return;
    const q = win().v2Queue;
    const queued = q && q.queued ? q.queued('save_report_config') : [];
    const waits =
      Array.isArray(queued) && queued.some(e => isObj(e) && isObj(e.payload) && e.payload.p_course_id === cid);
    if (!waits) noteDeviceOnlyLoad('B');
  } catch (e) {
    /* counting must never reach the load */
  }
}

/** @typedef {Record<string, number>} Counts */

/** Term ratings (A1, A2, A3) and a student's records saved before the student reached the server (C).
 * @param {Counts} held */
function countCopies(held) {
  ClassCopies.classes('term-ratings').forEach(cid => {
    const all = ClassCopies.parsed('term-ratings', cid, {});
    keysOf(all).forEach(sid => {
      keysOf(all[sid]).forEach(termId => {
        const r = all[sid][termId];
        if (!isObj(r)) return;
        if (filled(r.dims)) held.A1++;
        if (!UUID.test(sid)) held.A2++;
        if (r.reportingBasis === 'ie' && !r.ieDeadline) held.A3++;
      });
    });
  });
  /** @type {[string, string, number][]} part, label, depth of one record below the student */
  const records = [
    ['goals', 'C goals', 1],
    ['reflections', 'C reflections', 1],
    ['core-self', 'C self', 2],
    ['goal-dates', 'C dates', 1],
  ];
  records.forEach(([part, label, depth]) => {
    ClassCopies.classes(part).forEach(cid => {
      const all = ClassCopies.parsed(part, cid, {});
      keysOf(all).forEach(sid => {
        if (UUID.test(sid)) return;
        const mine = all[sid];
        const each = depth === 2 ? keysOf(mine).map(t => mine[t]) : [mine];
        each.forEach(group => keysOf(group).forEach(k => filled(group[k]) && held[label]++));
      });
    });
  });
}

/** Classes' own sentence starters (J): lists, and starters whose wording the teacher's list lacks.
 * @param {Counts} held */
function countStarters(held) {
  /** @param {unknown} t */
  const wording = t =>
    String((isObj(t) && t.text) || '')
      .trim()
      .toLowerCase();
  const teacher = ClassCopies.parsed('obs-templates', 'teacher', []);
  /** @type {Record<string, boolean>} */
  const seen = {};
  (Array.isArray(teacher) ? teacher : []).forEach(t => (seen[wording(t)] = true));
  ClassCopies.classes('obs-templates').forEach(cid => {
    if (cid === 'teacher') return;
    const list = ClassCopies.parsed('obs-templates', cid, []);
    if (!Array.isArray(list) || !list.length) return;
    held['J lists']++;
    list.forEach(t => {
      const w = wording(t);
      if (!w || seen[w]) return;
      seen[w] = true;
      held['J starters']++;
    });
  });
}

/** Values only here, by how their key starts: the item they are, and what each one adds to the counts. */
const ONLY_HERE_ITEMS = [
  {
    start: 'gb-assign-cal-noschool-',
    item: 'D',
    /** @param {any} v @param {Counts} held */
    add: (v, held) =>
      keysOf(v).forEach(day => {
        held['D days']++;
        held['D moves'] += Array.isArray(v[day]) ? v[day].length : 0;
      }),
  },
  {
    start: 'gb-bank-suggest:',
    item: 'E',
    /** @param {any} v @param {Counts} held */
    add: (v, held) => {
      if (!isObj(v)) return;
      held['E reports']++;
      keysOf(v.by).forEach(sid => {
        const items = isObj(v.by[sid]) ? v.by[sid].items : null;
        held['E offered'] += Array.isArray(items) ? items.length : 0;
      });
      held['E answers'] += keysOf(v.decided).length;
    },
  },
  {
    start: 'gb_rowStatus_',
    item: 'F',
    /** @param {any} v @param {Counts} held */
    add: (v, held) => Array.isArray(v) && v.length && held['F rows']++,
  },
  {
    start: 'gb_bulkStatus_',
    item: 'F',
    /** @param {any} v @param {Counts} held */
    add: (v, held) => Array.isArray(v) && v.length && held['F columns']++,
  },
  {
    start: 'gb-quiz-written-',
    item: 'G',
    /** @param {any} v @param {Counts} held */
    add: (v, held) =>
      keysOf(v).forEach(aid => {
        held['G quizzes']++;
        held['G cells'] += keysOf(v[aid]).length;
      }),
  },
  {
    start: 'gb-category-draft-',
    item: 'H',
    /** @param {any} v @param {Counts} held */
    add: (v, held) => isObj(v) && held['H drafts']++,
  },
  {
    start: 'gb-mig-bak-',
    item: 'I',
    /** @param {any} v @param {Counts} held */
    add: (v, held) => v != null && held['I backups']++,
  },
];

/** Every key in this browser's storage once: its kind, its size, and the values only here.
 * @param {Counts} held @param {Counts} size */
function countStorage(held, size) {
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (!name) continue;
    const copy = ClassCopies.partOf(name);
    // A copy is read through its doorway; anything else is read here.
    const text = (copy ? ClassCopies.get(copy.part, copy.cid || null) : localStorage.getItem(name)) || '';
    const row = storageRowOf(name);
    const kind = row ? (row.kind === 'only-here' ? 'only here' : row.kind === 'copy' ? 'copies' : 'view') : 'unknown';
    size[kind] += text.length;
    const only = copy ? null : ONLY_HERE_ITEMS.find(o => name.startsWith(o.start));
    if (!only) continue;
    size[only.item] += text.length;
    const largest = only.item + ' largest';
    if (largest in size) size[largest] = Math.max(size[largest], text.length);
    try {
      only.add(JSON.parse(text), held);
    } catch (e) {
      /* unreadable: its size still counts */
    }
  }
}

/** What this device holds now, and the sizes, in the report's order. Reads only. */
export function deviceOnlyCounts() {
  /** @type {Counts} */
  const held = {};
  [
    'A1',
    'A2',
    'A3',
    'C goals',
    'C reflections',
    'C self',
    'C dates',
    'D days',
    'D moves',
    'E reports',
    'E offered',
    'E answers',
    'F rows',
    'F columns',
    'G quizzes',
    'G cells',
    'H drafts',
    'I backups',
    'J lists',
    'J starters',
  ].forEach(k => (held[k] = 0));
  /** @type {Counts} */
  const size = {};
  ['D', 'E', 'E largest', 'F', 'G', 'H', 'I', 'I largest', 'copies', 'only here', 'view', 'unknown'].forEach(
    k => (size[k] = 0),
  );
  countCopies(held);
  countStarters(held);
  countStorage(held, size);
  return { held, size };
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
    '.'
  );
}

/** Reports once on this device's day, when signed in and online. Answers whether it sent. @param {number} [now] */
export function reportDeviceOnlyCounts(now = Date.now()) {
  try {
    if (!signedIn() || navigator.onLine === false) return false;
    const sentry = win().Sentry;
    if (!sentry || typeof sentry.captureMessage !== 'function') return false;
    const note = readNote();
    const day = dayOf(now);
    if (note.day === day) return false;
    const text = deviceOnlyReport(deviceOnlyCounts(), isObj(note.since) ? note.since : {});
    // Noted first: a report that throws on its way out is still today's one.
    writeNote({ day: day, since: {} });
    sentry.captureMessage(text, { level: 'info', fingerprint: ['device-only-count'] });
    return true;
  } catch (e) {
    return false;
  }
}

/** Looks a minute after the page opens, then hourly. Answers a function that stops it. */
export function startDeviceOnlyCount() {
  const first = setTimeout(() => reportDeviceOnlyCounts(), FIRST_LOOK_MS);
  const hourly = setInterval(() => reportDeviceOnlyCounts(), LOOK_EVERY_MS);
  return () => {
    clearTimeout(first);
    clearInterval(hourly);
  };
}

export const stopDeviceOnlyCount = startDeviceOnlyCount();

// The bridge: the classic files and tests that run a file's text read these as globals.
Object.assign(window, { noteDeviceOnlyLoad, noteDeviceOnlyLayout });
