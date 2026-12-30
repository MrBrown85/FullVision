// Saves, and who can see what: recordings students make alone or in a group. The new database only. The rules are from
// docs/plans/audio-submissions-plan.md and student_submit's rec_ functions in migrations/.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { fileAt, openPage, putFile } from './student-app.mjs';
import { addClass, addStudent, addTeacher, change, deleteStudent, deviceFor, fields, stored } from './world.mjs';
import { workApp } from './work-app.mjs';

const BORN = { birthday: '2011-02-03' };
const sample = name => new Uint8Array(readFileSync(new URL(`../../assets/sample-work/${name}`, import.meta.url)));
const [PAGE, SMALL] = [sample('cell-lab-cece-1.jpg'), sample('cell-lab-cece-1-thumb.jpg')];
const [LAPTOP, PHONE] = ['a-students-laptop', 'a-students-phone'];
let stop = () => {};
let mine, laptop, device, lab, cal, ada, ben, carl;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  cal = await addStudent(mine, 'Cal', { born: BORN.birthday });
  lab = { assessment_id: mine.lab };
  const podcast = { takes: ['recording'], way: 'group', groupWork: 'group', groups: [[mine.ada, mine.ben]] };
  await laptop.send([
    change(fields('class', mine.id, { studentPage: true, returns: 'on_return', sendWork: true })),
    change(fields('person', mine.adaPerson, { born: BORN.birthday })),
    change(fields('person', mine.benPerson, { born: BORN.birthday })),
    change(fields('assessment', mine.lab, podcast)),
  ]);
  device = await workApp(mine);
  [ada, ben, carl] = await Promise.all([mine.ada, mine.ben, cal].map(student => openPage(mine, student, BORN)));
});

/** The start of a real WAV file, and then sound unlike any other. */
const sound = () => new TextEncoder().encode(`RIFF1234WAVE${randomUUID()}`);
const startPart = (as, bytes, name) => {
  const about = { name, ms: 9000, peaks: [], mime: 'audio/wav', bytes: bytes.length };
  return as('rec-part-start', { ...lab, ...about, request_id: randomUUID() });
};
async function record(as, bytes, name = null) {
  const { part_id: part, upload_url: url } = await startPart(as, bytes, name);
  await putFile(url, bytes, 'audio/wav');
  assert.equal((await as('rec-part-finish', { part_id: part })).ok, true);
  return part;
}
const sendIt = (as, request = randomUUID()) => as('rec-send', { ...lab, request_id: request });
/** What the teacher finds in for Ada's group, on a device that has caught up. */
const inFor = async () => {
  await device.app.send();
  return device.handins.of(mine.id, { student: mine.ada, work: mine.lab });
};
const canRead = async (person, file) =>
  (await askAs(person, `select count(*) from storage.objects where name = '${mine.id}/${file}'`)) === '1';

test('a group’s recording is handed in once every part is stored, in the order they left it, and once however often it is sent', async () => {
  const [adas, bens] = [sound(), sound()];
  const intro = await record(ada, adas, 'Intro');
  const late = await startPart(ben, bens, 'Outro');
  assert.equal((await sendIt(ada)).error, 'uploading');
  assert.deepEqual(await inFor(), []);
  await putFile(late.upload_url, bens, 'audio/wav');
  await ben('rec-part-finish', { part_id: late.part_id });
  // Ada's part in two halves, with one second cut from the first, and Ben's between them.
  const { second } = await ada('rec-part-split', { part_id: intro, at: 5000, request_id: randomUUID() });
  await ada('rec-part-update', { part_id: intro, patch: { keep: [[1000, 5000]] } });
  await ben('rec-part-move', { part_id: late.part_id, before_id: second.id });
  const request = randomUUID();
  const sent = await sendIt(ben, request);
  assert.deepEqual([sent.ok, sent.parts, sent.ms], [true, 3, 17000]);
  assert.equal((await sendIt(ben, request)).submission_id, sent.submission_id);
  assert.equal((await sendIt(ada)).error, 'already_sent');
  const [handin, ...more] = await inFor();
  assert.deepEqual([handin.recording.ms, handin.recording.by, more], [17000, mine.ben, []]);
  assert.deepEqual(
    handin.files.map(({ audio }) => [audio.name ?? null, audio.by, audio.keep]),
    [
      ['Intro', mine.ada, [[1000, 5000]]],
      ['Outro', mine.ben, [[0, 9000]]],
      [null, mine.ada, [[5000, 9000]]],
    ],
  );
  assert.deepEqual(
    handin.files.map(({ storedAs }) => fileAt(`https://store.test/${mine.id}/${storedAs}`)),
    [adas, bens, adas],
  );
  // What was handed in stays as it was sent, and the group can take it back and go on with it.
  assert.equal((await ada('rec-part-delete', { part_id: intro })).error, 'already_sent');
  assert.equal((await ada('rec-unsend', lab)).unsent, true);
  assert.deepEqual([(await inFor()).length, (await ben('rec', lab)).parts.length], [0, 3]);
});

test('a link sent in place of a recording is the group’s work, once, and a new one takes its place until marking begins', async () => {
  await laptop.send([change(fields('assessment', mine.lab, { takes: ['recording', 'link'] }))]);
  const url = `https://example.test/${randomUUID()}`;
  const link = (as, more = {}) => as('rec-link', { ...lab, url, request_id: randomUUID(), ...more });
  assert.equal((await link(ada, { url: 'http://example.test/a' })).error, 'https_only');
  assert.equal((await link(ada, { url: 'javascript:alert(1)' })).ok, false);
  assert.deepEqual(await inFor(), []);
  const request = { request_id: randomUUID() };
  const sent = await link(ada, request);
  assert.deepEqual([sent.ok, sent.url], [true, url]);
  assert.equal((await link(ada, request)).submission_id, sent.submission_id);
  const inNow = async () => (await inFor()).map(({ link: { url: at, by } }) => [at, by]);
  assert.deepEqual(await inNow(), [[url, mine.ada]]);
  // One of the group sees it. A classmate outside it doesn't.
  assert.ok(JSON.stringify(await ben('rec', lab)).includes(url));
  assert.ok(!JSON.stringify([await carl('rec', lab), await carl('work')]).includes(url));
  assert.equal((await ben('rec-unsend', lab)).unsent, true);
  assert.deepEqual(await inFor(), []);
  await link(ada);
  const newer = `${url}/again`;
  const bens = { url: newer, request_id: randomUUID() };
  await link(ben, bens);
  assert.deepEqual(await inNow(), [[newer, mine.ben]]);
  device.level(mine.ada, mine.method, 3);
  await device.app.send();
  assert.equal((await link(ada)).error, 'grading_started');
  // Ben’s phone never heard the first answer, and asks again: it is in.
  assert.equal((await link(ben, bens)).ok, true);
  assert.deepEqual(await inNow(), [[newer, mine.ben]]);
});

/** A photo sent, up to its finish. `finish` answers with the server's; `photo` is its id. */
async function photoOnItsWay(as, route) {
  const page = { width: 800, height: 1000, bytes: PAGE.length, thumb_bytes: SMALL.length, from: 'photo' };
  const started = await as(route, { ...lab, request_id: randomUUID(), pages: [page] });
  const [{ file_id: photo, upload_url: whole, thumb_upload_url: small }] = started.files;
  await putFile(whole, PAGE);
  await putFile(small, SMALL);
  const finish = () => as('send-finish', { submission_id: started.submission_id, files: [photo] });
  return { photo, finish };
}
async function sendPhoto(as, route) {
  const { photo, finish } = await photoOnItsWay(as, route);
  const done = await finish();
  assert.equal(done.ok, true, JSON.stringify(done));
  return photo;
}
/** Ada's photo, and beside it the group's recording and a link. Answers with the link and the recording's request. */
async function allThreeIn() {
  await laptop.send([change(fields('assessment', mine.lab, { takes: ['photos', 'recording', 'link'] }))]);
  await sendPhoto(ada, 'send-start');
  await record(ada, sound(), 'Intro');
  await record(ben, sound(), 'Outro');
  const request = randomUUID();
  await sendIt(ada, request);
  const url = `https://example.test/${randomUUID()}`;
  assert.equal((await ada('rec-link', { ...lab, url, request_id: randomUUID() })).ok, true);
  return { url, request };
}
const heardIn = handin =>
  handin.files.filter(each => each.audio).map(each => [each.id, each.audio.name, each.position]);
const pagesIn = handin => handin.files.filter(each => !each.audio).map(each => each.id);
/** What the teacher types beside the recording. */
const typeTranscript = async handin => {
  const transcript = { lang: 'en', lines: [{ at: 0, part: 'Part 1', text: `Typed ${randomUUID()}` }] };
  await laptop.send([change(fields('handin', handin, { transcript }))]);
  return transcript;
};

test('Replace Photos takes the photos’ place only: the recording and the link handed in beside them stay in', async () => {
  const { url, request } = await allThreeIn();
  const [{ id }] = await inFor();
  const transcript = await typeTranscript(id);
  const [first] = await inFor();
  const forBen = async () => {
    const { parts, link } = await ben('rec', lab);
    return [parts.length, link?.url];
  };
  assert.deepEqual([first.transcript, heardIn(first).length, await forBen()], [transcript, 2, [2, url]]);

  const second = await sendPhoto(ada, 'replace');
  const [now, ...more] = await inFor();
  assert.deepEqual([now.recording, now.link, heardIn(now), more], [first.recording, first.link, heardIn(first), []]);
  assert.deepEqual(now.transcript, transcript, 'what the teacher typed of the recording');
  assert.deepEqual(pagesIn(now), [second]);
  assert.deepEqual(await forBen(), [2, url]);
  // It is the same one still: sent again it is answered as it was, and the group can take it back, but not the photo.
  assert.deepEqual([(await sendIt(ada, request)).replayed, (await inFor()).length], [true, 1]);
  assert.equal((await ben('rec-unsend', lab)).unsent, true);
  const [left] = await inFor();
  assert.deepEqual([left.recording ?? null, left.link ?? null, pagesIn(left)], [null, null, [second]]);
  assert.deepEqual(heardIn(left), []);
});

/** Runs both at once, on connections of their own: each is waiting for the class before it is let go, `first` ahead. */
async function atOnce(first, second) {
  const waiting = count => `perform pg_sleep(0.01);
    exit when (select count(*) from pg_locks where not granted) >= ${count};`;
  const until = count => ask(`do $$ begin for i in 1..1000 loop ${waiting(count)} end loop; end $$`);
  const held = ask(`begin; select 1 from fv.class_log where class_id = '${mine.id}' for update;
    do $$ begin for i in 1..1000 loop ${waiting(2)} end loop; end $$; commit;`);
  await ask(`do $$ begin for i in 1..1000 loop perform pg_sleep(0.01);
    exit when exists (select 1 from pg_locks where relation = 'fv.class_log'::regclass and mode = 'RowShareLock'); end loop; end $$`);
  const one = first();
  await until(1);
  const other = second();
  const said = await Promise.all([one, other]);
  await held;
  return said;
}

test('Replace Photos and another save at once, whichever is first: both are in, and nothing else is lost', async () => {
  const newer = () => `https://example.test/${randomUUID()}`;
  for (const isFirst of [true, false]) {
    const together = async other => {
      const { photo, finish } = await photoOnItsWay(ada, 'replace');
      const [a, b] = await atOnce(...(isFirst ? [finish, other] : [other, finish]));
      return { photo, done: isFirst ? a : b, said: isFirst ? b : a };
    };
    const { url } = isFirst ? await allThreeIn() : { url: null };
    const [was] = await inFor();
    if (url) assert.equal(was.link.url, url);

    // One of the group hands in a new link.
    const link = newer();
    const linked = await together(() => ben('rec-link', { ...lab, url: link, request_id: randomUUID() }));
    assert.deepEqual([linked.done.ok, linked.said.ok], [true, true]);
    const [withLink, ...more] = await inFor();
    assert.deepEqual(
      [pagesIn(withLink), withLink.link.url, withLink.recording, heardIn(withLink), more],
      [[linked.photo], link, was.recording, heardIn(was), []],
    );

    // The same photo's finish, sent twice.
    const twice = await photoOnItsWay(ada, 'replace');
    const both = await atOnce(twice.finish, twice.finish);
    assert.deepEqual(
      both.map(({ ok, replayed }) => [ok, replayed]),
      [
        [true, false],
        [true, true],
      ],
    );
    const [once, ...others] = await inFor();
    assert.deepEqual([pagesIn(once), once.link.url, heardIn(once), others], [[twice.photo], link, heardIn(was), []]);
  }

  // One of the group takes the recording and the link back.
  for (const isFirst of [true, false]) {
    if (!isFirst) {
      await sendIt(ada);
      assert.equal((await inFor())[0].recording.by, mine.ada);
    }
    const { photo, finish } = await photoOnItsWay(ada, 'replace');
    const takeBack = () => ben('rec-unsend', lab);
    await atOnce(...(isFirst ? [finish, takeBack] : [takeBack, finish]));
    const [left, ...more] = await inFor();
    assert.deepEqual(
      [pagesIn(left), left.recording ?? null, left.link ?? null, heardIn(left), more],
      [[photo], null, null, [], []],
    );
  }
});

for (const isFirst of [true, false])
  test(`Replace Photos as the teacher grades it, ${isFirst ? 'just before: it is in' : 'just after: it is refused, and nothing has moved'}`, async () => {
    await allThreeIn();
    const [was] = await inFor();
    const { photo, finish } = await photoOnItsWay(ada, 'replace');
    const grade = async () => {
      device.level(mine.ada, mine.method, 2);
      await device.app.send();
    };
    const said = await atOnce(...(isFirst ? [finish, grade] : [grade, finish]));
    const { ok, error } = said[isFirst ? 0 : 1];
    assert.deepEqual([ok, error], isFirst ? [true, undefined] : [false, 'grading_started']);
    const [now, ...more] = await inFor();
    assert.deepEqual(pagesIn(now), isFirst ? [photo] : pagesIn(was));
    assert.deepEqual([now.recording, now.link, heardIn(now), more], [was.recording, was.link, heardIn(was), []]);
    assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 2, sign: 0 });
  });

test('a recording is heard by its group and their teacher, and what the teacher says of it only once it is returned', async () => {
  const theirs = await addClass(await addTeacher());
  const part = await record(ada, sound());
  assert.deepEqual([(await carl('rec', lab)).parts, (await carl('rec-links', lab)).links], [[], {}]);
  for (const route of ['rec-part-delete', 'rec-part-update', 'rec-part-move'])
    assert.equal((await carl(route, { part_id: part, patch: { name: 'Mine' }, before_id: null })).error, 'not_found');
  assert.deepEqual(Object.keys((await ben('rec-links', lab)).links), [part]);
  // The teacher hears nothing that wasn't sent.
  assert.equal(await canRead(mine.owner, part), false);
  await sendIt(ada);
  assert.deepEqual([await canRead(mine.owner, part), await canRead(theirs.owner, part)], [true, false]);
  const [{ id: handin }] = await inFor();
  const said = `Louder ${randomUUID()}`;
  device.markups.save(mine.id, { handin }, [{ id: randomUUID(), put: { at: 1000, text: said } }]);
  await device.app.send();
  const transcript = await typeTranscript(handin);
  assert.deepEqual((await inFor())[0].transcript, transcript);
  const heard = async as => (await as('rec-feedback', lab)).comments.map(({ text }) => text);
  assert.deepEqual([await heard(ada), await heard(ben)], [[], []]);
  device.returns.give(mine.id, mine.lab, [mine.ada, mine.ben]);
  await device.app.send();
  assert.deepEqual([await heard(ada), await heard(ben), await heard(carl)], [[said], [said], []]);
  const all = await Promise.all(['rec', 'rec-list', 'rec-feedback', 'work', 'page'].map(route => ada(route, lab)));
  assert.ok(!JSON.stringify(all).includes(transcript.lines[0].text));
});

test('a recording cut off is there to go on with, on any device of the student who made it and on no one else’s', async () => {
  const take = randomUUID();
  const about = { take_id: take, device: LAPTOP };
  assert.equal((await ada('rec-take-start', { ...lab, ...about, mime: 'audio/wav' })).ok, true);
  const { links } = await ada('rec-take-links', { ...about, from: 0, count: 4 });
  const pieces = links.map(() => sound());
  // The third never came, so only the first two can be joined.
  for (const at of [0, 1, 3]) await putFile(links[at].url, pieces[at], 'application/octet-stream');
  const [found] = (await ada('rec-take-list', { device: LAPTOP })).takes;
  assert.deepEqual([found.take_id, found.pieces, found.landed], [take, 2, 3]);
  const read = await ada('rec-take-read', { take_id: take, device: PHONE });
  assert.deepEqual(
    read.pieces.map(({ url }) => fileAt(url)),
    [pieces[0], pieces[1], pieces[3]],
  );
  // Another device can't begin in its place while it is going on, nor ever without naming it.
  const other = { ...lab, take_id: randomUUID(), device: PHONE, mime: 'audio/wav' };
  assert.equal((await ada('rec-take-start', other)).error, 'elsewhere');
  await ask(`update storage.objects set created_at = now() - interval '2 minutes' where bucket_id = 'student-takes';
    update fv.take set started_at = now() - interval '3 minutes'`);
  assert.equal((await ada('rec-take-start', other)).error, 'take_exists');
  // Not even one in the same group.
  assert.deepEqual((await ben('rec-take-list', { device: PHONE })).takes, []);
  assert.equal((await ben('rec-take-read', { take_id: take, device: PHONE })).error, 'gone');
  assert.equal((await ben('rec-take-drop', { take_id: take })).dropped, false);
  assert.equal((await ada('rec-take-links', { ...about, from: 4, count: 1 })).links.length, 1);
});

test('a student deleted for good is heard in no recording any more, and their classmates still are', async () => {
  const [adas, bens] = [await record(ada, sound()), await record(ben, sound())];
  await ben('rec-part-update', { part_id: bens, patch: { speakers: [mine.ada, mine.ben] } });
  const take = randomUUID();
  assert.equal((await ada('rec-take-start', { ...lab, take_id: take, device: LAPTOP, mime: 'audio/wav' })).ok, true);
  await sendIt(ben);
  await deleteStudent(mine, mine.ada);
  await device.app.send();
  const [handin] = device.handins.of(mine.id, { student: mine.ben, work: mine.lab });
  assert.deepEqual(
    handin.files.map(({ audio }) => [audio.by, audio.speakers]),
    [[mine.ben, [mine.ben]]],
  );
  const kept = ['file', 'recording_part', 'take', 'handin'].map(table =>
    ask(`select count(*) from fv.${table} t where t::text like '%${mine.ada}%'`),
  );
  assert.deepEqual(await Promise.all(kept), ['0', '0', '0', '0']);
  const cleared = await ask(
    `select file_id, folder from fv.file_to_remove where class_id = '${mine.id}' order by folder nulls first`,
  );
  assert.deepEqual(cleared.split('\n'), [`${adas}|`, `${take}|${mine.id}/${mine.lab}/${mine.ada}/${take}/`]);
});
