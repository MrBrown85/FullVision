// Saves, and who can see what: what a teacher notes about a student, their goals, and what a student says back. The rules
// are from shared/constants.ts (a Concern, a Note and anything from a reflection are private), from today's
// answer_reflection (an answer is sent once), student_submit.reply (hidden while the work is taken back) and
// upsert_questionnaire (a question taken out after it was answered keeps its answers).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { freshApp, noteApp, twoApps } from './note-app.mjs';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deleteStudent, deviceFor, fields, level } from './world.mjs';

let stop = () => {};
let mine;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
});
const said = words => `${words} ${randomUUID()}`;
const seenBy = async student => JSON.stringify(await server.studentReads(mine, student));
const press = (edits, room = mine) => deviceFor(mine.owner, room).send([change(edits)]);

test('an observation of two students, written with no internet, is kept once for each, and changing one leaves the other', async () => {
  const [laptop, phone] = await twoApps(mine);
  const words = said('Both led the lab.');
  const note = { words, type: 'strength', tags: ['engagement'], work: mine.lab, day: '2026-11-30' };
  // Written two hours before it is sent.
  laptop.app.clock.behind = 7_200_000;
  laptop.observations.add(mine.id, [mine.ada, mine.ben], note);
  laptop.app.clock.behind = 0;
  laptop.app.server.next = 'lost';
  await assert.rejects(laptop.app.send());
  const again = await laptop.close();
  const { id } = again.observations.list(mine.id).find(each => each.student === mine.ada);
  again.observations.addFollowUp(mine.id, id, { kind: 'called_home', words: 'Spoke with Mum.' });
  await again.app.send();
  await phone.app.send();
  const listed = phone.observations.list(mine.id);
  assert.deepEqual(listed.map(each => each.student).sort(), [mine.ada, mine.ben].sort());
  for (const each of listed) {
    assert.deepEqual([each.words, each.type, each.tags, each.day], [words, 'strength', ['engagement'], '2026-11-30']);
    assert.equal(each.work, mine.lab);
    assert.ok(Math.abs(Date.now() - 7_200_000 - Date.parse(each.written)) < 600_000);
    assert.equal(each.followUps.length, each.student === mine.ada ? 1 : 0);
  }
  phone.observations.set(mine.id, id, { words: 'Ada led the lab.' });
  await phone.app.send();
  const removed = again.observations.remove(mine.id, listed.find(each => each.student === mine.ben).id);
  await again.app.send();
  const [left, ...more] = (await freshApp(mine)).observations.list(mine.id);
  assert.deepEqual(more, []);
  assert.deepEqual([left.words, left.followUps.map(each => each.words)], ['Ada led the lab.', ['Spoke with Mum.']]);
  again.app.undo(removed);
  await again.app.send();
  assert.equal((await freshApp(mine)).observations.list(mine.id).length, 2);
});

test('nothing a teacher notes about a student ever reaches a student', async () => {
  const device = await noteApp(mine);
  const words = said('Worried about home.');
  const { observations, progress } = device;
  for (const type of ['strength', 'growth', 'concern', 'note', null])
    observations.add(mine.id, [mine.ada], { words, type });
  const [first] = observations.list(mine.id);
  observations.addFollowUp(mine.id, first.id, { kind: null, words });
  const place = { student: mine.ada, competency: mine.competency };
  progress.setLevel(mine.id, place, { level: 2, reason: words });
  progress.setGoal(mine.id, place, words);
  progress.setSelf(mine.id, { student: mine.ada, term: 1 }, 'COM', { step: 2, words, goal: words });
  device.things.set(mine.id, 'student', mine.ada, { note: words });
  const { id } = device.forms.make(mine.id, { title: 'About Me', isOn: true, questions: [] });
  await device.app.send();
  await server.addReply(mine, { id: randomUUID(), form: id, student: mine.ben, answers: { one: { text: words } } });
  assert.equal((await freshApp(mine)).observations.list(mine.id).length, 5);
  assert.deepEqual(
    observations
      .list(mine.id)
      .map(each => [each.type, each.isPrivate])
      .filter(([, isPrivate]) => isPrivate)
      .map(([type]) => type)
      .sort(),
    ['concern', 'note'],
  );
  for (const student of [mine.ada, mine.ben]) {
    const page = await seenBy(student);
    assert.ok(page.includes('About Me'));
    assert.equal(page.includes(words) && student === mine.ada, false);
  }
  // What Ben sent is his own to read, and nobody else's.
  assert.ok(!(await seenBy(mine.ada)).includes(words));
});

test('a goal, what they said and a level set by hand are each kept, whichever device changed them', async () => {
  const [laptop, phone] = await twoApps(mine);
  const place = { student: mine.ada, competency: mine.competency };
  const [goal, reason] = [said('Plan first.'), said('Seen in talk.')];
  // Neither knows of the other's.
  const first = laptop.progress.setGoal(mine.id, place, goal);
  phone.progress.setLevel(mine.id, place, { level: 3, reason });
  phone.progress.setSaid(mine.id, place, { words: 'Getting there.', confidence: 4 });
  phone.progress.setSelf(mine.id, { student: mine.ada, term: 1 }, 'CT', { step: 3, words: 'I ask why.', goal: '' });
  laptop.progress.setSelf(mine.id, { student: mine.ada, term: 1 }, 'COM', { step: 2, words: '', goal: 'Speak up.' });
  await laptop.app.send();
  await phone.app.send();
  let { progress } = await freshApp(mine);
  let kept = progress.read(mine.id, place);
  assert.deepEqual([kept.goal.words, kept.level.level, kept.level.reason], [goal, 3, reason]);
  assert.deepEqual([kept.said.words, kept.said.confidence, Boolean(kept.level.at)], ['Getting there.', 4, true]);
  const self = progress.selfOf(mine.id, { student: mine.ada, term: 1 });
  assert.deepEqual([self.CT.step, self.COM.goal, self.COL], [3, 'Speak up.', null]);
  assert.equal(progress.selfOf(mine.id, { student: mine.ada, term: 2 }).CT, null);
  assert.equal(progress.read(mine.id, { ...place, student: mine.ben }).goal, null);
  // A level needs a reason. Undoing what started it takes only its own.
  assert.equal(laptop.progress.setLevel(mine.id, place, { level: 1, reason: ' ' }), null);
  laptop.app.undo(first);
  laptop.progress.setLevel(mine.id, place, null);
  const his = { ...place, student: mine.ben };
  const other = laptop.progress.setGoal(mine.id, his, goal);
  laptop.progress.setSaid(mine.id, his, { words: 'Not yet.', confidence: 1 });
  laptop.app.undo(other);
  await laptop.app.send();
  ({ progress } = await freshApp(mine));
  kept = progress.read(mine.id, place);
  assert.deepEqual([kept.goal, kept.level, kept.said.words], [null, null, 'Getting there.']);
  assert.deepEqual([progress.read(mine.id, his).goal, progress.read(mine.id, his).said?.words], [null, 'Not yet.']);
});

test('a student’s answers stay with their questions when the questions are changed, moved or taken out', async () => {
  const device = await noteApp(mine);
  const [one, two] = [randomUUID(), randomUUID()];
  const question = (id, words) => ({ id, words, kind: 'text' });
  const { id } = device.forms.make(mine.id, {
    title: 'Term 1',
    isOn: true,
    questions: [question(one, 'What went well?'), question(two, 'What next?')],
  });
  const checkIn = device.forms.make(mine.id, { title: 'Goal Check-In', kind: 'goal_checkin', parent: id, isOn: true });
  await device.app.send();
  const answer = said('The lab.');
  const answers = { [one]: { text: answer }, [two]: { text: 'Graphs.' } };
  await server.addReply(mine, { id: randomUUID(), form: id, student: mine.ada, answers });
  device.forms.setQuestions(mine.id, id, [question(two, 'What will you do next?')]);
  await device.app.send();
  const { forms } = await freshApp(mine);
  const form = forms.list(mine.id).find(each => each.id === id);
  assert.deepEqual([form.checkIn.id, form.questions.map(each => each.words)], [checkIn.id, ['What will you do next?']]);
  assert.deepEqual(
    form.takenOut.map(each => each.words),
    ['What went well?'],
  );
  const [reply] = forms.replies(mine.id, id);
  assert.deepEqual([reply.student, reply.answers[one].text, reply.answers[two].text], [mine.ada, answer, 'Graphs.']);
  // No device can write what a student said.
  const { outcomes } = await press(fields('reply', reply.id, { answers: {} }));
  assert.equal(outcomes[0].is, 'refused');
  // Off, only the student who sent it still has it.
  device.forms.set(mine.id, id, { isOn: false });
  await device.app.send();
  assert.ok((await seenBy(mine.ada)).includes('Term 1'));
  assert.ok(!(await seenBy(mine.ben)).includes('Term 1'));
});

test('a student’s question is answered once, and is hidden with the grade while the work is taken back', async () => {
  const [laptop, phone] = await twoApps(mine);
  const cell = { student: mine.ada, work: mine.lab };
  await press(fields('class', mine.id, { studentPage: true, returns: 'on_return' }));
  await press([level(mine, mine.ada, 3)]);
  await press([{ ...cell, part: 'return', put: true }]);
  const id = randomUUID();
  await server.addFeedback(mine, { id, ...cell, question: 'Which graph?' });
  for (const { app } of [laptop, phone]) await app.send();
  const answer = said('The second one.');
  laptop.feedback.answer(mine.id, id, answer);
  await laptop.app.send();
  // The phone hasn't heard, and answers later.
  phone.feedback.answer(mine.id, id, 'Any of them.');
  await phone.app.send();
  assert.equal(phone.feedback.of(mine.id, cell).answer.words, answer);
  assert.equal(phone.feedback.of(mine.id, cell).isWaiting, false);
  assert.equal(phone.feedback.answer(mine.id, id, 'Again.'), null);
  assert.ok((await seenBy(mine.ada)).includes(answer));
  assert.ok(!(await seenBy(mine.ben)).includes('Which graph?'));
  await press([{ ...cell, part: 'return', put: false }]);
  assert.ok(!(await seenBy(mine.ada)).includes('Which graph?'));
  await press([{ ...cell, part: 'return', put: true }]);
  assert.ok((await seenBy(mine.ada)).includes(answer));
});

test('a teacher’s own starters, sentences, wording and choices are on every device, whatever class is open', async () => {
  const [laptop, phone] = await twoApps(mine);
  const other = { ...(await addClass(mine.owner)) };
  const words = said('Helped a classmate.');
  const starter = laptop.own.addStarter({ words, type: 'strength', tags: ['engagement'] });
  laptop.own.addStarter({ words: 'Asked a good question.' });
  laptop.own.keepSentence({ words: 'Ada plans well.', slots: ['name'], condition: { level: 3 } });
  laptop.own.setWording('bc:planning', 3, 'Plans on their own.');
  phone.own.setWording('bc:planning', 4, 'Plans for others.');
  laptop.own.choose('studentView', 'grid');
  laptop.observations.add(mine.id, [mine.ada], { words, starter: starter.id });
  laptop.app.server.next = 'offline';
  await assert.rejects(laptop.app.send());
  const again = await laptop.close();
  await again.app.send();
  await phone.app.send();
  phone.own.moveStarter(starter.id, 1);
  await phone.app.send();
  const { own } = await freshApp(other);
  assert.deepEqual(
    own.starters().map(each => each.words),
    ['Asked a good question.', words],
  );
  assert.deepEqual(
    [own.wording('bc:planning', 3), own.wording('bc:planning', 4)],
    ['Plans on their own.', 'Plans for others.'],
  );
  assert.deepEqual([own.choice('studentView'), own.choice('else')], ['grid', null]);
  assert.deepEqual(
    own.sentences().map(each => [each.words, each.condition]),
    [['Ada plans well.', { level: 3 }]],
  );
  assert.deepEqual(await own.uses(), { [starter.id]: 1 });
  // It is no class of theirs.
  assert.deepEqual((await server.classes(mine.owner)).map(each => each.id).sort(), [mine.id, other.id].sort());
});

test('a student deleted for good takes what was noted of them, and a note written since on another device doesn’t bring it back', async () => {
  const [laptop, phone] = await twoApps(mine);
  const words = said('Ada and Ben.');
  const note = device => device.observations.add(mine.id, [mine.ada, mine.ben], { words });
  note(laptop);
  const place = { student: mine.ada, competency: mine.competency };
  laptop.progress.setGoal(mine.id, place, words);
  laptop.forms.make(mine.id, { title: 'About Me', isOn: true });
  await laptop.app.send();
  assert.ok((await seenBy(mine.ada)).includes('About Me'));
  await deleteStudent(mine, mine.ada);
  assert.ok(!(await seenBy(mine.ada)).includes('About Me'));
  note(phone);
  phone.progress.setSaid(mine.id, place, { words, confidence: 1 });
  await phone.app.send();
  const { observations, progress } = await freshApp(mine);
  assert.deepEqual(
    observations.list(mine.id).map(each => each.student),
    [mine.ben, mine.ben],
  );
  assert.equal(progress.read(mine.id, place).said, null);
  assert.equal(phone.app.saving().hasProblem, false);
});
