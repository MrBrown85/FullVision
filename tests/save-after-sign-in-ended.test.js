/**
 * A teacher's sign-in ends by itself while the app is open, and they go on working. What they save then is theirs: when
 * another teacher signs in next on the same device it is not sent as theirs, shown or counted, and it goes in once when
 * its own teacher is back, though the other has signed out in between. Guards saves, and who can see what: such a save
 * had no owner and went in as the next teacher's (shared/offline-queue.ts, shared/outbox-aside.ts). What is sent is read
 * at the server, with who was signed in; page loads are over one storage.
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import { _scopeLocalDataToTeacher } from '../shared/data-landing.ts';
import { _markPendingQueued } from '../shared/data-pending-ids.ts';
import { isAside } from '../shared/outbox-aside.ts';

const OUTBOX = appScript(resolve(import.meta.dirname, '../shared/offline-queue.ts'));
const [ANA, BO] = ['1', '2'].map(n => `${n.repeat(8)}-1111-4111-8111-111111111111`);
const id = n => `${String(n).repeat(8)}-4444-4444-8444-444444444444`;
const SESSION = 'sb-example-auth-token';
/** Before the sign-in ended, and after. */
const BEFORE = [['upsert_score', { p_enrollment_id: id(3), p_assessment_id: id(4), p_value: 3 }]];
const AFTER = [
  ['upsert_score', { p_enrollment_id: id(5), p_assessment_id: id(4), p_value: 2 }],
  ['create_observation', { p_course_id: id(6), p_body: 'Asked a sharp question' }],
  ['create_course', { p_name: 'Science 9' }],
];
const NAMES = ['getSupabase', 'refreshSupabaseSession', 'showSessionExpiredToast', 'v2Queue'];
const ENDED = {
  'Auth session missing!': { error: { message: 'Auth session missing!' } },
  'JWT expired': { status: 401, error: { code: 'PGRST303', message: 'JWT expired' } },
  'not authenticated': { status: 401, error: { code: 'PT401', message: 'not authenticated' } },
  Unauthorized: { status: 401, error: { message: 'Unauthorized' } },
};

let page;
/** The outbox's database, or null while it keeps to localStorage. */
let fake = null;
const settled = () => fake?.settle();
let landed;
let answer;
const real = {};

const teacher = () => JSON.parse(localStorage.getItem(SESSION) ?? 'null')?.user.id ?? null;
const signedInAs = who => localStorage.setItem(SESSION, JSON.stringify({ user: { id: who } }));

async function open() {
  page?.release();
  await settled();
  runInThisContext(OUTBOX, { filename: 'shared/offline-queue.ts' });
  page = window.v2Queue;
  page.configure({ send: (name, params, options) => _callRpcWithAuthGuard(name, params, options) });
  page.subscribe(_onOutboxEvent);
  await page.ready();
  await flush();
}
async function flush() {
  await page.flush();
  await settled();
}
/** Another page load, with this teacher signed in. */
async function signIn(who) {
  signedInAs(who);
  await open();
  _scopeLocalDataToTeacher(who); // as the page does once it knows the teacher (door/todaysWaiting.ts)
  await page.resume();
  await settled();
}
/** Sign Out, as shared/supabase.ts clears the device. */
async function signOut() {
  const keys = Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at));
  for (const key of keys) if (!isAside(key)) localStorage.removeItem(key);
  page.release();
  fake?.indexedDB.deleteDatabase('fv-outbox');
  await settled();
}
const save = saves => saves.forEach(([name, params]) => page.enqueue(name, params));
const by = (who, saves) => saves.map(([name, params]) => [who, name, expect.objectContaining(params)]);
const inAnyOrder = saves => expect.arrayContaining(saves);
/** What the page asks of the outbox, to draw over what the server sent, and for the dot and Sign Out. */
const seen = () => ({
  queued: page.stats().queued,
  failed: page.stats().deadLettered + page.deadLetter().length,
  shown: [...BEFORE, ...AFTER].flatMap(([name]) => page.queued(name)),
});
const NOTHING = { queued: 0, failed: 0, shown: [] };

const CASES = Object.keys(ENDED).flatMap(words => ['localStorage', 'IndexedDB'].map(store => [words, store]));

describe.each(CASES)('a sign-in that ended, as said by "%s", saves kept in %s', (words, store) => {
  beforeEach(async () => {
    fake = store === 'IndexedDB' ? createFakeIndexedDB() : null;
    if (fake) globalThis.indexedDB = fake.indexedDB;
    for (const name of NAMES) real[name] = globalThis[name];
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    landed = [];
    answer = null;
    globalThis.getSupabase = () => ({
      rpc: async (name, params) => {
        const who = teacher();
        if (!who || answer) return { data: null, ...(answer ?? ENDED[words]) };
        landed.push([who, name, params]);
        return { data: null, error: null, status: 200 };
      },
    });
    // The client takes the saved sign-in away once the server won't renew it.
    globalThis.refreshSupabaseSession = async () => {
      if (answer) localStorage.removeItem(SESSION);
      throw new Error('Auth session missing!');
    };
    globalThis.showSessionExpiredToast = vi.fn();
    await signIn(ANA);
  });

  afterEach(async () => {
    page.clear();
    page.release();
    page = null;
    await settled();
    fake = null;
    delete globalThis.indexedDB;
    Object.assign(globalThis, real);
  });

  /** Ana's sign-in ends as a save goes out, and she makes more. */
  async function anaGoesOn() {
    answer = ENDED[words];
    save(BEFORE);
    await flush();
    answer = null;
    save(AFTER);
    await flush();
    expect(landed).toEqual([]);
  }

  it('nothing of hers is sent, shown or counted for the next teacher, and each goes in once when she is back', async () => {
    await anaGoesOn();
    if (fake) expect(fake.dump('fv-outbox', 'q')).toHaveLength(BEFORE.length + AFTER.length);
    await signIn(BO);
    expect(landed).toEqual([]);
    expect(seen()).toEqual(NOTHING);
    const own = [['create_course', { p_name: 'Art 8' }]];
    save(own);
    await flush();
    await signIn(BO);
    expect(landed).toEqual(by(BO, own));
    expect(seen()).toEqual(NOTHING);

    landed = [];
    await signIn(ANA);
    await signIn(ANA);
    expect(landed).toHaveLength(BEFORE.length + AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, [...BEFORE, ...AFTER])));
    expect(seen()).toEqual(NOTHING);
  });

  it('a save made once it has gone asks her to sign in, though nothing is sent', async () => {
    localStorage.removeItem(SESSION);
    save(AFTER);
    await flush();
    expect(landed).toEqual([]);
    expect(globalThis.showSessionExpiredToast).toHaveBeenCalled();
    expect(page.stats()).toMatchObject({ queued: AFTER.length, signedOut: true });
  });

  it('one on its way as another teacher signs in in another tab is not sent again as theirs', async () => {
    localStorage.removeItem(SESSION);
    globalThis.refreshSupabaseSession = async () => {
      signedInAs(BO); // the renewal finds the sign-in of the other tab
      return { session: {} };
    };
    save(AFTER);
    await flush();
    expect(landed).toEqual([]);
    await signIn(ANA);
    expect(landed).toHaveLength(AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, AFTER)));
  });

  it('a new student and the score behind them wait together, and the score goes in on the student the server made', async () => {
    const [local, made] = ['s-new', id(9)];
    answer = ENDED[words];
    const { entryId } = _registerPendingCreate(id(6), 'student', local, 'create_student_and_enroll');
    page.enqueue('create_student_and_enroll', { p_course_id: id(6), p_first_name: 'Cy' }, { id: entryId });
    _markPendingQueued(entryId);
    page.enqueue(
      'upsert_score',
      { p_enrollment_id: local, p_assessment_id: id(4), p_value: 4 },
      { blockedOn: [local] },
    );
    await flush();
    await open(); // no sign-in: what she made is still hers
    answer = null;
    await signIn(BO);
    _prunePendingCreates(page);
    expect([landed, seen()]).toEqual([[], NOTHING]);
    expect(_isPendingLocalId(local)).toBe(false);
    await signOut();

    const { rpc } = globalThis.getSupabase();
    globalThis.getSupabase = () => ({
      rpc: async (name, params) => ({
        ...(await rpc(name, params)),
        ...(name === 'create_student_and_enroll' && { data: { enrollment_id: made, student_id: id(8) } }),
      }),
    });
    await signIn(ANA);
    await flush();
    expect(landed.map(([who, name, { p_enrollment_id }]) => [who, name, p_enrollment_id])).toEqual([
      [ANA, 'create_student_and_enroll', undefined],
      [ANA, 'upsert_score', made],
    ]);
  });

  it('what she makes is hers after a reload without a sign-in', async () => {
    localStorage.removeItem(SESSION);
    await open();
    save(AFTER);
    await signIn(BO);
    expect([landed, seen()]).toEqual([[], NOTHING]);
    await signIn(ANA);
    expect(landed).toHaveLength(AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, AFTER)));
  });

  it('what she makes is hers when the device has no room to note who is signed in', async () => {
    await signIn(BO);
    const { setItem } = localStorage;
    localStorage.setItem = (key, value) => {
      if (key === 'gb-owner') throw new Error('QuotaExceededError');
      return setItem.call(localStorage, key, value);
    };
    await signIn(ANA);
    localStorage.removeItem(SESSION);
    save(AFTER);
    await flush();
    localStorage.setItem = setItem;
    await signIn(BO);
    expect([landed, seen()]).toEqual([[], NOTHING]);
    await signIn(ANA);
    expect(landed).toHaveLength(AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, AFTER)));
  });

  it('hers go in once when two tabs take them back at the same moment', async () => {
    await anaGoesOn();
    await signIn(BO);
    localStorage.removeItem(SESSION);
    await open();
    const first = page;
    delete window.v2Queue; // a second tab, not a reload: the first stays
    page = null;
    await open();
    signedInAs(ANA);
    fake?.pause(); // neither has stored what it took back when the other takes it
    const both = [first, page].map(tab => tab.resume());
    expect([first, page].map(tab => tab.stats().queued)).toEqual(Array(2).fill(BEFORE.length + AFTER.length));
    fake?.resume();
    await Promise.all(both);
    await settled();
    await Promise.all([first.flush(), flush()]);
    first.release();
    await signIn(ANA);
    expect(landed).toHaveLength(BEFORE.length + AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, [...BEFORE, ...AFTER])));
    expect(seen()).toEqual(NOTHING);
  });

  it('the next teacher’s Sign Out leaves hers on the device', async () => {
    await anaGoesOn();
    await signIn(BO);
    await signOut();
    await signIn(ANA);
    expect(landed).toHaveLength(BEFORE.length + AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, [...BEFORE, ...AFTER])));
  });

  it('hers go in once when she is the next to sign in', async () => {
    await anaGoesOn();
    await signIn(ANA);
    await signIn(ANA);
    expect(landed).toHaveLength(BEFORE.length + AFTER.length);
    expect(landed).toEqual(inAnyOrder(by(ANA, [...BEFORE, ...AFTER])));
  });
});

describe('a save kept by an app from before, with nobody’s name', () => {
  const nameless = { id: id(7), owner: null, key: null, endpoint: 'create_course', payload: { p_name: 'Science 9' } };
  const keep = (more, fields = {}) => {
    const entries = [{ ...nameless, ...fields }, ...more].map(each => ({ ...each, attempts: 0 }));
    localStorage.setItem('fv-sync-queue-v1', JSON.stringify({ entries }));
  };

  beforeEach(() => {
    for (const name of NAMES) real[name] = globalThis[name];
    localStorage.clear();
    landed = [];
    globalThis.getSupabase = () => ({
      rpc: async (name, params) => {
        const who = teacher();
        if (!who) return { data: null, ...ENDED['JWT expired'] };
        landed.push([who, name, params]);
        return { data: null, error: null, status: 200 };
      },
    });
    globalThis.refreshSupabaseSession = async () => {
      throw new Error('Auth session missing!');
    };
    globalThis.showSessionExpiredToast = vi.fn();
  });
  afterEach(() => {
    page.clear();
    page.release();
    page = null;
    Object.assign(globalThis, real);
  });

  const observed = { p_course_id: id(6), p_body: 'Asked a sharp question' };
  const then = '2026-12-29T09:00:00Z';
  /** Ana's sign-in went by a timer, so nothing of hers waits before what she wrote next. */
  const keepAnas = (more = []) => {
    localStorage.setItem('gb-owner', ANA);
    keep(more, { tab: 't1', created_at: then, endpoint: 'create_observation', payload: observed });
  };
  const bosSave = (tab, created_at) => ({
    ...{ id: id(8), owner: BO, tab, created_at },
    ...{ key: 'x', endpoint: 'noop', payload: {} },
  });
  const ofNameless = name => landed.filter(([, each]) => each === name);

  it('goes in once as the one teacher this device knows, at their next sign-in', async () => {
    keepAnas();
    await signIn(ANA);
    await signIn(ANA);
    expect(landed).toEqual(by(ANA, [['create_observation', observed]]));
    expect(seen()).toEqual(NOTHING);
  });

  it.each([
    ['as the page opens', signIn],
    [
      'on the page itself, which notes them before the outbox is asked',
      async who => {
        await open();
        signedInAs(who);
        _scopeLocalDataToTeacher(who);
        page.enqueue('create_course', { p_name: 'Art 8' });
        await page.resume();
      },
    ],
  ])('waits for the last teacher here when another signs in %s', async (_where, comesIn) => {
    keepAnas();
    await comesIn(BO);
    expect(ofNameless('create_observation')).toEqual([]);
    expect(seen()).toEqual(NOTHING);
    await signIn(ANA);
    expect(ofNameless('create_observation')).toEqual(by(ANA, [['create_observation', observed]]));
  });

  it('goes in as the teacher whose save its page made before it, and as nobody else', async () => {
    const other = { id: id(8), owner: ANA, key: 'x', endpoint: 'update_student', payload: { p_id: id(3) } };
    const [tab, before] = ['t1', '2026-12-29T08:55:00Z'];
    keep([{ ...other, tab, created_at: before }], { tab, created_at: then });
    await signIn(BO);
    expect(landed).toEqual([]);
    await signIn(ANA);
    expect(landed).toEqual(inAnyOrder(by(ANA, [['create_course', nameless.payload]])));
    expect(landed).toHaveLength(2);
  });

  it.each([
    ['nothing says whose it is', () => keep([])],
    [
      'another teacher’s save waited beside it, though the last one here is known',
      () => {
        localStorage.setItem('gb-owner', ANA);
        keep([bosSave('t2', '2026-12-29T09:05:00Z')], { tab: 't1', created_at: then });
      },
    ],
    [
      'its page made the next teacher’s save after it',
      () => keep([bosSave('t1', '2026-12-29T09:05:00Z')], { tab: 't1', created_at: then }),
    ],
  ])('is sent as nobody’s, and stays on the device, when %s', async (_why, kept) => {
    kept();
    await signIn(BO);
    expect(ofNameless(nameless.endpoint)).toEqual([]);
    await signOut();
    await signIn(ANA);
    expect(ofNameless(nameless.endpoint)).toEqual([]);
    expect(seen()).toEqual(NOTHING);
    expect(JSON.stringify(localStorage._store ?? { ...localStorage })).toContain('Science 9');
  });
});
