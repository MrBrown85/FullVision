/**
 * Who can see what: nothing a visitor does in Demo Mode leaves their browser. On the live
 * layer, whose Demo Mode is a server of its own in the page (data-api/demo.ts). The old app's was
 * tests/demo-mode-no-server-calls.test.js.
 */
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { doorReady } from './helpers/class-on-door.js';
import { useLive } from './helpers/live-start.js';

/** What a visitor does, kept in memory: Node has no IndexedDB. */
function memoryLog() {
  const [entries, files] = [[], new Map()];
  return {
    opened: Date.now(),
    shelf: { get: async name => files.get(name), put: async (name, data) => void files.set(name, data) },
    after: async number => entries.slice(number).map((entry, at) => [number + at + 1, entry]),
    add: async entry => entries.push(structuredClone(entry)),
    alone: act => act(),
  };
}

let app;
beforeAll(async () => {
  useLive('bulletinFiles', 'ids');
  vi.doMock(resolve('layer/demo/log.ts'), () => ({
    openDemoLog: async () => memoryLog(),
    forgetDemoLog: async () => undefined,
  }));
  app = {
    ...(await import('../data-api/bulletinPosts.ts')),
    ...(await import('../data-api/cards.ts')),
    ...(await import('../data-api/marking.ts')),
    ...(await import('../data-api/newClass.ts')),
    ...(await import('../data-api/observations.ts')),
    ...(await import('../data-api/pageMarks.ts')),
    ...(await import('../data-api/pageSwitches.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/sending.ts')),
  };
  await doorReady();
});

/** Every way out of the page, and what went by it. */
let left;
beforeEach(() => {
  left = [];
  const out =
    way =>
    (...what) => {
      left.push(`${way}: ${String(what[0]?.url ?? what[0])}`);
      return Promise.reject(new TypeError('Nothing may leave Demo Mode'));
    };
  const client = path =>
    new Proxy(() => undefined, {
      get: (_, name) => (name === 'then' ? undefined : client(`${path}.${String(name)}`)),
      apply: () => out('Supabase')(path),
    });
  vi.stubGlobal('fetch', out('fetch'));
  vi.stubGlobal('getSupabase', () => client('client'));
  vi.stubGlobal('XMLHttpRequest', class { open = out('XMLHttpRequest'); send = () => undefined; }); // prettier-ignore
  vi.stubGlobal('WebSocket', class { constructor(to) { out('WebSocket')(to).catch(() => undefined); } }); // prettier-ignore
  navigator.sendBeacon = out('sendBeacon');
});
afterEach(() => vi.unstubAllGlobals());

const CLASS = 'sci8';
const lab = { classId: CLASS, studentId: 'st1', assessmentId: 'sci8a1' };

const PAGE = 'demo-sub-st1-sci8a1-p1';
const kinds = (thing, classId = CLASS) => app.layer().things.list(classId, thing);

/** What a visitor does, and what then shows that it was done. */
const DONE = {
  'grades a rubric row': async () => {
    app.giveRowLevel(lab, 'crit_sci8_lab_data', { level: 1, plusMinus: 0 });
    return () => expect(app.readMarked(CLASS, 'st1', 'sci8a1').keys['crit_sci8_lab_data']).toBe(1);
  },
  'returns the grade': async () => {
    app.giveRowLevel(lab, 'crit_sci8_lab_data', { level: 2, plusMinus: 0 });
    expect(app.returnGrades(CLASS, 'sci8a1', ['st1'])).toBe(true);
    return () => expect(app.readReturnState(CLASS, 'st1', 'sci8a1').stands).toBe('returned');
  },
  'marks up a page handed in': async () => {
    const tick = { id: 'tick', type: 'tick', color: 'red', at: { x: 0.5, y: 0.5 } };
    expect(await app.openPage(CLASS, PAGE).save([tick])).toMatchObject({ result: 'saved' });
    return () => expect(app.readPageMarks(CLASS, PAGE)).toMatchObject([{ type: 'tick' }]);
  },
  'writes an observation': async () => {
    const about = { type: 'strength', context: null, tagIds: [], starterId: null, assessmentId: null, mapLineId: null };
    expect(app.addObservation(CLASS, { ...about, studentId: 'st1', text: 'Helped a partner' })).toBe('added');
    return () => expect(kinds('observation').filter(({ words }) => words === 'Helped a partner')).toHaveLength(1);
  },
  'posts a bulletin': async () => {
    const plain = { hasLink: false, link: '', linkName: '', until: '', workId: null, reactionsOn: false };
    expect(await app.postBulletin(CLASS, { ...plain, kind: 'announcement', text: 'Bring goggles' }, [])).toMatchObject({ isDone: true }); // prettier-ignore
    return () => expect(kinds('bulletin').filter(({ words }) => words === 'Bring goggles')).toHaveLength(1);
  },
  'turns the Student Page off': async () => {
    expect(await app.changePage(CLASS, { isOn: false })).toBe(true);
    return () => expect(app.readPageSwitches(CLASS).isOn).toBe(false);
  },
  'makes students’ cards': async () => {
    const [card] = await app.makeCards(CLASS, [{ studentId: 'st1', replaces: null }], () => true);
    app.markPrinted(CLASS, [card]);
    return async () => expect(await app.readCards(CLASS)).toMatchObject([{ id: card.id, studentId: 'st1' }]);
  },
  'makes a class': async () => {
    const plain = { block: '', grade: '9', style: 'proficiency', method: 'average', newer: 65, terms: [], courses: [], skipped: [] }; // prettier-ignore
    const { classId } = await app.createClass({ ...plain, name: 'Science 9' });
    return () => expect(app.layer().things.read(classId, 'class', classId)).toMatchObject({ name: 'Science 9' });
  },
};

it.each(Object.entries(DONE))(
  'a visitor %s: it is done, nothing waits, and nothing leaves their browser',
  async (_what, act) => {
    expect(await app.openDemo()).toBe(CLASS);
    const isShown = await act();
    await app.sendNow();
    await isShown();
    expect(app.layer().changes.saving()).toMatchObject({ waiting: 0 });
    expect(left).toEqual([]);
  },
);
