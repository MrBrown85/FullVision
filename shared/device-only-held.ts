// @ts-check
/* device-only-held.js — what this device holds that the server has not got, counted by the device-only plan's
   letters, and the size of every key by its kind (docs/plans/device-only-to-server-plan.md, slice 1). Reads only.
   shared/device-only-count.js sends the counts; what each count is, is written there. */
import { ClassCopies } from './class-copies.ts';
import { storageRowOf } from './storage-kinds.ts';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** What JSON.parse gives back from storage: a value of no known shape, read only after isObj or Array.isArray. */
export type Json = string | number | boolean | null | Json[] | Bag;
export interface Bag {
  [key: string]: Json;
}
export const isObj = (v: unknown): v is Bag => !!v && typeof v === 'object' && !Array.isArray(v);
export const keysOf = (v: unknown) => (isObj(v) ? Object.keys(v) : []);
const filled = (v: unknown) => (isObj(v) ? Object.keys(v).length > 0 : Array.isArray(v) ? v.length > 0 : !!v);

export type Counts = Record<string, number>;

/** Term ratings (A1, A2, A3) and a student's records saved before the student reached the server (C).
 **/
function countCopies(held: Counts) {
  ClassCopies.classes('term-ratings').forEach(cid => {
    const all = ClassCopies.parsed<Bag>('term-ratings', cid, {});
    keysOf(all).forEach(sid => {
      keysOf(all[sid]).forEach(termId => {
        const r = (all[sid] as Bag)[termId];
        if (!isObj(r)) return;
        if (filled(r.dims)) held.A1++;
        if (!UUID.test(sid)) held.A2++;
        if (r.reportingBasis === 'ie' && !r.ieDeadline) held.A3++;
      });
    });
  });
  const records: [string, string, number][] = [
    ['goals', 'C goals', 1],
    ['reflections', 'C reflections', 1],
    ['core-self', 'C self', 2],
    ['goal-dates', 'C dates', 1],
  ];
  records.forEach(([part, label, depth]) => {
    ClassCopies.classes(part).forEach(cid => {
      const all = ClassCopies.parsed<Bag>(part, cid, {});
      keysOf(all).forEach(sid => {
        if (UUID.test(sid)) return;
        const mine = all[sid];
        const each = depth === 2 ? keysOf(mine).map(t => (mine as Bag)[t]) : [mine];
        each.forEach(group => keysOf(group).forEach(k => filled((group as Bag)[k]) && held[label]++));
      });
    });
  });
}

/** Classes' own sentence starters (J): lists, and starters whose wording the teacher's list lacks.
 **/
function countStarters(held: Counts) {
  const wording = (t: unknown) =>
    String((isObj(t) && t.text) || '')
      .trim()
      .toLowerCase();
  const teacher = ClassCopies.parsed('obs-templates', 'teacher', []);
  const seen: Record<string, boolean> = {};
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

/** Has this device made its first send of a part (shared/server-copy.js)? What it has sent is no longer only here.
 * @param part `<class>:<part>` */
const sentUp = (part: string) => !!localStorage.getItem('fv-sent-up:' + part);

/** Values only here, by how their key starts: the item they are, and what each one adds to the counts. D and G are
 * copies now (shared/storage-kinds.js), and E is sent up: each counts what this device has not sent yet. */
const ONLY_HERE_ITEMS = [
  {
    start: 'gb-assign-cal-noschool-',
    item: 'D',
    add: (v: Json, held: Counts, cid: string) =>
      sentUp(cid + ':noschool') ||
      keysOf(v).forEach(day => {
        held['D days']++;
        held['D moves'] += Array.isArray((v as Bag)[day]) ? ((v as Bag)[day] as Json[]).length : 0;
      }),
  },
  {
    start: 'gb-bank-suggest:',
    item: 'E',
    /**
     *@param rest the class, a colon, the report
     */
    add: (v: Json, held: Counts, rest: string) => {
      // Once sent up, only what is under a student with no server id is still only here.
      const sent = sentUp(rest.replace(':', ':bank:'));
      const here = (sid: string) => !sent || !UUID.test(sid);
      const by = keysOf(isObj(v) && v.by).filter(here);
      const decided = keysOf(isObj(v) && v.decided).filter(k => here(k.slice(0, k.lastIndexOf(':'))));
      if (!isObj(v) || (sent && !by.length && !decided.length)) return;
      held['E reports']++;
      by.forEach(sid => {
        const items = isObj((v.by as Bag)[sid]) ? ((v.by as Bag)[sid] as Bag).items : null;
        held['E offered'] += Array.isArray(items) ? items.length : 0;
      });
      held['E answers'] += decided.length;
    },
  },
  {
    start: 'gb_rowStatus_',
    item: 'F',
    add: (v: Json, held: Counts) => Array.isArray(v) && v.length && held['F rows']++,
  },
  {
    start: 'gb_bulkStatus_',
    item: 'F',
    add: (v: Json, held: Counts) => Array.isArray(v) && v.length && held['F columns']++,
  },
  {
    start: 'gb-quiz-written-',
    item: 'G',
    add: (v: Json, held: Counts, cid: string) =>
      keysOf(v).forEach(aid => {
        if (sentUp(cid + ':quiz-written:' + aid)) return;
        held['G quizzes']++;
        held['G cells'] += keysOf((v as Bag)[aid]).length;
      }),
  },
  {
    start: 'gb-category-draft-',
    item: 'H',
    add: (v: Json, held: Counts) => isObj(v) && held['H drafts']++,
  },
  {
    start: 'gb-core-self-held-',
    item: 'C held',
    add: (v: Json, held: Counts) =>
      keysOf(v).forEach(sid =>
        keysOf((v as Bag)[sid]).forEach(
          term => (held['C self held'] += keysOf(((v as Bag)[sid] as Bag)[term]).length),
        ),
      ),
  },
  {
    start: 'gb-goal-dates-held-',
    item: 'C held',
    add: (v: Json, held: Counts) => keysOf(v).forEach(sid => (held['C dates held'] += keysOf((v as Bag)[sid]).length)),
  },
  {
    start: 'gb-mig-bak-',
    item: 'I',
    add: (v: Json, held: Counts) => v != null && held['I backups']++,
  },
];

/** Every key in this browser's storage once: its kind, its size, and the values only here.
 **/
function countStorage(held: Counts, size: Counts) {
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (!name) continue;
    const copy = ClassCopies.partOf(name);
    // A copy is read through its doorway; anything else is read here.
    const text = (copy ? ClassCopies.get(copy.part, copy.cid || null) : localStorage.getItem(name)) || '';
    const row = storageRowOf(name);
    const kind = row ? (row.kind === 'only-here' ? 'only here' : row.kind === 'copy' ? 'copies' : 'view') : 'unknown';
    size[kind] += text.length;
    const only = ONLY_HERE_ITEMS.find(o => name.startsWith(o.start));
    if (!only) continue;
    size[only.item] += text.length;
    const largest = only.item + ' largest';
    if (largest in size) size[largest] = Math.max(size[largest], text.length);
    try {
      only.add(JSON.parse(text), held, name.slice(only.start.length));
    } catch (e) {
      /* unreadable: its size still counts */
    }
  }
}

/** What this device holds now, and the sizes, in the report's order. Reads only. */
export function deviceOnlyCounts() {
  const held: Counts = {};
  [
    'A1',
    'A2',
    'A3',
    'C goals',
    'C reflections',
    'C self',
    'C dates',
    'C self held',
    'C dates held',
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
  const size: Counts = {};
  ['C held', 'D', 'E', 'E largest', 'F', 'G', 'H', 'I', 'I largest', 'copies', 'only here', 'view', 'unknown'].forEach(
    k => (size[k] = 0),
  );
  countCopies(held);
  countStarters(held);
  countStorage(held, size);
  return { held, size };
}
