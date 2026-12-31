/**
 * Which class the phone is on, with a class picked in Split a Scan that doesn't come (the live app's layer). The screen stays
 * on the class before, and so does the phone: what a teacher adds next, a follow-up or a recording, goes by the class that is
 * open (data-api/open.ts), so that one has to be the class before too.
 */
import { parseHTML } from 'linkedom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  await import('./setup-mobile.js');
  app = {
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../teacher-mobile/split-scan.ts')),
  };
});

let server;
let ids;
let closed;
beforeEach(async () => {
  const { window, document } = parseHTML('<!DOCTYPE html><html><body></body></html>');
  vi.stubGlobal('document', document);
  vi.stubGlobal('Event', window.Event);
  vi.stubGlobal('requestAnimationFrame', run => setTimeout(run));
  vi.stubGlobal('reportError', error => {
    throw error;
  });
  ids = ['first', 'other'].map(name => `${name}-${expect.getState().currentTestName.length}`);
  const live = await startLive(ids.map(id => ({ id, fields: { name: id, grade: '8' }, things: [] })));
  ({ server } = live);
  await live.started;
  await app.openClass(ids[0]);
  closed = vi.fn();
  app.MSplitScan.configure({ onClass: vi.fn(), onClose: closed });
  app.MSplitScan.open(ids[0], '');
});
afterEach(() => {
  app.MSplitScan.close(true);
  vi.unstubAllGlobals();
});

const pick = id => {
  const button = document.querySelector(`[data-ss="class"][data-cid="${id}"]`);
  button.dispatchEvent(new Event('click', { bubbles: true }));
};
const cancel = () => document.querySelector('[data-ss="cancel"]').dispatchEvent(new Event('click', { bubbles: true }));
const later = () => new Promise(done => setTimeout(done, 20));

it('one that can’t be read: the class before is the one open', async () => {
  server.isOff = true;
  pick(ids[1]);
  await vi.waitFor(() =>
    expect(document.querySelector('.m-ss-said')?.textContent).toBe("That class couldn't be opened. Try again."),
  );
  expect(app.openClassId()).toBe(ids[0]);

  // The internet is back: it opens, and is the one open.
  server.isOff = false;
  pick(ids[1]);
  await vi.waitFor(() => expect(app.openClassId()).toBe(ids[1]));
});

it.each([
  ['comes after', () => undefined],
  ['never comes', () => (server.isOff = true)],
])('Cancel while it loads: the class before is the one open, though the other %s', async (_, then) => {
  const answers = server.hold(ids[1]);
  pick(ids[1]);
  await later();
  cancel();
  expect(closed).toHaveBeenCalled();
  then();
  answers();
  await later();
  expect(app.openClassId()).toBe(ids[0]);
  expect(app.isArriving()).toBe(false);
});
