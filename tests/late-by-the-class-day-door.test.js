/**
 * A grade: work a student sends on the day it is due isn't late, whatever hour it is and wherever the teacher's computer is.
 * The day is the class's own, also on a day its clocks change. What the Grader says of it, on the new layer the live site
 * runs on. The old Grader's rule (tests/grader-work-pane.test.js, "work sent at 5:30 pm on the due day"). Whether the
 * server marks it Late is the database's own test (database/tests/student-send.test.mjs).
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const CID = 'due-class';
let app;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/studentWork.ts')),
    ...(await import('../data-api/changes.ts')),
    ...(await import('../data-api/parts.ts')),
  };
});
afterEach(() => vi.useRealTimers());

const row = (thing, id, fields, madeAt = '2026-09-01T18:00:00.000Z') => ({ thing, id, fields, madeAt });

/** What Ada sent at a moment, read a few seconds after. */
async function sentAt(moment, { due, timeZone = 'America/Vancouver' }) {
  const at = new Date(moment);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(at.getTime() + 5000) });
  const things = [
    row('class', CID, { name: 'Science 8', grade: '8', timeZone, studentPage: true, sendWork: true }),
    row('person', 'person-ada', { firstName: 'Ada', lastName: 'Abel' }),
    row('student', 'ada', { person: 'person-ada' }),
    row('assessment', 'lab', { title: 'Lab', assigned: '2026-10-01', due, takes: ['photos'], scoring: 'levels' }),
    row('handin', 'sent', { student: 'ada', work: 'lab', isByStudent: true }, at.toISOString()),
  ];
  await app.openAll([[CID, { things, marks: [] }]]);
  await app.layer().changes.send([CID]);
  app.noteChoice();
  const { sent, daysLate } = app.readStudentWork(CID, 'ada', 'lab');
  return { day: sent.day, time: sent.time, isAfterDue: sent.isAfterDue, daysLate };
}

it('5:30 pm on the due day is that day, and not late', async () => {
  // In London, and by the server's clock, it is the next day already.
  expect(await sentAt('2026-11-12T17:30:00-07:00', { due: '2026-11-12' })).toEqual({
    ...{ day: 'Nov 12', time: '5:30 pm' },
    ...{ isAfterDue: false, daysLate: 0 },
  });
});

const EAST = 'America/Toronto';
it.each([
  ['a minute before midnight in Toronto', '2026-11-12T23:59:00-05:00', '2026-11-12', EAST, 0],
  ['a minute after midnight in Toronto', '2026-11-13T00:01:00-05:00', '2026-11-12', EAST, 1],
  // Toronto's clocks go back on November 1, 2026, and forward on March 14, 2027.
  ['11:30 pm on the day the clocks go back', '2026-11-01T23:30:00-05:00', '2026-11-01', EAST, 0],
  ['12:30 am the day after they go back', '2026-11-02T00:30:00-05:00', '2026-11-01', EAST, 1],
  ['11:30 pm on the day the clocks go forward', '2027-03-14T23:30:00-04:00', '2027-03-14', EAST, 0],
  ['12:30 am the day after they go forward', '2027-03-15T00:30:00-04:00', '2027-03-14', EAST, 1],
  // British Columbia keeps one time all year: this is 5:30 pm in summer and in winter.
  ['5:30 pm in January in BC', '2027-01-12T17:30:00-07:00', '2027-01-12', undefined, 0],
  ['the next morning in BC', '2027-01-13T08:15:00-07:00', '2027-01-12', undefined, 1],
])('%s', async (_, moment, due, timeZone, days) => {
  const { isAfterDue, daysLate } = await sentAt(moment, { due, timeZone });
  expect([isAfterDue, daysLate]).toEqual([days > 0, days]);
});
