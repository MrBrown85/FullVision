// Saves: what is on a student's report, and the copies kept of what was printed. The rules are from docs/DECISIONS.md
// ("Report forms" 9: a reprint uses the copy, not later scores), from today's save_term_rating (different words need a new
// approval; an IE needs a date) and from the owner's Dec 26 answers (nothing a teacher typed is lost).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { memoryStore } from '../../layer/memory-store.ts';
import { openPrinted } from '../../layer/printed.ts';
import { openReports, reportIdOf } from '../../layer/reports.ts';
import { openThings } from '../../layer/things.ts';
import { appFor } from './app.mjs';
import { doorFile, openDoor } from './door-app.mjs';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deleteStudent, deviceFor, fields, level, storedThing } from './world.mjs';

let stop = () => {};
let mine;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
});

async function openApp(store = memoryStore(randomUUID())) {
  const app = await appFor(mine, mine.owner, store);
  const things = openThings(app);
  const now = () => new Date();
  let isOnline = true;
  const pages = async (classId, ids) => {
    if (!isOnline) throw new Error('no internet');
    return server.pages(mine.owner, classId, ids);
  };
  return {
    app,
    things,
    reports: openReports({ changes: app, things, now }),
    printed: openPrinted({ changes: app, things, now, pages, newId: randomUUID }),
    offline: () => (isOnline = false),
    close: () => openApp(store),
  };
}
async function twoApps() {
  const both = [await openApp(), await openApp()];
  for (const { app } of both) await app.send();
  return both;
}
const adaIn = report => ({ student: mine.ada, report });
/** What a device that has never been here finds. */
async function found(place) {
  const { app, reports } = await openApp();
  await app.send();
  return reports.read(mine.id, place);
}

test('a comment typed with no internet is there after the app is closed, and is stored once, approved, in its own report', async () => {
  const here = await openApp();
  await here.app.send();
  const words = `Ada explains every step. ${randomUUID()}`;
  const record = { sentences: ['a'], facts_hash: 'x1' };
  here.reports.save(mine.id, adaIn(2), { words, record, isApproved: true });
  here.things.set(mine.id, 'class', mine.id, { reportSetup: { one: { parts: ['comment'] } } });
  here.app.server.next = 'lost';
  await assert.rejects(here.app.send());
  const again = await here.close();
  assert.equal(again.reports.read(mine.id, adaIn(2)).words, words);
  await again.app.send();
  const kept = await found(adaIn(2));
  assert.deepEqual([kept.words, kept.record, Boolean(kept.approvedAt)], [words, record, true]);
  assert.equal((await found(adaIn(1))).words, '');
  assert.equal((await found({ student: mine.ben, report: 2 })).words, '');
  assert.deepEqual(
    again.reports.of(mine.id, mine.ada).map(each => each.report),
    [2],
  );
  assert.deepEqual(again.reports.of(mine.id, mine.ben), []);
  assert.deepEqual((await storedThing(mine, 'class')).reportSetup, { one: { parts: ['comment'] } });
});

test('two devices each keep what they changed on one report, and the newer words win whichever arrives first', async () => {
  const [laptop, phone] = await twoApps();
  // Both make Ada's first report, neither knowing of the other.
  laptop.app.clock.behind = 5000;
  const first = laptop.reports.save(mine.id, adaIn(1), { words: 'Older.', habits: { ready: 3 } });
  laptop.app.clock.behind = 0;
  phone.reports.save(mine.id, adaIn(1), { words: 'Newer.', habits: { others: 4 }, absences: 6 });
  await phone.app.send();
  await laptop.app.send();
  laptop.reports.save(mine.id, adaIn(1), { lates: 2, piece: mine.lab });
  await laptop.app.send();
  let kept = await found(adaIn(1));
  assert.deepEqual([kept.words, kept.absences, kept.lates, kept.piece], ['Newer.', 6, 2, mine.lab]);
  assert.deepEqual([kept.habits.ready, kept.habits.others, kept.habits.part], [3, 4, null]);
  // Undo of what the laptop did first takes only its own.
  laptop.app.undo(first);
  await laptop.app.send();
  kept = await found(adaIn(1));
  assert.deepEqual([kept.words, kept.habits.ready, kept.habits.others], ['Newer.', null, 4]);
  // And so when it was the one that started the report.
  const started = laptop.reports.save(mine.id, adaIn(3), { habits: { part: 2 }, basis: 'ie', quotes: [randomUUID()] });
  await laptop.app.send();
  await phone.app.send();
  phone.reports.save(mine.id, adaIn(3), { words: 'Kept.' });
  await phone.app.send();
  laptop.app.undo(started);
  await laptop.app.send();
  kept = await found(adaIn(3));
  assert.deepEqual([kept.words, kept.habits.part, kept.basis, kept.quotes], ['Kept.', null, 'grade', []]);
});

test('an approval is only of the words that were read: different ones, typed here or elsewhere, need a new one', async () => {
  const [laptop, phone] = await twoApps();
  laptop.reports.save(mine.id, adaIn(1), { words: 'Read and approved.', isApproved: true });
  await laptop.app.send();
  const { approvedAt } = await found(adaIn(1));
  assert.ok(approvedAt);
  // The same words again keep the day they were approved.
  laptop.reports.save(mine.id, adaIn(1), { isApproved: true });
  assert.equal(Date.parse(laptop.reports.read(mine.id, adaIn(1)).approvedAt), Date.parse(approvedAt));
  laptop.reports.save(mine.id, adaIn(1), { words: 'Read and approved!' });
  assert.equal(laptop.reports.read(mine.id, adaIn(1)).approvedAt, null);
  laptop.reports.save(mine.id, adaIn(1), { words: 'Read and approved.' });
  assert.equal(laptop.reports.read(mine.id, adaIn(1)).approvedAt, null);
  await laptop.app.send();
  await phone.app.send();
  // The phone types other words while the laptop, which hasn't seen them, approves its own.
  phone.reports.save(mine.id, adaIn(1), { words: 'Typed on the phone.' });
  await phone.app.send();
  // The page says the words it approves too.
  laptop.reports.save(mine.id, adaIn(1), { words: 'Read and approved.', isApproved: true });
  await laptop.app.send();
  const kept = await found(adaIn(1));
  assert.deepEqual([kept.words, kept.approvedAt], ['Typed on the phone.', null]);
  // An IE has to say when it becomes a grade.
  laptop.reports.save(mine.id, adaIn(2), { words: 'More to come.', basis: 'ie', isApproved: true });
  assert.equal(laptop.reports.read(mine.id, adaIn(2)).approvedAt, null);
  laptop.reports.save(mine.id, adaIn(2), { deadline: '2027-01-29' });
  await laptop.app.send();
  assert.ok((await found(adaIn(2))).approvedAt);
  laptop.reports.save(mine.id, adaIn(2), { isApproved: false });
  await laptop.app.send();
  assert.equal((await found(adaIn(2))).approvedAt, null);
});

test('Undo of a change to an approved comment brings back its approval, of the day it was approved', async () => {
  const { changes } = await openDoor(mine);
  const { readSavedComment, saveCommentChange } = await doorFile('commentSaved');
  const place = { classId: mine.id, studentId: mine.ada, report: 2 };
  const day = '2026-11-20T18:00:00.000Z';
  const words = `Ada plans with care. ${randomUUID()}`;
  changes.add(mine.id, [
    ...fields('report', reportIdOf(adaIn(2)), { here: true, ...adaIn(2), words, approved: { at: day, words } }),
  ]);
  const was = readSavedComment(place);
  assert.equal(was.approvedAt, day);
  saveCommentChange(place, { words: 'Something else.' });
  assert.equal(readSavedComment(place).approvedAt, '');
  saveCommentChange(place, { words: was.words, approvedAt: was.approvedAt });
  await changes.send();
  const kept = await found(adaIn(2));
  assert.deepEqual([kept.words, kept.approvedAt], [words, day]);
});

test('a printed report stays as it was printed when a mark changes, and opens on another device', async () => {
  const [laptop, phone] = await twoApps();
  laptop.app.give(level(mine, mine.ada, 2));
  const [ada, ben] = [`<p>Developing ${randomUUID()}</p>`, `<p>${randomUUID()}</p>`];
  const students = [
    { student: mine.ada, sheets: 2, hash: 'a1', pages: ada },
    { student: mine.ben, sheets: 1, hash: 'b1', pages: ben },
  ];
  laptop.offline();
  laptop.app.server.next = 'offline';
  const { id } = laptop.printed.keep(mine.id, { report: 1, paper: 'legal' }, students);
  const open = device => device.printed.open(mine.id, id);
  // Not sent yet, it opens here with no internet, after the app is closed too.
  assert.equal((await open(laptop)).get(mine.ada), ada);
  await assert.rejects(laptop.app.send());
  const again = await laptop.close();
  assert.equal((await open(again)).get(mine.ben), ben);
  await again.app.send();
  again.app.give(level(mine, mine.ada, 4));
  await again.app.send();
  await phone.app.send();
  assert.deepEqual(
    [...(await open(phone))].sort(),
    [
      [mine.ada, ada],
      [mine.ben, ben],
    ].sort(),
  );
  const [copy, ...more] = phone.printed.copies(mine.id, 1);
  assert.deepEqual(more, []);
  assert.deepEqual([copy.id, copy.paper, copy.students.length], [id, 'legal', 2]);
  assert.equal(copy.students.find(({ student }) => student === mine.ada).sheets, 2);
  assert.deepEqual(phone.printed.copies(mine.id, 2), []);
  // The class is sent without the pages: they are fetched when a copy is opened.
  const { things } = await deviceFor(mine.owner, mine).catchUp(null);
  assert.ok(!JSON.stringify(things).includes(ada));
  // No device can write over it.
  const row = things.find(({ thing, fields: { student } }) => thing === 'printed' && student === mine.ada);
  const written = change(fields('printed', row.id, { pages: '<p>Extending</p>' }));
  const { outcomes } = await deviceFor(mine.owner, mine).send([written]);
  assert.equal(outcomes[0].is, 'refused');
  assert.equal((await open(phone)).get(mine.ada), ada);
});

test('the last print counts, a report’s and a rubric’s apart, and what didn’t print is taken away', async () => {
  const [laptop, phone] = await twoApps();
  const print = hash =>
    laptop.printed.keep(mine.id, { report: 1, paper: 'letter' }, [{ student: mine.ada, sheets: 1, hash, pages: hash }]);
  const last = (device, of) => device.printed.last(mine.id, of).get(mine.ada)?.hash;
  print('r1');
  await new Promise(next => setTimeout(next, 5));
  const second = print('r2');
  laptop.printed.keepRubrics(mine.id, mine.lab, [{ student: mine.ada, hash: 'lab1' }]);
  await laptop.app.send();
  await phone.app.send();
  for (const device of [laptop, phone]) {
    assert.deepEqual([last(device, { report: 1 }), last(device, { work: mine.lab })], ['r2', 'lab1']);
    assert.equal(last(device, { work: mine.quiz }), undefined);
  }
  laptop.printed.remove(mine.id, second.id);
  phone.printed.removeRubric(mine.id, mine.lab, mine.ada);
  await laptop.app.send();
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual([last(laptop, { report: 1 }), last(laptop, { work: mine.lab })], ['r1', undefined]);
});

test('a student deleted for good takes their reports and printed pages with them, and nobody else’s', async () => {
  const [laptop, phone] = await twoApps();
  const pages = [mine.ada, mine.ben].map(student => ({
    student,
    sheets: 1,
    hash: 'h',
    pages: `<p>${randomUUID()}</p>`,
  }));
  laptop.reports.save(mine.id, adaIn(1), { words: 'Ada’s.' });
  const sent = laptop.printed.keep(mine.id, { report: 1, paper: 'letter' }, pages);
  await laptop.app.send();
  // Printed on a device that hasn't heard she is gone.
  const late = phone.printed.keep(mine.id, { report: 1, paper: 'letter' }, pages);
  const row = [...(await laptop.printed.copies(mine.id, 1))[0].students].find(({ student }) => student === mine.ada);
  await deleteStudent(mine, mine.ada);
  await phone.app.send();
  await laptop.app.send();
  for (const { id } of [sent, late]) {
    assert.deepEqual([...(await laptop.printed.open(mine.id, id))], [[mine.ben, pages[1].pages]]);
  }
  assert.deepEqual(await server.pages(mine.owner, mine.id, [row.id]), {});
  assert.deepEqual(laptop.reports.of(mine.id, mine.ada), []);
  assert.equal(phone.app.saving().hasProblem, false);
});

/* As the app before December 29 2026 did (public.create_report_issue). */
test('a report of more than 20 sheets is kept whole with the rest of its copy, and counts as 20', async () => {
  const { app, printed } = await openApp();
  await app.send();
  const pages = `<p>${'Long. '.repeat(50)}${randomUUID()}</p>`;
  const { id } = printed.keep(mine.id, { report: 1, paper: 'letter' }, [
    { student: mine.ada, sheets: 21, hash: 'a', pages },
    { student: mine.ben, sheets: 2, hash: 'b', pages: '<p>Short.</p>' },
  ]);
  await app.send();
  const other = await openApp();
  await other.app.send();
  const [copy] = other.printed.copies(mine.id, 1);
  assert.equal(copy?.id, id);
  const sheetsOf = new Map(copy.students.map(({ student, sheets }) => [student, sheets]));
  assert.deepEqual([sheetsOf.get(mine.ada), sheetsOf.get(mine.ben)], [20, 2]);
  assert.equal((await other.printed.open(mine.id, id)).get(mine.ada), pages);
});
