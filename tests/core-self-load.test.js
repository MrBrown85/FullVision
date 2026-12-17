/**
 * Goal dates and self-assessments come with every class load (the server move, step 1, item C).
 *
 * The class download does not carry them: each has its own small read. Before, the reads ran beside the older load
 * only, wrote over this device's copy whatever was being typed, and were the only way a device lost an entry the
 * server lacked. Now they are part of every load that reached the server (a full download or "not modified"),
 * finish before the load's snapshot is cleared, keep an edit made meanwhile, and wait while a save is unsent. The
 * first answer for a class moves what this device holds and the server lacks to a set-aside key: shown nowhere,
 * never sent, counted, not deleted.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { deviceOnlyCounts } from '../shared/device-only-held.ts';
import { CID, ENR, SEC, forgetMemory, openClass, signIn } from './helpers/signed-in-class.js';

const ENR2 = 'e0000000-0000-4000-8000-000000000101';
const SEC2 = 'e0000000-0000-4000-8000-000000000701';
const OLD = 'sLOCALOLD'; // a student's id from before the server gave one: nothing says whose it was
const READS = ['list_course_goal_dates', 'list_course_core_self_assessments'];
const heldSelf = () => JSON.parse(localStorage.getItem('gb-core-self-held-' + CID));
const heldDates = () => JSON.parse(localStorage.getItem('gb-goal-dates-held-' + CID));
const copyOf = part => JSON.parse(localStorage.getItem('gb-' + part + '-' + CID));
const reads = () => READS.map(name => s.callsTo(name).length);
async function until(test) {
  for (let i = 0; i < 200 && !test(); i++) await new Promise(r => setTimeout(r, 25));
  expect(test()).toBe(true);
}

let s;
let quiet;
beforeEach(() => {
  quiet = _REFRESH_QUIET_MS;
  _REFRESH_QUIET_MS = 0;
  s = signIn();
});
afterEach(() => {
  _REFRESH_QUIET_MS = quiet;
  s.signOut();
});

describe('the two reads are part of a class load', () => {
  it('after a full download, and after "not modified": a quiet class still gets a new self-assessment', async () => {
    s.server.coreSelf = { [ENR]: { T1: { CT: { level: 3, text: 'I can explain', date: '2026-12-01T17:00:00Z' } } } };
    s.server.goalDates = { [ENR]: { [SEC]: '2026-12-01T17:00:00Z' } };
    await initData(CID);
    await settle();
    expect(s.callsTo('get_class_bundle').map(p => p.p_if_version)).toEqual([null]);
    expect(reads()).toEqual([1, 1]);
    expect(getCoreSelf(CID)[ENR].T1.CT.level).toBe(3);
    expect(getGoalDates(CID)).toEqual(s.server.goalDates);

    // A student answers a questionnaire, or another device saves one; the page is opened again.
    s.server.coreSelf[ENR].T1.COM = { level: 4, text: 'I listen', date: '2026-12-16T17:00:00Z' };
    forgetMemory();
    s.fake.calls.length = 0;
    await initData(CID);
    await until(() => reads().join() === '1,1');
    await settle();
    // The class itself had not changed.
    expect(s.callsTo('get_class_bundle').map(p => p.p_if_version)).toEqual([1]);
    expect(getCoreSelf(CID)[ENR].T1.COM.level).toBe(4);
    expect(copyOf('core-self')[ENR].T1.COM.text).toBe('I listen');
    // The class's version did not move, so the refresh is told to redraw the page for this.
    expect(_refreshState[CID].records).toBe(true);

    // Checked again with nothing new anywhere: no redraw is asked for.
    s.fake.calls.length = 0;
    await _handleExternalCourseUpdate(CID, 'gradebook');
    expect(reads()).toEqual([1, 1]);
    expect(_refreshState[CID].records).toBe(false);
  });

  it('a read that fails leaves this device’s copy as it is, and sets nothing aside', async () => {
    ClassCopies.set('core-self', CID, JSON.stringify({ [ENR]: { T1: { CT: { level: 2 } } } }));
    s.fake.on('list_course_core_self_assessments', () => ({ data: null, error: { message: 'network' } }));
    await openClass(s.fake);
    expect(getCoreSelf(CID)).toEqual({ [ENR]: { T1: { CT: { level: 2 } } } });
    expect(localStorage.getItem('gb-core-self-held-' + CID)).toBeNull();
  });

  it('an edit made while a read is in the air is kept: the read ends before the load does', async () => {
    let answer;
    const stale = { [ENR]: { T1: { CT: { level: 1, text: 'Before', date: '2026-12-01T17:00:00Z' } } } };
    s.server.coreSelf = stale;
    s.fake.on('list_course_core_self_assessments', () => new Promise(resolve => (answer = resolve)));
    s.fake.on('upsert_core_self_assessment', () => ({ data: 'c1', error: null }));
    const load = initData(CID);
    await until(() => !!answer);
    // The load has not finished: it is waiting for this read.
    let done = false;
    load.then(() => (done = true));
    await settle();
    expect(done).toBe(false);

    saveCoreSelfAssessment(CID, ENR, 'T1', 'CT', { level: 4, text: 'Typed during the load' });
    await settle();
    expect(window.v2Queue.stats().queued).toBe(0); // sent and answered: only the load's own rule protects it now
    s.fake.on('list_course_core_self_assessments', () => ({
      data: { [ENR]: { T1: { CT: { level: 4, text: 'Typed during the load', date: '2026-12-16T17:00:00Z' } } } },
      error: null,
    }));
    answer({ data: stale, error: null });
    await load;
    expect(getCoreSelf(CID)[ENR].T1.CT.text).toBe('Typed during the load');
    // And the load runs once more for what it skipped, which brings the server's copy of the edit.
    await until(() => s.callsTo('list_course_core_self_assessments').length >= 2);
    await settle();
    expect(getCoreSelf(CID)[ENR].T1.CT).toMatchObject({ level: 4, text: 'Typed during the load' });
    expect(copyOf('core-self')[ENR].T1.CT.level).toBe(4);
  });

  it('while a save is unsent the copy is not replaced; the load runs again once it is sent', async () => {
    await openClass(s.fake);
    s.fake.failNext('upsert_core_self_assessment', 1);
    saveCoreSelfAssessment(CID, ENR, 'T1', 'PS', { level: 3, text: 'Not on the server yet' });
    await settle();
    expect(window.v2Queue.stats().queued).toBe(1);

    await StudentRecordsSync.reads(CID);
    expect(reads()).toEqual([1, 1]);
    expect(getCoreSelf(CID)[ENR].T1.PS.text).toBe('Not on the server yet');
    expect(copyOf('core-self')[ENR].T1.PS.level).toBe(3);

    s.server.coreSelf = {
      [ENR]: { T1: { PS: { level: 3, text: 'Not on the server yet', date: '2026-12-16T17:00:00Z' } } },
    };
    await s.sendAll();
    await until(() => reads().join() === '2,2');
    await settle();
    expect(getCoreSelf(CID)).toEqual(s.server.coreSelf);
  });
});

describe('the first answer for a class sets aside what the server lacks', () => {
  const mine = () => ({
    [ENR]: { T1: { CT: { level: 3, text: 'Mine' }, COM: { level: 2 } } },
    [ENR2]: { T2: { PS: { level: 4 } } },
    [OLD]: { T1: { CT: { level: 1 }, PS: { level: 2 } } },
  });
  const myDates = () => ({ [ENR]: { [SEC]: '2026-11-01', [SEC2]: '2026-11-02' }, [OLD]: { [SEC]: '2026-11-03' } });
  beforeEach(() => {
    ClassCopies.set('core-self', CID, JSON.stringify(mine()));
    ClassCopies.set('goal-dates', CID, JSON.stringify(myDates()));
    s.server.coreSelf = { [ENR]: { T1: { CT: { level: 3, text: 'The server’s', date: '2026-12-01T17:00:00Z' } } } };
    s.server.goalDates = { [ENR]: { [SEC]: '2026-12-01T17:00:00Z' } };
  });

  it('under a server id or an old local one: moved, counted, not shown, not sent, not deleted', async () => {
    await initData(CID);
    await settle();
    expect(heldSelf()).toEqual({
      [ENR]: { T1: { COM: { level: 2 } } },
      [ENR2]: { T2: { PS: { level: 4 } } },
      [OLD]: { T1: { CT: { level: 1 }, PS: { level: 2 } } },
    });
    expect(heldDates()).toEqual({ [ENR]: { [SEC2]: '2026-11-02' }, [OLD]: { [SEC]: '2026-11-03' } });
    // What the page shows is the server's.
    expect(getCoreSelf(CID)).toEqual(s.server.coreSelf);
    expect(getGoalDates(CID)).toEqual(s.server.goalDates);
    expect(copyOf('core-self')).toEqual(s.server.coreSelf);
    // Counted each day, by number only.
    const { held, size } = deviceOnlyCounts();
    expect([held['C self held'], held['C dates held']]).toEqual([4, 2]);
    expect(size['C held']).toBeGreaterThan(0);
    // Nothing was sent for them.
    expect(s.fake.calls.filter(c => /^(upsert|save)_/.test(c.name))).toEqual([]);
    // Every entry this device had is in the copy (where the server has that entry) or set aside.
    const left = JSON.stringify([copyOf('core-self'), heldSelf(), copyOf('goal-dates'), heldDates()]);
    [ENR, ENR2, OLD, SEC2].forEach(id => expect(left).toContain(id));
  });

  it('once: a later answer that lacks more moves nothing, and the first set-aside is not written over', async () => {
    await initData(CID);
    await settle();
    const first = localStorage.getItem('gb-core-self-held-' + CID);
    const firstDates = localStorage.getItem('gb-goal-dates-held-' + CID);
    // The entry was cleared on another device: the server's answer no longer has it.
    s.server.coreSelf = {};
    s.server.goalDates = {};
    await StudentRecordsSync.reads(CID);
    expect(getCoreSelf(CID)).toEqual({});
    expect(localStorage.getItem('gb-core-self-held-' + CID)).toBe(first);
    expect(localStorage.getItem('gb-goal-dates-held-' + CID)).toBe(firstDates);
  });

  it('a device that holds nothing the server lacks sets aside nothing, and notes that it looked', async () => {
    ClassCopies.set('core-self', CID, JSON.stringify(s.server.coreSelf));
    ClassCopies.set('goal-dates', CID, JSON.stringify(s.server.goalDates));
    await initData(CID);
    await settle();
    expect(heldSelf()).toEqual({});
    expect(heldDates()).toEqual({});
    expect(deviceOnlyCounts().held['C self held']).toBe(0);
  });
});

describe('saving one', () => {
  it('another tab hears a self-assessment save and a goal’s date', async () => {
    await openClass(s.fake);
    // _saveCourseField tells the other tabs; writing the cache and the copy by hand, as before, did not.
    _initCrossTab();
    const otherTab = new BroadcastChannel('td-data-sync');
    const heard = [];
    otherTab.onmessage = event => heard.push([event.data.type, event.data.cid, event.data.field]);
    try {
      saveCoreSelfAssessment(CID, ENR, 'T1', 'CT', { level: 3 });
      setGoalDate(CID, ENR, SEC, '2026-12-16T17:00:00.000Z');
      await settle();
      expect(heard).toEqual([
        ['data-changed', CID, 'coreSelf'],
        ['data-changed', CID, 'goalDates'],
      ]);
    } finally {
      otherTab.close();
    }
  });
});
