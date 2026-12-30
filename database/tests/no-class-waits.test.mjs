// One class's trouble holds up no other's marks (S13), from the device's side: a class the server gives no answer for is
// passed over and goes last the next time, no answer for two running is taken for no internet, and a save given up on that
// was in all the same counts once.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { appFor } from './app.mjs';
import { server } from './server.mjs';
import { addClass, level, makeWorld, stored } from './world.mjs';

let stop = () => {};
let rooms;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  const { mine } = await makeWorld();
  rooms = [mine, await addClass(mine.owner), await addClass(mine.owner), await addClass(mine.owner)];
});

const at = put => ({ level: put, sign: 0 });

/** The teacher's app with every class open, and a mark for the first student of each. `asked` takes each class asked about;
    those in `silent` get no answer. */
async function marked() {
  const app = await appFor(rooms[0]);
  for (const { id } of rooms) await app.open(id);
  const [asked, silent] = [[], new Set()];
  const { exchange } = app.server;
  app.server.exchange = async sent => {
    asked.push(rooms.findIndex(({ id }) => id === sent.classId));
    if (silent.has(sent.classId)) throw new Error('no answer');
    return exchange.call(app.server, sent);
  };
  for (const room of rooms) app.add(room.id, [level(room, room.ada, 3)]);
  return { app, asked, silent };
}
const inDatabase = () => Promise.all(rooms.map(room => stored(room, room.ada, 'level')));

test('a class with no answer holds up none of the others, and goes last the next time', async () => {
  const { app, asked, silent } = await marked();
  silent.add(rooms[0].id);
  await assert.rejects(app.send());
  assert.deepEqual(await inDatabase(), [null, at(3), at(3), at(3)]);
  assert.deepEqual([app.saving().waiting, asked], [1, [0, 1, 2, 3]]);
  asked.length = 0;
  silent.clear();
  await app.send();
  assert.deepEqual(asked, [1, 2, 3, 0]);
  assert.deepEqual(await inDatabase(), [at(3), at(3), at(3), at(3)]);
  asked.length = 0;
  await app.send(); // answered, it has its place again
  assert.deepEqual(asked, [0, 1, 2, 3]);
});

test('a class with something to send goes before one only asked for its news', async () => {
  const { app, asked } = await marked();
  await app.send();
  app.add(rooms[2].id, [level(rooms[2], rooms[2].ben, 1)]);
  asked.length = 0;
  await app.send();
  assert.deepEqual(asked, [2, 0, 1, 3]);
});

test('with no internet it stops at the second class, and all are kept and go in later', async () => {
  const { app, asked, silent } = await marked();
  for (const { id } of rooms) silent.add(id);
  await assert.rejects(app.send());
  assert.equal(asked.length, 2);
  assert.equal(app.isOut(), true);
  assert.deepEqual(
    rooms.map(({ id }) => app.hasFailed(id)),
    [true, true, true, true],
  );
  assert.equal(app.saving().waiting, 4);
  silent.clear();
  const again = await app.reopen();
  await again.send();
  assert.deepEqual(await inDatabase(), [at(3), at(3), at(3), at(3)]);
});

test('a save given up on and sent again while the first is still being taken in counts once', async () => {
  const [mine] = rooms;
  const app = await appFor(mine);
  await app.send();
  const { exchange } = app.server;
  let first = null;
  app.server.exchange = async sent => {
    first = exchange.call(app.server, sent);
    app.server.exchange = exchange;
    throw new Error('given up on');
  };
  app.give(level(mine, mine.ada, 2));
  const four = app.give(level(mine, mine.ada, 4));
  await assert.rejects(app.send());
  await Promise.all([first, app.send()]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(4));
  assert.equal(app.saving().waiting, 0);
  app.undo(four); // twice in, one Undo would leave the other
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(2));
});
