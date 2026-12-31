// Saves: what a student sends from their page, and what their teacher does with it. The new database only. The rules are from
// docs/decisions/topics/student-page.md and student_submit's functions in migrations/: nothing is handed in until
// every page is
// stored, a send asked twice is one, a teacher's own pages stay, and nothing changes once marking has begun.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { ask, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { fileAt, openPage, putFile } from './student-app.mjs';
import { addClass, addTeacher, change, deleteStudent, deviceFor, fields, level, undoOf } from './world.mjs';
import { picture, workApp } from './work-app.mjs';

const sample = name => new Uint8Array(readFileSync(new URL(`../../assets/sample-work/${name}`, import.meta.url)));
const [PAGE, SMALL] = [sample('cell-lab-cece-1.jpg'), sample('cell-lab-cece-1-thumb.jpg')];
const photo = { width: 800, height: 1000, bytes: PAGE.length, thumb_bytes: SMALL.length, from: 'photo' };
const BORN = { birthday: '2011-02-03' };
let stop = () => {};
let mine, laptop, device, page, lab;
const press = (...edits) => laptop.send(edits.map(each => change(each)));
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  lab = { assessment_id: mine.lab };
  await press(
    fields('class', mine.id, { studentPage: true, returns: 'on_return', sendWork: true }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    fields('person', mine.benPerson, { born: BORN.birthday }),
    fields('assessment', mine.lab, { takes: ['photos', 'files', 'writing'] }),
  );
  device = await workApp(mine);
  page = await openPage(mine, mine.ada, BORN);
});
const said = words => `${words} ${randomUUID()}`;
/** What the teacher finds in for Ada, on a device that has caught up. */
const inFor = async (student = mine.ada) => {
  await device.app.send();
  return device.handins.of(mine.id, { student, work: mine.lab });
};
const upload = async files => {
  for (const { upload_url: whole, thumb_upload_url: small } of files) {
    await putFile(whole, PAGE);
    await putFile(small, SMALL);
  }
};
/** Starts, puts the files up and finishes. */
async function send(route = 'send-start', more = {}, as = page) {
  const started = await as(route, { ...lab, request_id: randomUUID(), pages: [photo], ...more });
  if (!started.ok) return started;
  await upload(started.files);
  const files = started.files.map(each => each.file_id);
  return as(route === 'revise-start' ? 'revise-finish' : 'send-finish', {
    submission_id: started.submission_id,
    files,
  });
}
const inNow = async (as = page) => (await as('work')).assessments.find(each => each.id === mine.lab).sent;

test('photos are handed in once all of them are stored, and once however often they are sent', async () => {
  const start = { ...lab, request_id: randomUUID(), pages: [photo, photo], note: said('Mine.') };
  const started = await page('send-start', start);
  assert.equal((await page('send-start', start)).submission_id, started.submission_id);
  const finish = { submission_id: started.submission_id, files: started.files.map(each => each.file_id) };
  await upload(started.files.slice(0, 1));
  assert.deepEqual((await page('send-finish', finish)).missing, [started.files[1].file_id]);
  assert.deepEqual([await inNow(), await inFor()], [null, []]);
  await upload(started.files);
  // Nobody else can finish it, or open it.
  const ben = await openPage(mine, mine.ben, BORN);
  assert.equal((await ben('send-finish', finish)).error, 'not_found');
  assert.equal((await page('send-finish', finish)).ok, true);
  assert.equal((await page('send-finish', finish)).replayed, true);
  const [handin, ...more] = await inFor();
  assert.deepEqual([handin.note, handin.isByStudent, handin.files.length, more], [start.note, true, 2, []]);
  assert.ok(handin.files.every(each => each.arrivedAt && each.bytes === PAGE.length));
  // Both get back the page that was sent.
  const { files } = await page('file-links', lab);
  assert.deepEqual(fileAt(files[0].url), PAGE);
  assert.ok(files[0].url.endsWith(`${mine.id}/${handin.files[0].id}`));
  assert.deepEqual((await ben('file-links', lab)).files, []);
});

test('a Replace and an Unsend take only what the student sent, and neither once marking has begun', async () => {
  await send();
  const [first] = await inFor();
  await device.handins.add(mine.id, { student: mine.ada, work: mine.lab }, [picture()], 'add');
  await device.app.send();
  await device.files.send();
  const theirs = first.files[0].id;
  assert.equal((await send('replace')).ok, true);
  let [now, ...more] = await inFor();
  assert.deepEqual([now.files.length, now.files.some(each => each.id === theirs), more], [2, false, []]);
  assert.equal(now.files[1].isByStudent, false);
  assert.deepEqual(await page('unsend', lab).then(({ unsent, kept }) => [unsent, kept]), [true, 1]);
  [now] = await inFor();
  assert.deepEqual([now.isByStudent, now.files.length, now.files[0].isByStudent], [false, 1, false]);
  // Their pages join the teacher's again. Then a level, not returned, and it is the teacher's to mark.
  assert.equal((await send()).pages, 2);
  await press([level(mine, mine.ada, 2)]);
  assert.deepEqual(
    [(await send('replace')).error, (await page('unsend', lab)).error],
    ['grading_started', 'grading_started'],
  );
  assert.equal((await inFor())[0].files.length, 2);
});

test('a revision goes in as the next version, is over once it is returned, and an unsent one can be sent again', async () => {
  await send();
  await press([level(mine, mine.ada, 2)]);
  await device.app.send();
  const cell = { student: mine.ada, work: mine.lab };
  assert.equal((await send('revise-start')).error, 'no_revision');
  device.returns.revise(mine.id, cell, { whatToFix: 'Label the graph.', reviseBy: '2026-12-01', criteria: [] });
  await device.app.send();
  const asked = async () => (await page('feedback')).assessments[0].revision;
  assert.deepEqual([(await asked()).state, (await asked()).what_to_fix], ['open', 'Label the graph.']);
  const { asked_at: when } = await asked();
  assert.equal((await send('revise-start')).version, 2);
  assert.equal((await page('revise-unsend', lab)).unsent, true);
  assert.deepEqual([(await asked()).state, (await inFor()).length], ['open', 1]);
  assert.equal((await send('revise-start')).late, true);
  assert.deepEqual([(await asked()).state, (await inFor()).map(each => each.version)], ['sent', [2, 1]]);
  await press([level(mine, mine.ada, 4)]);
  assert.deepEqual([(await asked()).state, (await page('revise-unsend', lab)).error], ['grading', 'grading_started']);
  await device.app.send();
  device.returns.give(mine.id, mine.lab, [mine.ada]);
  await device.app.send();
  assert.deepEqual([(await asked()).state, (await asked()).asked_at], ['returned', when]);
  assert.equal((await asked()).first_grade.criteria[mine.method].value, 2);
  assert.equal((await send('revise-start')).error, 'no_revision');
});

test('writing saved on two devices loses nothing, and what a teacher unsubmits is the student’s to go on with', async () => {
  const words = said('My essay.');
  const body = text => ({ v: 1, blocks: [{ t: 'p', c: [{ x: text }] }] });
  const save = (text, rev) => page('writing-save', { ...lab, body: body(text), base_rev: rev });
  assert.equal((await save('Begun.', 0)).rev, 1);
  assert.equal((await save(words, 1)).rev, 2);
  assert.equal((await save(words, 1)).replayed, true);
  // The other device still has the first: it is told, and given what is there.
  const other = await save('Older.', 1);
  assert.deepEqual([other.error, other.draft.body], ['changed', body(words)]);
  const sent = { ...lab, intent: 'new', pages: [], draft_rev: 2, request_id: randomUUID() };
  assert.equal((await page('writing-send', { ...sent, draft_rev: 1 })).error, 'draft_changed');
  assert.equal((await page('writing-send', sent)).ok, true);
  const read = () => page('writing', lab);
  assert.deepEqual([(await read()).draft, (await read()).sent[0].body], [null, body(words)]);
  const [handin] = await inFor();
  assert.deepEqual(handin.writing, body(words));
  // The teacher pins a comment, which waits for the Return.
  const comment = { start: 0, end: 2, text: said('Whose?') };
  device.markups.save(mine.id, { handin: handin.id }, [{ id: randomUUID(), put: comment }]);
  await device.app.send();
  assert.deepEqual((await read()).sent[0].comments, []);
  device.returns.give(mine.id, mine.lab, [mine.ada]);
  await device.app.send();
  assert.deepEqual((await read()).sent[0].comments, [comment]);
  const removed = device.handins.remove(mine.id, handin.id);
  await device.app.send();
  assert.deepEqual([(await read()).draft.body, (await read()).sent], [body(words), []]);
  await laptop.send([undoOf(removed)]);
  assert.equal((await read()).sent.length, 1);
});

test('a document is kept as it was sent, and one the server can’t take is not handed in', async () => {
  const bytes = new Uint8Array(readFileSync(new URL('../../tests/fixtures/doc/textutil-letter.doc', import.meta.url)));
  const start = () =>
    page('file-start', { ...lab, intent: 'new', kind: 'doc', bytes: bytes.length, request_id: randomUUID() });
  const bad = await start();
  await putFile(bad.upload_url, new Uint8Array(bytes.length), 'application/msword');
  assert.equal((await page('file-finish', { submission_id: bad.submission_id })).ok, false);
  assert.deepEqual(await inFor(), []);
  const good = await start();
  await putFile(good.upload_url, bytes, 'application/msword');
  assert.equal((await page('file-finish', { submission_id: good.submission_id })).ok, true);
  const [{ files }] = await inFor();
  assert.deepEqual([files.length, files[0].kind, files[0].bytes], [1, 'original', bytes.length]);
  assert.deepEqual(fileAt(`https://store.test/${mine.id}/${files[0].id}`), bytes);
  // What went up for the one that wasn't is left for whoever clears the bucket.
  assert.equal(await ask(`select count(*) from fv.file_to_remove where class_id = '${mine.id}'`), '1');
});

test('the Word file writing came from is kept with it, once, for the teacher, and one that is no Word file is not', async () => {
  const bytes = new Uint8Array(
    readFileSync(new URL('../../tests/fixtures/docx/mac-word-letter.docx', import.meta.url)),
  );
  const words = { v: 1, blocks: [{ t: 'p', c: [{ x: said('My letter.') }] }] };
  await page('writing-save', { ...lab, body: words, base_rev: 0 });
  const sent = await page('writing-send', { ...lab, intent: 'new', pages: [], draft_rev: 1, request_id: randomUUID() });
  const about = { submission_id: sent.submission_id };
  const start = (as = page) => as('original-start', { ...about, bytes: bytes.length });
  const finish = (as = page) => as('original-finish', about);
  const originals = async () => (await inFor())[0].files.filter(({ kind }) => kind === 'original');
  const toClear = () => ask(`select count(*) from fv.file_to_remove where class_id = '${mine.id}'`);

  await putFile((await start()).upload_url, new Uint8Array(bytes.length), 'application/msword');
  assert.equal((await finish()).error, 'not_word');
  assert.deepEqual([await originals(), await toClear()], [[], '1']);

  const { upload_url: url } = await start();
  assert.equal((await finish()).error, 'missing');
  await putFile(url, bytes, 'application/msword');
  // A classmate can neither begin one on it nor finish it.
  const ben = await openPage(mine, mine.ben, BORN);
  assert.deepEqual([(await start(ben)).error, (await finish(ben)).error], ['not_found', 'not_found']);
  assert.equal((await finish()).bytes, bytes.length);
  assert.equal((await start()).error, 'has_original');
  const [kept, ...more] = await originals();
  assert.deepEqual([kept.bytes, more], [bytes.length, []]);
  assert.deepEqual(fileAt(`https://store.test/${mine.id}/${kept.id}`), bytes);
  // What is kept is not among what is to be cleared.
  assert.equal(await toClear(), '1');
});

test('work is late after its due date, closed after its last day, and never taken where none was asked for', async () => {
  const set = puts => press(fields('assessment', mine.lab, puts));
  await set({ due: '2026-12-01', afterDue: 'keep' });
  assert.equal((await send()).late, true);
  await page('unsend', lab);
  await set({ afterDue: 'stop' });
  assert.deepEqual([(await send()).error, (await inFor()).length], ['work_closed', 0]);
  // Started while it was open, it can still be finished.
  await set({ due: null, afterDue: 'keep', takes: ['writing'] });
  assert.equal((await send()).error, 'kind_off');
  await set({ takes: [] });
  assert.equal((await send()).error, 'not_taking_work');
  await press(fields('class', mine.id, { sendWork: false }));
  assert.equal((await send()).error, 'send_off');
  assert.deepEqual(await inFor(), []);
});

test('in a group each is asked for their own revision, and a classmate’s is not theirs', async () => {
  await press(fields('assessment', mine.lab, { way: 'group', groupWork: 'group', groups: [[mine.ada, mine.ben]] }));
  const ben = await openPage(mine, mine.ben, BORN);
  await send();
  await send('send-start', {}, ben);
  await device.app.send();
  const cellOf = student => ({ student, work: mine.lab });
  const ask = { whatToFix: 'Label it.', reviseBy: null, criteria: [] };
  device.returns.revise(mine.id, cellOf(mine.ben), ask);
  await device.app.send();
  assert.equal((await send('revise-start', {}, ben)).version, 2);
  await device.app.send();
  // Ada has sent one, and Ben two. It is her first she is asked to do again, and his second is not hers.
  device.returns.revise(mine.id, cellOf(mine.ada), ask);
  await device.app.send();
  const { first_version, state } = (await page('feedback')).assessments[0].revision;
  assert.deepEqual([first_version, state], [1, 'open']);
  const states = [mine.ada, mine.ben].map(student => device.returns.revisionOf(mine.id, cellOf(student)).state);
  assert.deepEqual(states, ['open', 'sent']);
});

test('a student deleted for good leaves nothing they were writing or sending, and their page opens no more', async () => {
  const words = said('Not sent yet.');
  await page('writing-save', { ...lab, body: { v: 1, blocks: [{ t: 'p', c: [{ x: words }] }] }, base_rev: 0 });
  const started = await page('send-start', { ...lab, request_id: randomUUID(), pages: [photo], note: words });
  await upload(started.files);
  await deleteStudent(mine, mine.ada);
  assert.equal((await page('page')).error, 'not_found');
  const left = await ask(`select string_agg(c.relname, ', ') from pg_class c
    where c.relnamespace = 'fv'::regnamespace and c.relkind = 'r' and (xpath('count(//row)', query_to_xml(format(
      'select 1 from fv.%I t where t::text ~ %L', c.relname, '${words}|${started.submission_id}'), false, false, '')))[1]::text <> '0'`);
  assert.equal(left.trim(), '');
  assert.equal(await ask(`select count(*) from fv.student_session_place where student_id = '${mine.ada}'`), '0');
  const [{ file_id: file }] = started.files;
  assert.equal(await ask(`select count(*) from fv.file_to_remove where file_id = '${file}'`), '1');
});
