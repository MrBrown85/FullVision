/**
 * A save: a problem report the server hasn't taken is kept on this device, through a reload, and goes later, once. Until
 * then the sync dot may not say "All changes saved", and Sign Out counts it (data-api/report.ts).
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { openFullVision } from '../data-api/open.ts';
import { readSaving } from '../data-api/saving.ts';
import { standFor } from '../data-api/session.ts';
import { countUnsent } from '../data-api/signIn.ts';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { outboxLeft } from './helpers/left-behind.js';

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({ browserStore: async () => memoryStore('computer') }));

/** What the server has, by its id: a second of the same is the first. */
let had, answer, isOnline, device;
const written = () => ({
  page: 'Grader',
  message: `The picture is sideways ${Math.random()}`,
  browser: '',
  appVersion: '',
});

let opens = 0;
/** FullVision opened again on this device, by this teacher. What it knows of reports is what the device kept. */
async function opened(teacher = TEACHER) {
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => [],
    classOf: id => (id === teacher ? { things: [] } : undefined),
    isOwn: id => id === teacher,
  });
  standFor({
    teacher,
    async ask(name, asks) {
      if (name === 'submit_support_report') return answer(asks);
      const { p_device: device, p_class: classId, p_since: since, p_changes: changes } = asks;
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
  await openFullVision();
  const report = await import(/* @vite-ignore */ `../data-api/report.ts?opened=${(opens += 1)}`);
  return { dot: () => readSaving().words, ...report };
}

const take = ({ p_idempotency_key: id, p_message: message }) => void had.set(id, message);
const refuse = () => {
  throw Object.assign(new Error('Too many reports'), { code: '54000', status: 400 });
};
const noInternet = () => {
  throw new TypeError('Failed to fetch');
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('sb-app-auth-token', JSON.stringify({ user: { id: TEACHER } }));
  device = createFakeIndexedDB();
  vi.stubGlobal('indexedDB', device.indexedDB);
  had = new Map();
  answer = take;
  isOnline = true;
  vi.stubGlobal('reportError', () => undefined); // Node has none
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
});

it('one that waits is on the dot and in Sign Out’s count, through a reload, until the server has it', async () => {
  isOnline = false;
  answer = noInternet;
  const report = written();
  let app = await opened();
  expect(app.dot()).toBe('All changes saved');
  expect(await app.sendReport(report)).toBe(false);
  expect(app.dot()).toBe('Offline — changes are saved on this device');
  app = await opened();
  expect(app.reportIds(TEACHER)).toHaveLength(1);
  expect(app.dot()).toBe('Offline — changes are saved on this device');
  isOnline = true;
  answer = take;
  await app.sendReports();
  expect([...had.values()]).toEqual([report.message]);
  expect(app.reportIds(TEACHER)).toHaveLength(0);
  expect(app.dot()).toBe('All changes saved');
});

it('one whose answer was lost goes again as the same report', async () => {
  answer = asks => {
    take(asks);
    noInternet();
  };
  const report = written();
  let app = await opened();
  await app.sendReport(report);
  answer = take;
  app = await opened();
  await app.sendReports(true);
  expect([...had.values()]).toEqual([report.message]);
  expect(app.reportIds(TEACHER)).toHaveLength(0);
});

it('one turned down is not on the dot, is counted at Sign Out, and is tried once more the next time', async () => {
  answer = refuse;
  const report = written();
  let app = await opened();
  expect(await app.sendReport(report)).toBe(false);
  expect(app.dot()).toBe('All changes saved');
  expect(app.reportIds(TEACHER)).toHaveLength(1);
  answer = take;
  app = await opened();
  await app.sendReports(true);
  expect([...had.values()]).toEqual([report.message]);
  expect(app.reportIds(TEACHER)).toHaveLength(0);
});

it('another teacher’s is neither sent nor counted', async () => {
  answer = noInternet;
  await (await opened()).sendReport(written());
  answer = take;
  const other = await opened('another');
  await other.sendReports(true);
  expect(had.size).toBe(0);
  expect(other.reportIds('another')).toHaveLength(0);
  const mine = await opened();
  await mine.sendReports(true);
  expect(had.size).toBe(1);
});

/** One as the app before Dec 29 2026 kept it in its outbox. */
const reportBefore = (id, message, owner = TEACHER) => ({
  ...{ id, owner, endpoint: 'submit_support_report', attempts: 3 },
  payload: { p_page: 'Grader', p_message: message, p_browser: null, p_app_version: '1' },
});
const markBefore = { id: 'mark', owner: TEACHER, endpoint: 'upsert_score', payload: { p_value: 3 } };
const inOutbox = () => ['q', 'dead'].map(store => device.dump('fv-outbox', store).map(({ entry }) => entry));

it('one the app before left waiting, or turned down, goes under its own id, and nothing else there is touched', async () => {
  const hers = reportBefore('hers', 'Her words', 'another');
  const deadMark = { ...markBefore, id: 'dead mark' };
  await outboxLeft(
    device.indexedDB,
    [markBefore, reportBefore('waited', 'It froze'), hers],
    [deadMark, reportBefore('refused', 'It is slow')],
  );
  const app = await opened();
  await vi.waitFor(() => expect([...had].sort()).toEqual([['refused', 'It is slow'], ['waited', 'It froze']])); // prettier-ignore
  await vi.waitFor(() => expect(app.reportIds(TEACHER)).toHaveLength(0));
  expect(inOutbox()).toEqual([[markBefore, hers], [deadMark]]);
  expect(await countUnsent()).toBe(2);
});

it('one the app before left is on the dot with no internet, and Sign Out counts it once', async () => {
  isOnline = false;
  await outboxLeft(device.indexedDB, [reportBefore('waited', 'It froze')], []);
  expect(await countUnsent()).toBe(1);
  device.failNextCommit('AbortError'); // written to the new list, and still in the old one
  const app = await opened();
  await vi.waitFor(() => expect(app.dot()).toBe('Offline — changes are saved on this device'));
  await device.settle();
  expect(inOutbox()[0]).toHaveLength(1);
  expect(await countUnsent()).toBe(1);
  await opened();
  await device.settle();
  expect(inOutbox()[0]).toEqual([]);
  expect(await countUnsent()).toBe(1);
});

it('one the app before left stays there while this device has no room for it', async () => {
  await outboxLeft(device.indexedDB, [reportBefore('waited', 'It froze')], []);
  const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  await opened();
  await device.settle();
  full.mockRestore();
  expect(inOutbox()[0]).toHaveLength(1);
});

it('looking for one makes no database', async () => {
  await opened();
  await device.settle();
  expect(await device.indexedDB.databases()).toEqual([]);
});
