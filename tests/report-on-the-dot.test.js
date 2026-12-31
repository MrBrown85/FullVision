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

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({ browserStore: async () => memoryStore('computer') }));

/** What the server has, by its id: a second of the same is the first. */
let had, answer, isOnline;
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
  expect(app.countReports(TEACHER)).toBe(1);
  expect(app.dot()).toBe('Offline — changes are saved on this device');
  isOnline = true;
  answer = take;
  await app.sendReports();
  expect([...had.values()]).toEqual([report.message]);
  expect(app.countReports(TEACHER)).toBe(0);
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
  expect(app.countReports(TEACHER)).toBe(0);
});

it('one turned down is not on the dot, is counted at Sign Out, and is tried once more the next time', async () => {
  answer = refuse;
  const report = written();
  let app = await opened();
  expect(await app.sendReport(report)).toBe(false);
  expect(app.dot()).toBe('All changes saved');
  expect(app.countReports(TEACHER)).toBe(1);
  answer = take;
  app = await opened();
  await app.sendReports(true);
  expect([...had.values()]).toEqual([report.message]);
  expect(app.countReports(TEACHER)).toBe(0);
});

it('another teacher’s is neither sent nor counted', async () => {
  answer = noInternet;
  await (await opened()).sendReport(written());
  answer = take;
  const other = await opened('another');
  await other.sendReports(true);
  expect(had.size).toBe(0);
  expect(other.countReports('another')).toBe(0);
  const mine = await opened();
  await mine.sendReports(true);
  expect(had.size).toBe(1);
});
