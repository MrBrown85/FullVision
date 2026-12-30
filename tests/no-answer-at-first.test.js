/**
 * A mark waits, and the server gives no answer from the moment FullVision opens: it is tried again at longer and longer
 * waits, never over and over (S13's other half). The door's own files, on a pretend server.
 */
import './setup.js';
import { expect, it, vi } from 'vitest';
import { memoryStore } from '../layer/memory-store.ts';
it('with no answer from the first, a mark that waits is not tried over and over', async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const [session, parts, sending] = await Promise.all(
    ['session', 'parts', 'sending'].map(n => import(`../door/${n}.ts`)),
  );
  let asked = 0;
  session.standFor({
    teacher: 'teacher',
    ask: async () => {
      asked++;
      throw new Error('Failed to fetch');
    },
  });
  const layer = parts.putTogether({
    teacher: 'teacher',
    server: session.server,
    store: memoryStore('made-up'),
    door: session.files,
    changed: sending.sendSoon,
  });
  parts.openFor({ ...layer, classes: { read: () => [], refresh: async () => {} } });
  await layer.changes.open('good');
  layer.changes.add('good', [{ student: 'ada', work: 'lab', part: 'comment', put: 'Seen' }]);
  sending.startSending();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(asked).toBeLessThan(12);
  sending.stopSending();
  vi.useRealTimers();
});
