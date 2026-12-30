/**
 * One class's trouble holds up no other's marks (S13), nor does a photo (LB13). The reviewer's scenarios: a teacher's
 * classes, where some get no answer, a late one, or one a little at a time. The words on the sync dot are the app's own
 * (CLAUDE.md, rule 5). A limit in seconds is what a teacher is to wait at most: a request that hangs is given up after 30.
 */
import './setup.js';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { hang, lost, ok, openPage, slowly } from './helpers/slow-server.js';

const OFFLINE = 'Offline — changes are saved on this device';
const SAVED = 'All changes saved';

let page;
beforeAll(async () => {
  page = await openPage(['X', 'Z', 'Y', 'W', 'V'], () => ok());
  await page.go(3);
});
afterEach(() => page.heal());
afterAll(() => page.leave());

const only = (classes, is) => who => (classes.includes(who) ? is : ok());

/** How long each of these marks in class Y took to be in, made some way apart so they fall all over the tries. */
async function waits(many, name) {
  const each = [];
  for (let mark = 0; mark < many; mark++) {
    const made = page.at();
    page.mark('Y', name + mark);
    await page.go(97);
    each.push((page.inAt[name + mark] ?? Infinity) - made);
  }
  return each;
}

it.each([
  ['is lost', lost, 5],
  ['never comes', hang, 62],
])('two classes whose answer %s: marks in the others go in', async (what, is, longest) => {
  page.how = only(['X', 'Z'], is);
  const made = page.at();
  page.mark('X', `x ${what}`);
  page.mark('Z', `z ${what}`);
  page.mark('Y', `y ${what}`);
  await page.go(200);
  expect(page.inAt[`y ${what}`] - made).toBeLessThan(longest);
  expect(page.dot()).toBe(OFFLINE);
  await page.heal();
  expect([page.inAt[`x ${what}`], page.inAt[`z ${what}`], page.dot()]).toEqual([
    expect.any(Number),
    expect.any(Number),
    SAVED,
  ]);
});

it('with one class hanging, a mark in another is in within half a minute, every time', async () => {
  page.how = only(['X'], hang);
  page.mark('X', 'one hangs');
  await page.go(1);
  expect(Math.max(...(await waits(12, 'beside one ')))).toBeLessThan(31);
});

it('with two hanging too, but for the first minute', async () => {
  page.how = only(['X', 'Z'], hang);
  page.mark('X', 'first hangs');
  page.mark('Z', 'second hangs');
  await page.go(61);
  expect(Math.max(...(await waits(12, 'beside two ')))).toBeLessThan(31);
});

it('a class that hung before gets its time though marks are made all along in another', async () => {
  page.how = only(['X'], hang);
  page.mark('X', 'late');
  await page.go(33);
  page.how = only(['X'], ok(12));
  const from = page.at();
  for (let mark = 0; mark < 40; mark++) {
    page.mark('Y', `along ${mark}`);
    await page.go(5);
  }
  expect(page.inAt.late - from).toBeLessThan(75);
});

it('a class whose first load is lost once comes at its own next try, whatever is done in another', async () => {
  let times = 0;
  page.how = who => (who === 'new' && times++ < 1 ? lost : ok());
  await page.layer.changes.open('new');
  const from = page.at();
  page.sendNow('new').catch(() => {});
  await page.go(1);
  page.mark('Y', 'meanwhile');
  await page.go(5);
  expect(page.cameAt.new - from).toBeLessThan(3);
});

it('a big class on slow internet comes in one go, however long it takes', async () => {
  page.how = (who, time) => (who === 'big' && time === 1 ? slowly(130) : ok());
  await page.layer.changes.open('big');
  const from = page.at();
  const come = page.sendNow('big').then(() => 'came');
  await page.go(130);
  expect(page.timesAsked('big', from)).toBe(1);
  await page.go(70);
  await expect(come).resolves.toBe('came');
});

it('a class restored from a backup goes in on slow internet, though nothing is heard while it goes up', async () => {
  const made = page.at();
  page.how = only(['X'], ok(100));
  page.mark('X', 'x'.repeat(1_000_000)); // 1 MB in 100 seconds: 10 kB a second
  await page.go(99);
  expect(page.timesAsked('X', made)).toBe(1);
  await page.go(5);
  expect(page.dot()).toBe(SAVED);
});

it('a class asked for in one that hangs is not said to be up to date, and one beside it is', async () => {
  page.how = only(['X'], hang);
  const said = Promise.allSettled([page.sendNow('X'), page.sendNow('Y')]);
  await page.go(70);
  expect((await said).map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
});

it('a class is not said to be up to date when this device’s own store can’t be read, and nobody was asked', async () => {
  const { classesWaiting } = page.store;
  page.store.classesWaiting = () => Promise.reject(new Error('The store is broken'));
  const from = page.at();
  const said = page.isInStep('X');
  await page.go(5);
  expect([await said, page.timesAsked('X', from)]).toEqual([false, 0]);
  page.store.classesWaiting = classesWaiting;
  const then = page.isInStep('X');
  await page.go(5);
  expect(await then).toBe(true);
});

it('marks don’t wait for a photo that hangs, and it goes up once that has ended', async () => {
  let end;
  page.goesUp = () => new Promise((_, reject) => (end = () => reject(new TypeError('Failed to fetch'))));
  await page.addFile('X', 'hung');
  await page.go(2);
  const made = page.at();
  page.mark('Y', 'beside a photo');
  await page.go(2);
  expect(page.inAt['beside a photo'] - made).toBeLessThan(1);
  await page.go(120);
  expect([page.dot(), page.layer.files.left()]).toEqual(['Syncing...', 1]);
  end();
  await page.heal();
  expect([page.layer.files.left(), page.dot()]).toEqual([0, SAVED]);
});

/** How long a mark takes to be in when it is made 20 milliseconds before the files' turn ends: a fifth of a second after
    `end`, as the server is asked last what it has. */
async function markAsItEnds(name, end) {
  end();
  await page.go(0.18);
  const made = page.at();
  page.mark('Y', name);
  for (let step = 0; step < 6; step++) await page.go(0.01); // so the turn's end is seen before the mark goes
  await page.go(5);
  return (page.inAt[name] ?? Infinity) - made;
}

it.each([
  ['gone up', done => done()],
  ['failed', (_, failed) => failed(new TypeError('Failed to fetch'))],
])('a mark made in the last moment of a photo’s upload goes at once: the photo has %s', async (what, end) => {
  let ends;
  page.goesUp = () => {
    page.goesUp = async () => {};
    return new Promise((...ways) => (ends = () => end(...ways)));
  };
  await page.addFile('X', `ends ${what}`);
  await page.go(5);
  expect(await markAsItEnds(`as it has ${what}`, ends)).toBeLessThan(1);
});

it('and in the last moment of the files’ turn when there is none to go up, as after every mark', async () => {
  let ends;
  const turn = new Promise(done => (ends = () => setTimeout(done, 200, false)));
  const putUp = vi.spyOn(page.layer.files, 'putUp').mockReturnValueOnce(turn);
  page.mark('Y', 'before the turn');
  await page.go(1);
  expect(putUp).toHaveBeenCalled();
  expect(await markAsItEnds('as the turn ends', ends)).toBeLessThan(1);
  putUp.mockRestore();
});

it('a big photo on slow internet goes up in one go', async () => {
  const before = page.uploads;
  page.goesUp = () => new Promise(resolve => setTimeout(resolve, 120_000));
  await page.addFile('X', 'slow');
  await page.go(130);
  expect([page.uploads - before, page.layer.files.left()]).toEqual([1, 0]);
});

it('with only one class failing, it is asked at its own times, not with each mark in another', async () => {
  page.how = only(['X'], lost);
  page.mark('X', 'failing');
  await page.go(60);
  const from = page.at();
  for (let mark = 0; mark < 150; mark++) {
    page.mark('Y', `often ${mark}`);
    await page.go(2);
  }
  expect(page.timesAsked('X', from)).toBeLessThanOrEqual(11); // each half minute, for five minutes
});

it('with no answer to anything, marks don’t have the server asked oftener', async () => {
  page.how = () => lost;
  await page.go(120);
  const from = page.at();
  for (let mark = 0; mark < 150; mark++) {
    page.mark('XZYWV'[mark % 5], `nobody ${mark}`);
    await page.go(2);
  }
  expect(page.timesAsked(null, from)).toBeLessThan(35);
  expect(page.dot()).toBe(OFFLINE);
});

// The last: the times before it are an hour on.
it('with the clock set back an hour, what was done on another device is still looked for', async () => {
  vi.setSystemTime(Date.now() - 3_600_000);
  const from = page.asked.length;
  await page.go(125);
  expect(page.asked.slice(from).filter(({ who }) => who === 'Y').length).toBeGreaterThanOrEqual(1);
});
