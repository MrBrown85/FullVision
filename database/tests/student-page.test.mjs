// Who can see what: a student's page, through the page's own server. The new database only: Demo Mode's student page has its
// own class. The rules are from docs/plans/student-page-build-plan.md, docs/DECISIONS.md ("Is This You?", five wrong tries, a
// Draft is never seen) and student_submit's functions in migrations/.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, makeDatabase } from '../throwaway.mjs';
import { appFor } from './app.mjs';
import { noteApp } from './note-app.mjs';
import { server } from './server.mjs';
import { fileAt, openPage, phone, printCard } from './student-app.mjs';
import { addClass, addTeacher, change, deviceFor, fields, level, undoOf } from './world.mjs';
import { picture, workApp } from './work-app.mjs';

let stop = () => {};
let mine, laptop;
const BORN = { birthday: '2011-02-03' };
const NUMBER = { student_number: 's 22' };
const press = (...edits) => laptop.send(edits.map(each => change(each)));
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  await press(
    fields('class', mine.id, {
      studentPage: true,
      returns: 'on_return',
      sendWork: true,
      reflect: true,
      showOverall: true,
    }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    fields('person', mine.benPerson, { schoolNumber: 'S-22' }),
  );
});
const said = words => `${words} ${randomUUID()}`;
const pieceOn = (page, id) => page.assessments.find(each => each.id === id) ?? null;

test('a card opens its page to the student it is for, five wrong answers lock it, and a new card shuts the old one', async () => {
  const [ada, ben] = [await printCard(mine, mine.ada), await printCard(mine, mine.ben)];
  const device = phone();
  assert.equal((await device.send('card', { code: ada.code })).student.first_name, 'Ada');
  // Knowing the code isn't enough, and a try from before the right one counts for nothing.
  assert.equal((await device.open(ada.code, NUMBER)).tries_left, 4);
  assert.equal((await device.open(ada.code, BORN)).enrollment_id, mine.ada);
  assert.equal((await phone().open(ada.code, NUMBER)).tries_left, 4);
  const page = device.as(mine.ada);
  assert.equal((await page('page')).student.first_name, 'Ada');
  // One device's page is no other student's, and with no session it is nobody's.
  assert.deepEqual(
    [(await device.as(mine.ben)('page')).error, (await phone().as(mine.ada)('page')).status],
    ['not_found', 400],
  );
  assert.equal((await device.addCard(ben.code, NUMBER)).classes.length, 2);
  assert.equal((await device.as(mine.ben)('page')).student.first_name, 'Ben');
  for (const left of [4, 3, 2, 1]) assert.equal((await phone().open(ben.code, BORN)).tries_left, left);
  assert.equal((await phone().open(ben.code, BORN)).error, 'card_locked');
  assert.equal((await phone().open(ben.code, NUMBER)).error, 'card_locked');
  // Locked, a page already open can be read, and nothing is sent from it.
  assert.equal((await device.as(mine.ben)('page')).ok, true);
  assert.equal((await device.as(mine.ben)('form', { questionnaire_id: randomUUID() })).error, 'card_locked');
  const second = await printCard(mine, mine.ada, ada.card_id);
  assert.equal((await page('page')).error, 'card_stopped');
  assert.equal((await phone().open(second.code, BORN)).ok, true);
  await press(fields('student', mine.ben, { pagePaused: true }));
  assert.equal((await device.as(mine.ben)('page')).error, 'closed');
  // Another teacher can't print a card for them, and Log Out ends it.
  assert.equal(await printCard(mine, mine.ada, second.card_id, await addTeacher()).catch(() => null), null);
  const other = await openPage(await addClassFor(mine), null, BORN).catch(() => null);
  assert.equal(other, null);
  await device.send('done');
  assert.equal((await page('page')).error, 'signed_out');
});
const addClassFor = async room => ({ ...room, ada: randomUUID() });

test('a grade is on the page once it is returned, as it was returned, and hidden while it is Missing or taken back', async () => {
  const page = await openPage(mine, mine.ada, BORN);
  const read = async () => pieceOn(await page('page'), mine.lab);
  const words = said('Clear steps.');
  await press([
    level(mine, mine.ada, 3),
    { student: mine.ada, work: mine.lab, part: 'line', criterion: mine.method, put: words },
  ]);
  assert.deepEqual([(await read()).grade, (await read()).returned_at], [null, null]);
  const cell = { student: mine.ada, work: mine.lab };
  await press([{ ...cell, part: 'return', put: true }]);
  const { grade } = await read();
  assert.deepEqual([grade.criteria[mine.method].value, grade.criteria[mine.method].comment], [3, words]);
  // A change since is a Draft, and stays the teacher's.
  await press([level(mine, mine.ada, 1)]);
  assert.equal((await read()).grade.criteria[mine.method].value, 3);
  await press([{ ...cell, part: 'status', put: 'missing' }]);
  assert.deepEqual([(await read()).status, (await read()).grade], ['NS', null]);
  await press([{ ...cell, part: 'status', put: 'excused' }]);
  assert.deepEqual([(await read()).status, (await read()).grade.criteria[mine.method].value], ['EXC', 3]);
  await press([{ ...cell, part: 'status', put: null }], [{ ...cell, part: 'return', put: false }]);
  assert.deepEqual([(await read()).grade, (await read()).returned_at], [null, null]);
  // A row taken off the rubric is off the page, and a copy of the rubric shows the level under its own row.
  await press([{ ...cell, part: 'return', put: true }]);
  const [copy, row] = [randomUUID(), randomUUID()];
  await press([
    ...fields('rubric', copy, { here: true, name: 'Lab, Again' }),
    ...fields('criterion', row, { here: true, rubric: copy, copyOf: mine.method, name: 'Method' }),
    ...fields('assessment', mine.lab, { rubric: copy }),
  ]);
  assert.deepEqual(Object.keys((await read()).grade.criteria), [row]);
  await press(fields('criterion', row, { here: false }));
  assert.equal((await read()).grade, null);
});

test('a returned grade is still on the page when its work is given a rubric, and one not returned stays off it', async () => {
  const device = await workApp(mine);
  const competency = { competency: mine.competency };
  const { id } = device.work.make(mine.id, { title: 'Talk', scoring: 'levels', competencies: [mine.competency] });
  const rows = device.lab().rows.map(row => ({ ...row, competencies: [mine.competency] }));
  device.rubrics.save(mine.id, { ...device.lab(), rows });
  const put = (student, part, value) => ({ student, work: id, part, ...competency, put: value });
  const words = said('Clear steps.');
  device.app.add(mine.id, [
    put(mine.ada, 'level', { level: 3, sign: 1 }),
    put(mine.ada, 'line', words),
    put(mine.ben, 'level', { level: 2, sign: 0 }),
  ]);
  device.returns.give(mine.id, id, [mine.ada, mine.ben]);
  // Changed since: a Draft, and the teacher's own.
  device.app.add(mine.id, [put(mine.ben, 'level', { level: 4, sign: 0 })]);
  await device.app.send();
  const [ada, ben] = [await openPage(mine, mine.ada, BORN), await openPage(mine, mine.ben, NUMBER)];
  const read = async page => pieceOn(await page('page'), id).grade;
  assert.equal((await read(ada)).tags[mine.competency].value, 3);
  device.work.set(mine.id, id, { rubric: mine.rubric });
  await device.app.send();
  const { criteria } = await read(ada);
  assert.deepEqual(
    [criteria[mine.method].value, criteria[mine.method].modifier, criteria[mine.method].comment],
    [3, 1, words],
  );
  assert.equal(JSON.stringify(await read(ben)).includes('4'), false);
  const { returns } = await deviceFor(mine.owner, mine).catchUp(null);
  const has = student => returns.find(each => each.student === student && each.work === id).given;
  assert.deepEqual([has(mine.ada).length, has(mine.ben).map(each => each.put.level)], [6, [2]]);
});

/** The teacher's own app, with every request turned down that holds one of these, until the returned function is called. */
async function turnedDown(isBad) {
  const app = await appFor(mine);
  const { exchange } = app.server;
  app.server.exchange = async sent => {
    if (sent.changes.some(isBad)) throw Object.assign(new Error('Turned down by the test'), { code: 'P0001' });
    return exchange.call(app.server, sent);
  };
  return { app, right: () => (app.server.exchange = exchange) };
}

test('grades held for Return, and that save turned down: a mark given after it isn’t on the page until it is in', async () => {
  await press(fields('class', mine.id, { returns: 'on_save' }));
  const page = await openPage(mine, mine.ada, BORN);
  const read = async () => pieceOn(await page('page'), mine.lab).grade?.criteria[mine.method].value ?? null;
  await press([level(mine, mine.ada, 2)]);
  assert.equal(await read(), 2);
  const { app, right } = await turnedDown(({ edits }) => edits.some(({ part }) => part === 'returns'));
  app.give(...fields('class', mine.id, { returns: 'on_return' }));
  app.give(level(mine, mine.ada, 1));
  await assert.rejects(app.send());
  assert.equal(await read(), 2);
  right();
  await app.send();
  assert.equal(app.saving().waiting, 0);
  assert.notEqual(await read(), 1);
});

test('Return waits for a mark turned down before it, so the student never gets the old one', async () => {
  const page = await openPage(mine, mine.ada, BORN);
  const read = async () => pieceOn(await page('page'), mine.lab).grade?.criteria[mine.method].value ?? null;
  await press([level(mine, mine.ada, 1)]);
  const { app, right } = await turnedDown(({ edits }) => edits.some(({ put }) => put?.level === 3));
  await app.send(); // it has the 1
  app.give(level(mine, mine.ada, 3));
  app.give({ student: mine.ada, work: mine.lab, part: 'return', put: true });
  await assert.rejects(app.send());
  assert.equal(await read(), null);
  right();
  await app.send();
  assert.equal(await read(), 3);
});

test('work scored another way after it was returned shows what the teacher sees, and the first score once it is changed back', async () => {
  // docs/decisions/2026-12-29-scores-when-the-scoring-changes.md
  const page = await openPage(mine, mine.ada, BORN);
  const cell = { student: mine.ada, work: mine.quiz };
  const read = async () => {
    const { grade } = pieceOn(await page('page'), mine.quiz);
    return grade && [grade.value, grade.out_of ?? null];
  };
  const scoredBy = (scoring, outOf = null) => press(fields('assessment', mine.quiz, { scoring, outOf }));
  const returned = put => press([{ ...cell, part: 'score', put }], [{ ...cell, part: 'return', put: true }]);
  await scoredBy('points', 20);
  for (const [points, complete] of [
    [15, 1],
    [0.5, 1],
    [0, 0],
  ]) {
    await returned({ points, outOf: 18 });
    assert.deepEqual(await read(), [points, 18]);
    await scoredBy('complete');
    assert.deepEqual(await read(), [complete, null]);
    await scoredBy('points', 20);
    assert.deepEqual(await read(), [points, 18]);
  }
  await scoredBy('complete');
  await returned({ complete: true });
  await scoredBy('points', 20);
  assert.equal(await read(), null);
  await scoredBy('complete');
  assert.deepEqual(await read(), [1, null]);
});

test('nothing a student may not see is in any answer their page gets', async () => {
  const device = await workApp(mine);
  const notes = await noteApp(mine);
  const secret = said('Only the teacher’s.');
  const question = randomUUID();
  await press(
    fields('assessment', mine.lab, { takes: ['photos', 'writing'], description: 'On the page' }),
    fields('assessment', mine.quiz, { quiz: { tries: 1, counts: 'best', shows: 'answers', afterDue: 'keep' } }),
    fields('question', question, {
      here: true,
      work: mine.quiz,
      kind: 'short',
      prompt: 'So?',
      answer: { answer: [secret], why: secret },
    }),
    [level(mine, mine.ada, 2), { student: mine.ada, work: mine.lab, part: 'note', put: secret.slice(0, 60) }],
    [{ student: mine.ada, work: mine.lab, part: 'comment', put: secret }],
    [
      { student: mine.ben, work: mine.lab, part: 'comment', put: secret },
      { student: mine.ben, work: mine.lab, part: 'return', put: true },
    ],
    fields('person', mine.benPerson, { lastName: secret }),
    fields('competency', mine.competency, { source: secret }),
  );
  const [hidden, later] = [randomUUID(), randomUUID()];
  const base = { here: true, scoring: 'complete', title: secret };
  await press(
    fields('assessment', hidden, { ...base, isDraft: true, assigned: '2026-12-01' }),
    fields('assessment', later, { ...base, assigned: '2099-01-01' }),
    fields('form', randomUUID(), { here: true, title: secret, isOn: false }),
  );
  notes.observations.add(mine.id, [mine.ada], { words: secret, type: 'concern' });
  notes.progress.setLevel(mine.id, { student: mine.ada, competency: mine.competency }, { level: 2, reason: secret });
  notes.things.set(mine.id, 'student', mine.ada, { note: secret });
  await notes.app.send();
  // A photo Ben sent, marked, and a photo the teacher put in for Ada and marked, not returned.
  await device.app.send();
  const added = await device.handins.add(mine.id, { student: mine.ada, work: mine.lab }, [picture()], 'new');
  assert.ok(added.change);
  await device.app.send();
  await device.files.send();
  const [handin] = device.handins.of(mine.id, { student: mine.ada, work: mine.lab });
  device.markups.save(mine.id, { handin: handin.id, file: handin.files[0].id }, [
    { id: randomUUID(), put: { type: 'note', x: 0.5, y: 0.5, text: secret } },
  ]);
  await server.addHandin(mine, { id: randomUUID(), file: randomUUID(), student: mine.ben });
  await device.app.send();
  const page = await openPage(mine, mine.ada, BORN);
  const works = [mine.lab, mine.quiz, hidden, later].map(id => ({ assessment_id: id }));
  const asked = [
    ...['page', 'work', 'feedback', 'group-work', 'quiz-list', 'forms', 'bulletins'].map(route => [route, {}]),
    ...['markup', 'writing', 'file-links', 'group-links', 'quiz', 'quiz-result'].flatMap(route =>
      works.map(at => [route, at]),
    ),
  ];
  for (const [route, body] of asked) {
    const answer = JSON.stringify(await page(route, body));
    assert.ok(!answer.includes(secret.slice(0, 60)), `${route} told of it`);
    assert.ok(!answer.includes(mine.ben), `${route} named another student`);
    if (body.assessment_id === hidden || body.assessment_id === later) assert.ok(!answer.includes('"url"'), route);
  }
  // It isn't that nothing is there: what they may see is.
  assert.equal(pieceOn(await page('page'), mine.lab).description, 'On the page');
  assert.equal((await page('file-links', works[0])).files.length, 1);
  assert.equal((await page('quiz', works[1])).questions[0].prompt, 'So?');
  // Left out, a piece is off the page unless something of theirs is on it: work sent, not a quiz only opened.
  await press(
    fields('assessment', mine.quiz, { leftOut: [mine.ada] }),
    fields('assessment', mine.lab, { leftOut: [mine.ada] }),
  );
  const { assessments } = await page('page');
  assert.deepEqual(
    assessments.map(each => each.id),
    [mine.lab],
  );
});

test('a student opens the files that are theirs: handouts on a piece they have, and what was posted once all of it is stored', async () => {
  const device = await noteApp(mine);
  const [handout, first, web] = [randomUUID(), randomUUID(), randomUUID()];
  const file = { here: true, type: 'image/jpeg', bytes: 5, sha256: 'a'.repeat(64) };
  await press(
    fields('file', handout, { here: true, work: mine.lab, kind: 'handout', title: 'Chapter 1' }),
    fields('file', first, { ...file, work: mine.lab, partOf: handout, kind: 'page' }),
    fields('file', web, { ...file, work: mine.lab, kind: 'handout', title: 'Notes', type: 'text/html' }),
  );
  const page = await openPage(mine, mine.ada, BORN);
  const handouts = async () =>
    pieceOn(await page('page'), mine.lab).resources.map(each => [each.title, each.kind, each.page_count]);
  assert.deepEqual(await handouts(), []);
  const door = server.door(mine.owner);
  for (const id of [first, web]) await door.put(`${mine.id}/${id}`, new Blob(['bytes']));
  await door.arrived(mine.id, [first, web]);
  assert.deepEqual(
    (await handouts()).sort(),
    [
      ['Chapter 1', 'pdf', 1],
      ['Notes', 'html', null],
    ].sort(),
  );
  const { pages } = await page('handout-links', { resource_id: handout });
  assert.ok(pages[0].url.endsWith(`${mine.id}/${first}`));
  assert.ok((await page('handout-file', { resource_id: web })).url.endsWith(`${mine.id}/${web}`));
  await press(fields('assessment', mine.lab, { isDraft: true }));
  assert.equal((await page('handout-links', { resource_id: handout })).error, 'not_found');

  const blob = new Blob(['page'], { type: 'image/jpeg' });
  const words = said('Map for Friday.');
  const paper = { name: 'Map', kind: 'photo', pages: [{ data: blob, type: 'image/jpeg', sha256: 'c'.repeat(64) }] };
  await device.bulletins.post(mine.id, { words, reactionsOn: true }, [paper]);
  await device.app.send();
  assert.deepEqual((await page('bulletins')).bulletins, []);
  await device.files.send();
  const { bulletins, new: unseen } = await page('bulletins');
  assert.deepEqual([bulletins[0].body, unseen[0].count], [words, 1]);
  const opened = await page('bulletin-files', { bulletin_file_id: bulletins[0].files[0].id });
  assert.ok(opened.pages[0].url.includes(mine.id));
  await page('bulletin-seen', { bulletin_ids: [bulletins[0].id] });
  await page('bulletin-react', { bulletin_id: bulletins[0].id, word: 'heart' });
  const readers = await device.bulletins.readers(mine.id, [bulletins[0].id]);
  assert.deepEqual(
    [Object.keys(readers[bulletins[0].id]), readers[bulletins[0].id][mine.ada].reaction],
    [[mine.ada], 'heart'],
  );
  // Not from another class's page.
  const other = await addClass(mine.owner);
  await deviceFor(mine.owner, other).send([
    change(fields('class', other.id, { studentPage: true })),
    change(fields('person', other.adaPerson, { born: BORN.birthday })),
  ]);
  const theirs = await openPage(other, other.ada, BORN);
  assert.equal((await theirs('bulletin-files', { bulletin_file_id: bulletins[0].files[0].id })).error, 'not_found');
  assert.equal((await theirs('handout-file', { resource_id: web })).error, 'not_found');
  assert.equal(fileAt('https://store.test/none'), undefined);
});

test('the PDF behind a handout, and a quiz question’s picture, open for a student who has the piece and for no one else', async () => {
  const [handout, old, first, second, shown, unused, question] = Array.from({ length: 7 }, () => randomUUID());
  const file = { here: true, bytes: 5, sha256: 'a'.repeat(64), type: 'image/jpeg' };
  const quiz = { tries: 1, counts: 'best', shows: 'answers', showsTotal: true, afterDue: 'keep' };
  await press(
    fields('file', handout, { ...file, work: mine.lab, kind: 'handout', title: 'Chapter 1', type: 'application/pdf' }),
    fields('file', first, { ...file, work: mine.lab, partOf: handout, kind: 'page' }),
    // An older handout has its pages and no PDF.
    fields('file', old, { here: true, work: mine.lab, kind: 'handout', title: 'Chapter 0' }),
    fields('file', second, { ...file, work: mine.lab, partOf: old, kind: 'page' }),
    fields('assessment', mine.quiz, { quiz }),
    fields('file', shown, { ...file, work: mine.quiz, kind: 'picture', title: 'A cell, cut open' }),
    fields('file', unused, { ...file, work: mine.quiz, kind: 'picture', title: 'Not on a question yet' }),
    fields('question', question, {
      here: true,
      work: mine.quiz,
      kind: 'short',
      prompt: 'What is this?',
      points: 1,
      answer: { answer: ['A cell'] },
      body: { picture: shown },
    }),
  );
  const door = server.door(mine.owner);
  const ids = [handout, first, second, shown, unused];
  for (const id of ids) await door.put(`${mine.id}/${id}`, new Blob(['bytes']));
  await door.arrived(mine.id, ids);
  const page = await openPage(mine, mine.ada, BORN);
  const picture = (id, as = page) => as('quiz-picture', { assessment_id: mine.quiz, picture_id: id });
  const pdf = await page('handout-original', { resource_id: handout });
  assert.deepEqual([pdf.original, pdf.title, pdf.url.endsWith(`${mine.id}/${handout}`)], [true, 'Chapter 1', true]);
  assert.deepEqual(await page('handout-original', { resource_id: old }), { status: 200, ok: true, original: false });
  const seen = await picture(shown);
  assert.deepEqual([seen.description, seen.url.endsWith(`${mine.id}/${shown}`)], ['A cell, cut open', true]);
  assert.equal((await picture(unused)).error, 'not_found');

  const other = await addClass(mine.owner);
  await deviceFor(mine.owner, other).send([
    change(fields('class', other.id, { studentPage: true })),
    change(fields('person', other.adaPerson, { born: BORN.birthday })),
  ]);
  const theirs = await openPage(other, other.ada, BORN);
  assert.equal((await theirs('handout-original', { resource_id: handout })).error, 'not_found');
  assert.equal((await picture(shown, theirs)).error, 'not_found');
  await press(fields('assessment', mine.lab, { isDraft: true }), fields('assessment', mine.quiz, { isDraft: true }));
  assert.equal((await page('handout-original', { resource_id: handout })).error, 'not_found');
  assert.equal((await picture(shown)).error, 'not_found');
});

test('the page’s server may run its own functions, and reach no table and nothing of a teacher’s', async () => {
  const may = async what =>
    (await ask(`set role fv_student_submit; select ${what}`).catch(error => error.message)).includes('42501');
  assert.ok(await may('count(*) from fv.card'));
  assert.ok(await may(`fv.student_reads('${mine.ada}')`));
  assert.ok(await may(`public.my_classes()`));
  assert.ok(await may(`student_submit.issue_cards('${mine.owner}', '${mine.id}', '[]', '5a5a5a5a', null)`));
  for (const role of ['anon', 'authenticated', 'fv_teacher_cards'])
    assert.ok(
      (
        await ask(`set role ${role}; select student_submit.page('x', '${mine.ada}', 'x')`).catch(error => error.message)
      ).includes('42501'),
    );
});

test('Undo of a Return, and a page’s own look at a grade, reach the teacher’s devices', async () => {
  const page = await openPage(mine, mine.ada, BORN);
  await press([level(mine, mine.ada, 4)]);
  const given = change([{ student: mine.ada, work: mine.lab, part: 'return', put: true }]);
  await laptop.send([given]);
  await page('seen', { assessment_ids: [mine.lab] });
  const { returns } = await laptop.catchUp(null);
  assert.ok(returns.find(each => each.student === mine.ada && each.work === mine.lab).seenAt);
  await laptop.send([undoOf(given.id)]);
  assert.equal((await page('page')).ok, true);
});
