/**
 * A rubric's Grade Individually default, slice G6 (docs/plans/graded-for-plan.md; criterion.grade_individually,
 * migrations/2026120207_rubric_grade_individually.sql). The data layer: the loader, the payload and signature, the
 * upsert_rubric wire, the outbox and rekeying, backup and restore, copies to this class and to others, and a linked
 * edit. Then the tick in the Rubric Bank's editor window, which saves with the rubric and changes no piece.
 * What a piece takes from the default is in tests/assign-form-each-default.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { settle } from './helpers/fake-supabase.js';
import { U, seedClass, clearClass, click, openAssignments, closePages } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!window.v2Queue)
  runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
    filename: 'shared/offline-queue.js',
  });

const CID = U(1);
const R1 = U(71);
const K1 = U(72);
const K2 = U(73);
const LAB = U(33);

const rubric = () => ({
  id: R1,
  name: 'Lab',
  style: 'standard',
  criteria: [
    { id: K1, name: 'Notes', levels: { 3: 'x' }, gradeIndividually: true },
    { id: K2, name: 'Model', levels: { 3: 'y' } },
  ],
});

function recordingClient() {
  const calls = [];
  return {
    calls,
    rpc(name, payload) {
      calls.push({ name, payload: payload || {} });
      return Promise.resolve({ data: null, error: null });
    },
  };
}

let originalGetSupabase;
let originalUseSupabase;
beforeEach(() => {
  originalGetSupabase = getSupabase;
  originalUseSupabase = _useSupabase;
  localStorage.clear();
});
afterEach(() => {
  globalThis.getSupabase = originalGetSupabase;
  _useSupabase = originalUseSupabase;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  window.v2Queue.clear();
});

describe('the default on the wire', () => {
  it('the loader keeps it only when ticked', () => {
    const out = _canonicalRubricRowsToCache(
      [{ id: R1, name: 'Lab', style: 'standard' }],
      [
        { id: K1, rubric_id: R1, name: 'Notes', display_order: 0, grade_individually: true },
        { id: K2, rubric_id: R1, name: 'Model', display_order: 1, grade_individually: false },
        { id: U(74), rubric_id: R1, name: 'Old', display_order: 2 },
      ],
      [],
      [],
      [],
    );
    expect(out[0].criteria.map(c => c.gradeIndividually)).toEqual([true, undefined, undefined]);
  });

  it('the payload always says it, and a change to it is a change to save', () => {
    expect(_rubricCriteriaPayload(rubric()).map(c => c.gradeIndividually)).toEqual([true, false]);
    const off = rubric();
    delete off.criteria[0].gradeIndividually;
    expect(_rubricSignature(off)).not.toBe(_rubricSignature(rubric()));
    expect(_rubricsContentSignature([off])).not.toBe(_rubricsContentSignature([rubric()]));
  });

  it('upsertRubric sends grade_individually when it is given, and leaves it out when it is not', async () => {
    _useSupabase = true;
    const client = recordingClient();
    globalThis.getSupabase = () => client;
    await window.v2.upsertRubric({ id: R1, courseId: CID, name: 'Lab', criteria: _rubricCriteriaPayload(rubric()) });
    let call = client.calls[client.calls.length - 1];
    expect(call.name).toBe('upsert_rubric');
    expect(call.payload.p_criteria.map(c => c.grade_individually)).toEqual([true, false]);
    expect(call.payload.p_idempotency_key).toBeTruthy();
    // An older caller that does not name it: the server keeps what it holds (coalesce).
    const bare = _rubricCriteriaPayload(rubric()).map(({ gradeIndividually, ...rest }) => rest);
    await window.v2.upsertRubric({ id: R1, courseId: CID, name: 'Lab', criteria: bare });
    call = client.calls[client.calls.length - 1];
    expect('grade_individually' in call.payload.p_criteria[0]).toBe(false);
  });

  it('the fallback loader selects the column', async () => {
    const selects = [];
    const from = table => {
      const q = {
        select(cols) {
          selects.push({ table, cols });
          return q;
        },
        eq: () => q,
        in: () => q,
        then: (res, rej) =>
          Promise.resolve({ data: table === 'rubric' ? [{ id: R1 }] : [], error: null }).then(res, rej),
      };
      return q;
    };
    globalThis.getSupabase = () => ({ from, rpc: () => Promise.resolve({ data: null, error: null }) });
    await _loadCanonicalRubrics(CID);
    const crit = selects.find(s => s.table === 'criterion');
    expect(crit.cols.split(',')).toContain('grade_individually');
  });

  it('offline, the queued save carries it; back online, the new ids land and it stays', async () => {
    delete _cache.rubrics[CID];
    _rubricSaveQueue = {};
    _useSupabase = true;
    const RID = U(81);
    const C1 = U(82);
    const C2 = U(83);
    const sent = [];
    const tables = {
      rubric: [{ id: RID, course_id: CID, name: 'Lab', created_at: '2026-12-02T12:00:00Z' }],
      criterion: [C1, C2].map((id, i) => ({
        id,
        rubric_id: RID,
        name: i ? 'Model' : 'Notes',
        weight: 1,
        display_order: i,
        grade_individually: !i,
      })),
    };
    const query = table => {
      const filters = [];
      const q = {
        select: () => q,
        eq: (col, v) => (filters.push(r => r[col] === v), q),
        in: (col, vs) => (filters.push(r => vs.includes(r[col])), q),
        then: (res, rej) =>
          Promise.resolve({
            data: structuredClone((tables[table] || []).filter(r => filters.every(f => f(r)))),
            error: null,
          }).then(res, rej),
      };
      return q;
    };
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        sent.push({ name, payload });
        return Promise.resolve({ data: name === 'upsert_rubric' ? RID : null, error: null });
      },
      from: query,
    });
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const held = {
      id: 'c-g6-rubric',
      name: 'Lab',
      criteria: [
        { id: 'c-g6-crit-1', name: 'Notes', tagIds: [], levels: {}, weight: 1, gradeIndividually: true },
        { id: 'c-g6-crit-2', name: 'Model', tagIds: [], levels: {}, weight: 1 },
      ],
    };
    let done = null;
    saveRubrics(CID, [held]).then(r => (done = r));
    await settle(50);
    const queued = window.v2Queue.queued('upsert_rubric');
    expect(queued).toHaveLength(1);
    expect(queued[0].payload.p_criteria.map(c => c.grade_individually)).toEqual([true, false]);
    expect(sent).toHaveLength(0);

    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    window.v2Queue.flush();
    for (let i = 0; i < 20 && !done; i++) await settle(100);
    expect(sent.find(c => c.name === 'upsert_rubric').payload.p_criteria[0].grade_individually).toBe(true);
    expect(held.criteria.map(c => c.id)).toEqual([C1, C2]);
    expect(getRubricById(CID, RID).criteria.map(c => !!c.gradeIndividually)).toEqual([true, false]);
  });
});

describe('copies, backup and restore', () => {
  beforeEach(() =>
    seedClass(CID, {
      students: [],
      rubrics: [rubric()],
      assessments: [],
    }),
  );
  afterEach(() => clearClass(CID));

  it('Duplicate in the Rubric Bank and a copy to another class carry it, with new ids', () => {
    const dup = RubricBank.duplicate(CID, R1);
    expect(dup.criteria.map(c => !!c.gradeIndividually)).toEqual([true, false]);
    expect(dup.criteria[0].id).not.toBe(K1);
    const clone = RubricLibrary.cloneRubric(CID, U(2), getRubricById(CID, R1));
    expect(clone.criteria.map(c => !!c.gradeIndividually)).toEqual([true, false]);
  });

  it('a linked edit carries a changed default to a copy that still had the original’s, and names it', () => {
    const before = structuredClone(getRubricById(CID, R1));
    const copy = RubricLibrary.cloneRubric(CID, U(2), before);
    const after = structuredClone(before);
    delete after.criteria[0].gradeIndividually;
    after.criteria[1].gradeIndividually = true;
    const plan = RubricLibrary.planLinkedEdit(CID, before, after, U(2), copy);
    expect(plan.changed).toBe(true);
    expect(plan.lines).toEqual(['Grade Individually on “Notes” → Off', 'Grade Individually on “Model” → On']);
    expect(plan.next.criteria.map(c => !!c.gradeIndividually)).toEqual([false, true]);
    // The copy's teacher changed it there: that copy keeps its own, and the plan says so.
    const theirs = structuredClone(copy);
    theirs.criteria[1].gradeIndividually = true;
    const kept = RubricLibrary.planLinkedEdit(CID, before, after, U(2), theirs);
    expect(kept.skipped).toContain('the Grade Individually tick of “Model”');
    expect(RubricLibrary.planLinkedEdit(CID, before, structuredClone(before), U(2), copy).changed).toBe(false);
  });

  it('a backup carries it to the restore payload, and a Demo Mode restore keeps it in the cache', () => {
    const plan = FVBackupRestore.planRestore(
      { course: CID, rubrics: [rubric()] },
      {
        makeId: (
          n => () =>
            'd1000000-0000-4000-8000-' + String(++n).padStart(12, '0')
        )(0),
      },
    );
    expect(plan.payload.criteria[0].grade_individually).toBe(true);
    expect('grade_individually' in plan.payload.criteria[1]).toBe(false);
    expect(plan.cache.rubrics[0].criteria.map(c => !!c.gradeIndividually)).toEqual([true, false]);
  });
});

describe('the tick in the Rubric Bank’s editor window', () => {
  const settled = () => new Promise(r => setTimeout(r, 10));
  const card = () => document.querySelector('.af-ge-card');
  const ticks = () => [...card().querySelectorAll('.af-each[data-each-default]')];
  let wasDemo;
  const seed = () =>
    seedClass(CID, {
      students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
      rubrics: [rubric()],
      assessments: [
        {
          id: LAB,
          title: 'Lab',
          rubricId: R1,
          tagIds: [],
          date: '2026-10-12',
          type: 'summative',
          collaboration: 'group',
          groups: [[U(11)]],
          eachStudent: [K2],
        },
      ],
    });
  async function editRubric() {
    openAssignments(seed, CID, {});
    await settled();
    const b = document.createElement('button');
    b.dataset.action = 'editRubricUI';
    b.dataset.rid = R1;
    document.body.appendChild(b);
    click(b);
    await settled();
  }
  beforeEach(() => {
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
  });
  afterEach(async () => {
    await settled();
    closePages();
    clearClass(CID);
    window.isDemoMode = wasDemo;
  });

  it('shows on every criterion, with the rubric’s default and its hint, and no piece’s tick', async () => {
    await editRubric();
    expect(ticks().map(t => t.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(ticks()[0].textContent).toContain('Grade Individually');
    expect(ticks()[0].getAttribute('aria-label')).toBe('Grade Individually: Notes');
    expect(ticks()[0].getAttribute('title')).toBe('Used when this rubric is on pair or group work.');
    expect(card().querySelectorAll('[data-each-row]')).toHaveLength(0);
  });

  it('a press changes the draft; Save keeps it on the rubric, and no piece or score changes', async () => {
    await editRubric();
    const scores = JSON.stringify(getScores(CID));
    // The page's click goes to AssignFormEach.pressDefault (its listener is checked in the e2e spec).
    AssignFormEach.pressDefault(ticks()[0]);
    AssignFormEach.pressDefault(ticks()[1]);
    expect(ticks().map(t => t.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(getRubricById(CID, R1).criteria[0].gradeIndividually).toBe(true);
    click(card().querySelector('[data-action="geSave"]'));
    await settled();
    expect(getRubricById(CID, R1).criteria.map(c => !!c.gradeIndividually)).toEqual([false, true]);
    expect(getAssessments(CID).find(a => a.id === LAB).eachStudent).toEqual([K2]);
    expect(JSON.stringify(getScores(CID))).toBe(scores);
  });
});
