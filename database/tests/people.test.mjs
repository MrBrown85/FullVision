// Who can see what, and what is left of a person: one person in two classes, and other teachers' students. The new
// database only: Demo Mode has one teacher, and no person in two classes.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import {
  addAdult,
  addClass,
  change,
  deleteStudent,
  deviceFor,
  fields,
  level,
  makeWorld,
  newStudent,
  stored,
  storedThing,
} from './world.mjs';

let stop = () => {};
let mine, theirs, other, laptop, inOther;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
/** `other` is a second class of the same teacher, with Ada in it too. */
test.beforeEach(async () => {
  ({ mine, theirs } = await makeWorld());
  other = await addClass(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  inOther = randomUUID();
  const { outcomes } = await deviceFor(mine.owner, other).send([
    change(fields('student', inOther, { here: true, person: mine.adaPerson })),
  ]);
  assert.equal(outcomes[0].is, 'done');
});
const three = { level: 3, sign: 0 };

test('a name put right in one class is right in the other, and a device open there hears of it', async () => {
  const there = deviceFor(mine.owner, other);
  const { number } = await there.catchUp(null);
  const name = `Ada${randomUUID()}`;
  await laptop.send([change(fields('person', mine.adaPerson, { firstName: name }))]);
  const { things } = await there.catchUp(number);
  assert.equal(things.find(each => each.id === mine.adaPerson)?.fields.firstName, name);
});

test('deleted for good from one class they keep the other, and from the last nothing of them is left', async () => {
  const [name, words] = [`Ada${randomUUID()}`, `Well done ${randomUUID()}`];
  const gone = { ...level(mine, mine.ada, 3), work: randomUUID() };
  await laptop.send([
    change(fields('person', mine.adaPerson, { firstName: name })),
    change([level(mine, mine.ada, 3)]),
    // Half of this can't land, so the database keeps what was sent.
    change([gone, { student: mine.ada, work: mine.lab, part: 'comment', put: words }]),
  ]);
  const [handin, file, quizTry] = [randomUUID(), randomUUID(), randomUUID()];
  await server.addHandin(mine, { id: handin, file, student: mine.ada, version: 1 });
  await server.addTry(mine, { id: quizTry, student: mine.ada, place: 1, answers: { one: { said: words } } });
  const note = { type: 'note', x: 0.5, y: 0.5, text: words };
  await laptop.send([change(fields('try', quizTry, { isReopened: true }))]);
  await laptop.send([change(fields('markup', randomUUID(), { here: true, handin, file, put: note }))]);
  const about = { here: true, student: mine.ada, report: 1 };
  await laptop.send([change(fields('report', randomUUID(), { ...about, words }))]);
  const copy = { copy: randomUUID(), paper: 'letter', sheets: 1, hash: 'h', printedAt: '2026-12-01T00:00:00Z' };
  await laptop.send([change(fields('printed', randomUUID(), { ...about, ...copy, pages: `<p>${words}</p>` }))]);
  // What was noted of them, and what they sent back.
  const [noted, form, bulletin, ...ids] = Array.from({ length: 10 }, () => randomUUID());
  const own = { here: true, student: mine.ada };
  const asked = [
    fields('observation', noted, { ...own, words }),
    fields('followup', ids[0], { here: true, observation: noted, words }),
    fields('progress', ids[1], { ...own, competency: mine.competency, goal: { words, at: '' } }),
    fields('selfassessment', ids[2], { ...own, term: 1, COM: { step: 1, words, goal: '', at: '' } }),
    fields('form', form, { here: true, title: 'About Me' }),
    fields('bulletin', bulletin, { here: true, kind: 'reminder', words: 'Quiz Friday.' }),
    fields('reminder', ids[3], { ...own, bulletin }),
    fields('student', mine.ada, { note: words }),
    fields('sticker', ids[6], { ...own, code: '23456789ABCD' }),
  ];
  const sent = await laptop.send(asked.map(edits => change(edits)));
  assert.ok(sent.outcomes.every(each => each.is === 'done' && !each.passedOver.length));
  await server.addReply(mine, { id: ids[4], form, student: mine.ada, answers: { one: { text: words } } });
  await server.addFeedback(mine, { id: ids[5], student: mine.ada, work: mine.lab, question: words });
  await laptop.send([change(fields('feedback', ids[5], { answer: { words, at: '' } }))]);
  await server.see(mine, { bulletin, student: mine.ada, reaction: 'heart' });
  await deviceFor(mine.owner, other).send([change([level(other, inOther, 3)])]);
  await deleteStudent(mine, mine.ada);
  assert.deepEqual(await stored(other, inOther, 'level'), three);
  assert.equal((await storedThing(other, 'person', mine.adaPerson)).firstName, name);
  await deleteStudent(other, inOther);
  const left = await ask(`select string_agg(t.name, ', ') from (
    select c.relname as name from pg_class c where c.relnamespace = 'fv'::regnamespace and c.relkind = 'r'
       and (xpath('count(//row)', query_to_xml(format('select 1 from fv.%I t where t::text ~ %L', c.relname,
             '${[name, words, mine.adaPerson, quizTry, noted, ...ids].join('|')}'), false, false, '')))[1]::text <> '0') t`);
  // The record of the delete itself names no one. Their stored files are listed, to be removed.
  assert.equal(left.trim(), '');
  assert.equal(await ask(`select count(*) from fv.file_to_remove where file_id = '${file}'`), '1');
});

test("a teacher can't add, read or change another teacher's student", async () => {
  const place = randomUUID();
  const { outcomes, things } = await laptop.send([
    change(fields('student', place, { here: true, person: theirs.adaPerson })),
    change(newStudent(place, theirs.adaPerson, { firstName: 'Taken' })),
    change(fields('person', theirs.adaPerson, { firstName: 'Changed' })),
    change(fields('student', mine.ada, { person: theirs.adaPerson })),
    change(fields('student', theirs.ada, { forever: true })),
    // Nor give one student's marks to another.
    change(fields('student', mine.ada, { person: mine.benPerson })),
  ]);
  assert.deepEqual(
    outcomes.map(each => each.is),
    ['refused', 'refused', 'done', 'refused', 'done', 'refused'],
  );
  assert.deepEqual(
    [outcomes[2], outcomes[4]].map(each => each.passedOver[0].why),
    ['gone', 'gone'],
  );
  assert.ok(!things.some(each => each.id === theirs.adaPerson));
  assert.equal((await storedThing(theirs, 'person', theirs.adaPerson)).firstName, 'Ada');
  assert.equal((await storedThing(mine, 'student', mine.ada)).person, mine.adaPerson);
});

test('another adult in a class adds a new student to it, and none of the owner’s from a class they are not in', async () => {
  const helper = deviceFor(await addAdult(mine, 'edit'), mine);
  const [place, person] = [randomUUID(), randomUUID()];
  const { outcomes } = await helper.send([
    change(newStudent(place, person, { firstName: 'Cal' })),
    change(fields('student', randomUUID(), { here: true, person: other.benPerson })),
  ]);
  assert.deepEqual(
    outcomes.map(each => each.is),
    ['done', 'refused'],
  );
  // The new student is the class's owner's, who can take them to a class of their own.
  const taken = change(fields('student', randomUUID(), { here: true, person }));
  assert.equal((await deviceFor(mine.owner, other).send([taken])).outcomes[0].is, 'done');
});

/** Made as the function that prints cards makes them. `tag` stands for a code, which the database never sees. */
const tagOf = () => `${randomUUID()}${randomUUID()}`.replaceAll('-', '');
async function makeCard(teacher, room, student, replaces = null) {
  const tag = tagOf();
  const candidates = [tag, tagOf()].map(code => ({ code, password: tagOf() }));
  const items = JSON.stringify([{ student, replaces, candidates }]);
  const [made] = JSON.parse(await ask(`select fv.cards_make('${teacher}', '${room.id}', '${items}', '0a1b2c3d')`));
  return { ...made, tag };
}
const opens = async tag => JSON.parse(await ask(`select fv.card_opens('${tag}')`));
const cardsOf = async (person, room) => JSON.parse(await askAs(person, `select public.class_cards('${room.id}')`));

test("a card opens its own student's page and no other, until it is replaced, its last day passes or they withdraw", async () => {
  await laptop.send([change(fields('class', mine.id, { studentPage: true }))]);
  const [ada, ben] = [await makeCard(mine.owner, mine, mine.ada), await makeCard(mine.owner, mine, mine.ben)];
  assert.deepEqual([(await opens(ada.tag)).student, (await opens(ben.tag)).student], [mine.ada, mine.ben]);
  assert.equal((await opens(tagOf())).why, 'not found');
  // Another tab made one first: the card in hand is left alone.
  assert.equal((await makeCard(mine.owner, mine, mine.ada)).is, 'changed');
  const second = await makeCard(mine.owner, mine, mine.ada, ada.card);
  assert.deepEqual(
    [(await opens(ada.tag)).why, (await opens(second.tag)).student, second.seq],
    ['stopped', mine.ada, 2],
  );
  const set = puts => laptop.send([change(fields('class', mine.id, puts))]);
  await set({ cardsWorkUntil: '2020-01-31' });
  assert.equal((await opens(second.tag)).why, 'expired');
  await set({ cardsWorkUntil: null, studentPage: false });
  assert.equal((await opens(second.tag)).why, 'closed');
  await set({ studentPage: true });
  await laptop.send([change(fields('student', mine.ada, { pagePaused: true }))]);
  assert.equal((await opens(second.tag)).why, 'closed');
  await laptop.send([change(fields('student', mine.ada, { pagePaused: false, here: false }))]);
  assert.equal((await opens(second.tag)).why, 'not found');
  await laptop.send([change(fields('student', mine.ada, { here: true }))]);
  assert.equal((await opens(second.tag)).student, mine.ada);
});

test("only a class's own adults see, unlock or make its cards, and none can read a code's tag", async () => {
  await laptop.send([change(fields('class', mine.id, { studentPage: true }))]);
  const { card, tag } = await makeCard(mine.owner, mine, mine.ada);
  await ask(`update fv.card set locked_at = now(), wrong_tries = 5 where id = '${card}'`);
  const unlock = person => askAs(person, `select public.unlock_cards('${mine.id}', array['${card}']::uuid[])`);
  const print = person => askAs(person, `select public.cards_were_printed('${mine.id}', array['${card}']::uuid[])`);
  for (const stranger of [theirs.owner, null]) {
    await assert.rejects(cardsOf(stranger, mine), /42501/);
    await assert.rejects(unlock(stranger), /42501/);
    await assert.rejects(print(stranger), /42501/);
  }
  // Through a class of their own.
  await askAs(theirs.owner, `select public.unlock_cards('${theirs.id}', array['${card}']::uuid[])`);
  await assert.rejects(makeCard(theirs.owner, mine, mine.ben), /42501/);
  assert.equal((await makeCard(theirs.owner, theirs, mine.ben)).is, 'gone');
  await assert.rejects(askAs(mine.owner, `select fv.card_opens('${tag}')`), /42501/);
  assert.equal((await opens(tag)).why, 'locked');
  const [listed] = await cardsOf(mine.owner, mine);
  assert.deepEqual([listed.id, listed.student, listed.wrongTries, listed.printedAt], [card, mine.ada, 5, null]);
  assert.ok(!JSON.stringify(listed).includes(tag));
  await unlock(mine.owner);
  await print(mine.owner);
  assert.equal((await opens(tag)).student, mine.ada);
  assert.ok((await cardsOf(mine.owner, mine))[0].printedAt);
});
