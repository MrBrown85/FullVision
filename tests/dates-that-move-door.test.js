/**
 * A save and a grade: what a No School day moves, and a due date moved on its own, on the live layer (data-api/noSchool.ts,
 * data-api/workDates.ts), read back from the server. A date assigned never moves: it decides the term, and so the grade. The old
 * app's were tests/assign-calendar-days.test.js and tests/assign-calendar-save-order.test.js. The rules:
 * docs/plans/assignments-parity.md, Z16 and Z17. December 9, 2026 is a Wednesday.
 */
import { beforeAll, expect, it } from 'vitest';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/dayNumbers.ts')),
    ...(await import('../data-api/noSchool.ts')),
    ...(await import('../data-api/undo.ts')),
    ...(await import('../data-api/workDates.ts')),
    ...(await import('../data-api/sending.ts')),
  };
});

const [WED, THU, FRI, MON] = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'];
let n = 0;
/** One piece due on the Wednesday, closing for late work the same day. */
async function open(work = {}, fields = {}) {
  n += 1;
  const id = `dates-${n}`;
  const lab = { title: 'Lab', assigned: '2026-11-30', scoring: 'levels', due: WED, afterDue: 'until', acceptUntil: WED, takes: ['photos'], ...work }; // prettier-ignore
  const { server, started } = await startLive([
    { id, fields: { name: 'Science 8', grade: '8', studentPage: true, sendWork: true, ...fields }, things: [['assessment', 'lab', lab]] },
  ]); // prettier-ignore
  await started;
  await app.sendNow(id);
  server.sent.length = 0;
  /** As the server has it: assigned, due, and how late work goes. */
  const kept = async () => {
    await app.sendNow(id);
    const { things } = await server.read(id);
    const { assigned, due, afterDue, acceptUntil } = things.find(each => each.id === 'lab').fields;
    return [assigned ?? null, due, afterDue, acceptUntil ?? null];
  };
  const day = iso => app.dayOf(iso);
  return { id, server, kept, off: iso => app.markNoSchool([id], day(iso)), on: iso => app.markSchool(id, day(iso)) };
}
const AT = iso => ['2026-11-30', iso, 'until', iso];

it('No School moves what is due and closes that day to the next school day, past a weekend, and back', async () => {
  const { kept, off, on } = await open();
  expect(off(WED).words).toBe('No School on Wed, Dec 9: 1 Due Date Moved to Thu, Dec 10.');
  expect(await kept()).toEqual(AT(THU));
  on(WED);
  expect(await kept()).toEqual(AT(WED));
  const { kept: friday, off: offFriday } = await open({ due: FRI, acceptUntil: FRI });
  offFriday(FRI);
  expect(await friday()).toEqual(AT(MON));
});

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // prettier-ignore
it.each(ORDERS.flatMap(marks => ORDERS.map(takes => [marks.join(), takes.join(), marks, takes])))(
  'three days in a row, marked in the order %s and taken off in the order %s, leave it where it began',
  async (_marks, _takes, marks, takes) => {
    const { kept, off, on } = await open();
    const days = [WED, THU, FRI];
    for (const at of marks) off(days[at]);
    expect(await kept()).toEqual(AT(MON));
    for (const at of takes) on(days[at]);
    expect(await kept()).toEqual(AT(WED));
  },
);

it('a class that takes no work from students: the last day passed over becomes Yes, Marked Late, and comes back', async () => {
  const { kept, off, on } = await open({}, { studentPage: false });
  off(WED);
  expect(await kept()).toEqual(['2026-11-30', THU, 'keep', null]);
  on(WED);
  expect(await kept()).toEqual(AT(WED));
});

it('a due date moved on work with no date assigned sends the due date, and gives it no date assigned', async () => {
  const { id, server, kept } = await open({ assigned: null, afterDue: 'keep', acceptUntil: null, due: WED });
  const was = app.storedDates(id, 'lab');
  const change = app.moveDates(id, { lab: { ...was, due: FRI } });
  expect(await kept()).toEqual([null, FRI, 'keep', null]);
  expect(server.sent.map(({ edits }) => edits)).toEqual([[{ thing: 'assessment', id: 'lab', part: 'due', put: FRI }]]);
  app.undoChange(change);
  expect(await kept()).toEqual([null, WED, 'keep', null]);
});

it('quick moves and Undos, one after another, land where they began', async () => {
  const { id, kept } = await open({ afterDue: 'keep', acceptUntil: null });
  const move = due => app.moveDates(id, { lab: { ...app.storedDates(id, 'lab'), due } });
  const [first, ...later] = [THU, FRI, MON].map(move);
  for (const change of later.reverse()) app.undoChange(change);
  expect(await kept()).toEqual(['2026-11-30', THU, 'keep', null]);
  const again = move(FRI);
  for (const change of [again, first]) app.undoChange(change);
  expect(await kept()).toEqual(['2026-11-30', WED, 'keep', null]);
});
