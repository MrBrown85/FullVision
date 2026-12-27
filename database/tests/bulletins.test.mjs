// Saves, and who can see what: bulletins. The rules are from docs/plans/bulletins-plan.md and today's post_bulletin,
// show_bulletin_again and student_submit.bulletins (a bulletin with files is seen once every one of them is stored; one
// shown again comes back to whoever hasn't seen it).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { freshApp, noteApp, twoApps } from './note-app.mjs';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deviceFor, fields } from './world.mjs';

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
const onPage = async (student, room = mine) => (await server.studentReads(room, student)).bulletins;
const wordsFor = async (student, room) => (await onPage(student, room)).map(each => each.words);
const page = () => ({
  data: new Blob([randomUUID()], { type: 'image/jpeg' }),
  type: 'image/jpeg',
  sha256: 'a'.repeat(64),
});

test('a bulletin posted with no internet is posted once, and nobody sees it before every page of its file is stored', async () => {
  const device = await noteApp(mine);
  const words = said('Field trip forms.');
  const files = [{ name: 'Form', kind: 'pdf', pages: [page(), page()] }];
  const { id } = await device.bulletins.post(mine.id, { words, link: 'https://example.com', reactionsOn: true }, files);
  device.app.server.next = 'lost';
  await assert.rejects(device.app.send());
  const again = await device.close();
  assert.equal(again.bulletins.list(mine.id)[0].isPosted, false);
  await again.app.send();
  assert.deepEqual(await wordsFor(mine.ada), []);
  await again.files.send();
  assert.deepEqual(await wordsFor(mine.ada), [words]);
  const [found, ...more] = (await freshApp(mine)).bulletins.list(mine.id);
  assert.deepEqual([found.id, found.words, found.isPosted, more], [id, words, true, []]);
  assert.deepEqual(
    found.files.map(each => [each.name, each.kind, each.pages.length]),
    [['Form', 'pdf', 2]],
  );
  // A hand-in's 30 pages are its own limit: the pages of bulletins aren't counted together.
  const long = () => [{ name: 'Guide', kind: 'pdf', pages: Array.from({ length: 16 }, page) }];
  const guides = [
    await again.bulletins.post(mine.id, { words }, long()),
    await again.bulletins.post(mine.id, { words }, long()),
  ];
  await again.app.send();
  await again.files.send();
  assert.equal((await onPage(mine.ada)).length, 3);
  for (const guide of guides) again.bulletins.remove(mine.id, guide.id);
  await again.app.send();
  // Not another class's, and not once it is deleted.
  const other = await addClass(mine.owner);
  assert.deepEqual(await wordsFor(other.ada, other), []);
  const removed = again.bulletins.remove(mine.id, id);
  await again.app.send();
  assert.deepEqual(await wordsFor(mine.ada), []);
  again.app.undo(removed);
  await again.app.send();
  assert.deepEqual(await wordsFor(mine.ada), [words]);
});

test('one shown again comes back to those who have not seen it, and each reaction is known to the teacher alone', async () => {
  const [laptop, phone] = await twoApps(mine);
  const post = async words => (await laptop.bulletins.post(mine.id, { words, reactionsOn: true }, [])).id;
  const first = await post('Bring goggles.');
  await laptop.app.send();
  await post('Library today.');
  await laptop.app.send();
  await server.see(mine, { bulletin: first, student: mine.ada, reaction: 'heart' });
  await phone.app.send();
  phone.bulletins.remind(mine.id, first, []);
  await phone.app.send();
  assert.deepEqual(await wordsFor(mine.ada), ['Bring goggles.', 'Library today.']);
  assert.deepEqual(await wordsFor(mine.ben), ['Library today.', 'Bring goggles.']);
  const readers = await laptop.bulletins.readers(mine.id, [first]);
  assert.deepEqual(Object.keys(readers[first]), [mine.ada]);
  assert.equal(readers[first][mine.ada].reaction, 'heart');
  const own = (await onPage(mine.ada)).find(each => each.id === first);
  assert.deepEqual([own.reaction, Boolean(own.seenAt)], ['heart', true]);
  assert.ok(!JSON.stringify(await onPage(mine.ben)).includes('heart'));
});

test('an edit made on one device and a pin on another are both kept, and work still a Draft is not named to students', async () => {
  const [laptop, phone] = await twoApps(mine);
  const about = { kind: 'reminder', words: 'Quiz Friday.', isPinned: true, pinnedUntil: '2099-01-29', work: mine.lab };
  const { id } = await laptop.bulletins.post(mine.id, about, []);
  await laptop.app.send();
  await phone.app.send();
  await laptop.bulletins.set(mine.id, id, { words: 'Quiz Monday.' });
  await phone.bulletins.set(mine.id, id, { isPinned: false });
  await phone.app.send();
  await laptop.app.send();
  const [found] = (await freshApp(mine)).bulletins.list(mine.id);
  assert.deepEqual([found.words, found.isPinned, Boolean(found.editedAt)], ['Quiz Monday.', false, true]);
  const [theirs] = await onPage(mine.ada);
  assert.deepEqual([theirs.isPinned, theirs.work], [false, mine.lab]);
  await deviceFor(mine.owner, mine).send([change(fields('assessment', mine.lab, { isDraft: true }))]);
  assert.equal((await onPage(mine.ada))[0].work ?? null, null);
  // A file added later is not seen before it is stored, and one taken off is seen no more.
  const paper = name => ({ name, kind: 'photo', pages: [page()] });
  await laptop.bulletins.set(mine.id, id, {}, [paper('Map')]);
  await laptop.app.send();
  assert.deepEqual(await onPage(mine.ada), []);
  await laptop.files.send();
  const [{ files }] = laptop.bulletins.list(mine.id);
  await laptop.bulletins.set(mine.id, id, {}, [...files, paper('Route')]);
  await laptop.files.send();
  await laptop.bulletins.set(mine.id, id, {}, laptop.bulletins.list(mine.id)[0].files.slice(1));
  await laptop.app.send();
  assert.deepEqual(
    (await onPage(mine.ada))[0].files.map(each => each.name),
    ['Route'],
  );
  // Nothing to say is no bulletin.
  assert.equal(await laptop.bulletins.set(mine.id, id, { words: '' }, []), null);
  assert.equal(await laptop.bulletins.post(mine.id, { words: ' ' }, []), null);
});
