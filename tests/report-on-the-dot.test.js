/**
 * A save: a problem report written with no internet is kept on this device and goes later, and until it has gone the sync
 * dot may not say "All changes saved" (door/saving.ts, the live app). It waits in today's queue, which the new layer
 * doesn't count (data-api/report.ts).
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { onChange } from '../door/changes.ts';
import { openFullVision } from '../door/open.ts';
import { countWaiting, readSaving } from '../door/saving.ts';
import { standFor } from '../door/session.ts';
import { sendReport } from '../data-api/report.ts';
import { v2Queue } from '../shared/offline-queue.ts';

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({ browserStore: async () => memoryStore('computer') }));

let isOnline, had;
beforeEach(async () => {
  isOnline = true;
  had = [];
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
  vi.stubGlobal('getSupabase', () => ({
    rpc: async (name, asks) => {
      if (!isOnline) throw new TypeError('Failed to fetch');
      had.push([name, asks.p_message]);
      return { data: 'ok', error: null, status: 200 };
    },
  }));
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => [],
    classOf: id => (id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
  await openFullVision();
});

it('a report that waits is on the dot until the server has it', async () => {
  let dot = readSaving().words;
  onChange(({ saving }) => saving && (dot = readSaving().words));
  expect(dot).toBe('All changes saved');
  isOnline = false;
  const message = `The picture is sideways ${Math.random()}`;
  expect(await sendReport({ page: 'Grader', message, browser: '', appVersion: '' })).toBe(false);
  expect(dot).toBe('Offline — changes are saved on this device');
  expect(countWaiting()).toBe(0); // signing out counts it with the rest of today's queue, once (door/account.ts)
  isOnline = true;
  await v2Queue.flush();
  await vi.waitFor(() => expect(had).toEqual([['submit_support_report', message]]));
  await vi.waitFor(() => expect(dot).toBe('All changes saved'));
});
