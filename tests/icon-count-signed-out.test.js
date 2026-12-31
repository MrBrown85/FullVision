/**
 * Who can see what: how much work waits for a teacher shows on the app's icon to anyone holding the device, so it goes when
 * they sign out, and when the server has ended their sign-in (data-api/account.ts, data-api/signIn.ts: the live app). Nothing may
 * put it back: not a count begun before, not the page being hidden, not a push asked for before the switch.
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { signOut } from '../data-api/account.ts';
import { noteChoice } from '../data-api/changes.ts';
import { keepHere } from '../data-api/device.ts';
import { countEveryClass } from '../data-api/iconCount.ts';
import { openFullVision } from '../data-api/open.ts';
import { standFor } from '../data-api/session.ts';
import { whoIsIn } from '../data-api/signIn.ts';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({
  browserStore: async () => memoryStore('dev'),
  forgetAccount: async () => undefined,
  forgetClasses: async () => undefined,
}));

/** One student, with one piece handed in and no grade: 1 To Grade. */
const CLASS = {
  things: [
    {
      thing: 'class',
      id: 'art',
      fields: { name: 'Art', timeZone: 'America/Vancouver', studentPage: true, sendWork: true },
    },
    { thing: 'person', id: 'p1', fields: { firstName: 'Ana', lastName: 'Made' } },
    { thing: 'student', id: 's1', fields: { person: 'p1', position: 0 } },
    {
      thing: 'assessment',
      id: 'a1',
      fields: { title: 'Essay', scoring: 'levels', assigned: '2026-10-01', takes: ['photos'] },
    },
    {
      ...{ thing: 'handin', id: 'h1', madeAt: '2026-10-02T18:00:00.000Z' },
      fields: { student: 's1', work: 'a1', version: 1, isByStudent: true },
    },
    { thing: 'file', id: 'f1', fields: { handin: 'h1', kind: 'page', position: 0 } },
  ],
};

let icon, hide, subscription;
beforeEach(() => {
  icon = null;
  subscription = { unsubscribe: vi.fn(async () => true) };
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.stubGlobal('PushManager', class {});
  Object.assign(navigator, {
    setAppBadge: async count => void (icon = count),
    clearAppBadge: async () => void (icon = null),
    serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => subscription } }) },
  });
  document.addEventListener = (name, hear) => void (name === 'visibilitychange' && (hide = hear));
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => ['art'],
    classOf: id => (id === 'art' ? CLASS : id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
});

it('a sign-in the server has ended leaves no number', async () => {
  icon = 4; // from before
  vi.stubGlobal('getSupabase', () => ({
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  }));
  await whoIsIn().catch(() => undefined);
  expect(icon).toBe(null);
});

it('signing out takes the number off the icon, and nothing puts it back', async () => {
  vi.stubGlobal('signOut', async () => undefined);
  vi.stubGlobal('indexedDB', createFakeIndexedDB().indexedDB);
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  keepHere('fv-app-badge', '1');
  await openFullVision();
  await countEveryClass();
  expect(icon).toBe(1);

  noteChoice(); // something changes: it is counted again in a moment
  await new Promise(resolve => setTimeout(resolve));
  expect(await signOut(false)).toBe(null);
  expect(icon).toBe(null);
  expect(subscription.unsubscribe).toHaveBeenCalled();

  document.visibilityState = 'hidden'; // the app goes into the background
  hide();
  await new Promise(resolve => setTimeout(resolve, 1600));
  expect(icon).toBe(null);
});
