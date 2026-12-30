// Saves the server can't take, from the device's side (LA2): what is behind one in its class waits its turn, none is
// dropped in silence, and it never comes back over something newer. Order carries meaning: a Return gives what was there
// before it. What a student sees of it is in student-page.test.mjs. The rules are Colin's: CLAUDE.md, rule 5, and
// docs/decisions/2026-12-18-newer-mark-wins.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { markKey, partKey } from '../../layer/change.ts';
import { appFor } from './app.mjs';
import { server } from './server.mjs';
import { addClass, deviceFor, level, makeWorld, stored, words } from './world.mjs';

let stop = () => {};
let mine;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine } = await makeWorld());
});

const at = put => ({ level: put, sign: 0 });
const holds =
  (...ids) =>
  sent =>
    ids.some(id => JSON.stringify(sent).includes(id));

/** The server answers with an error of its own whenever it is sent one of these, until the returned function is called.
    `lands`: it had taken them in all the same. */
function turnDown(app, isBad, { code = 'P0001', lands = false } = {}) {
  const { exchange } = app.server;
  app.server.exchange = async sent => {
    if (sent.changes.some(isBad)) {
      if (lands) await exchange.call(app.server, sent);
      throw Object.assign(new Error('Turned down by the test'), { code });
    }
    return exchange.call(app.server, sent);
  };
  return () => (app.server.exchange = exchange);
}
/** Closes the app and opens it on what the device kept. */
const restart = async (app, isBad) => {
  const again = await app.reopen();
  if (isBad) turnDown(again, isBad);
  return again;
};

test('nothing behind it in its class goes in before it, another class goes on, and all go in, in order, once it can', async () => {
  const other = await addClass(mine.owner);
  const app = await appFor(mine);
  await app.open(other.id);
  turnDown(app, holds('"level":3'));
  app.give(level(mine, mine.ada, 3));
  app.give(level(mine, mine.ada, 4));
  app.give(level(mine, mine.ben, 2));
  app.add(other.id, [level(other, other.ada, 1)]);
  await assert.rejects(app.send(), { code: 'P0001' });
  assert.deepEqual(await stored(other, other.ada, 'level'), at(1));
  app.give(words(mine, mine.ben, 'comment', 'After it'));
  await assert.rejects(app.send());
  for (const [student, part] of [
    [mine.ada, 'level'],
    [mine.ben, 'level'],
    [mine.ben, 'comment'],
  ])
    assert.equal(await stored(mine, student, part), null);

  const again = await restart(app, holds('"level":3'));
  assert.deepEqual([again.see(mine.ada, 'level'), again.see(mine.ben, 'level')], [at(4), at(2)]);
  assert.equal(again.saving().waiting, 4);
  await assert.rejects(again.send());
  const last = await restart(again);
  await last.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(4));
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(2));
  assert.equal(await stored(mine, mine.ben, 'comment'), 'After it');
  assert.equal(last.saving().waiting, 0);
});

test('in at last, it doesn’t come back over a comment typed on another device since, there or on screen', async () => {
  const app = await appFor(mine);
  const [older, newer] = [randomUUID(), randomUUID()];
  turnDown(app, holds(older));
  app.clock.behind = 60_000; // typed a minute ago: how long a save takes to arrive is never that
  app.give(words(mine, mine.ada, 'comment', older));
  app.clock.behind = 0;
  await assert.rejects(app.send());
  const phone = await appFor(mine);
  phone.give(words(mine, mine.ada, 'comment', newer));
  await phone.send();
  app.give(level(mine, mine.ben, 4)); // made after the phone's
  await assert.rejects(app.send());

  const again = await restart(app);
  await again.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), newer);
  assert.equal(again.see(mine.ada, 'comment'), newer);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(4));
  assert.equal(again.saving().waiting, 0);
});

test('its Undo waits with it, so what was undone isn’t there once both are in', async () => {
  const app = await appFor(mine);
  app.give(level(mine, mine.ada, 1));
  await app.send();
  turnDown(app, holds('"level":3'));
  const three = app.give(level(mine, mine.ada, 3));
  await assert.rejects(app.send());
  app.undo(three);
  await assert.rejects(app.send());
  assert.deepEqual(app.see(mine.ada, 'level'), at(1));
  const again = await restart(app);
  await again.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(1));
  assert.deepEqual(again.see(mine.ada, 'level'), at(1));
  assert.equal(again.saving().waiting, 0);
});

test('saves that were in though the server said otherwise are sent again and count once', async () => {
  const app = await appFor(mine);
  const said = randomUUID();
  const right = turnDown(app, () => true, { lands: true });
  app.give(level(mine, mine.ada, 2));
  app.give(words(mine, mine.ada, 'comment', said));
  app.give(level(mine, mine.ben, 2));
  await assert.rejects(app.send());
  await deviceFor(mine.owner, mine).send([{ id: randomUUID(), age: 0, edits: [level(mine, mine.ada, 4)] }]);
  right();
  const again = await restart(app);
  await again.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(4));
  assert.deepEqual(again.see(mine.ada, 'level'), at(4));
  assert.equal(await stored(mine, mine.ada, 'comment'), said);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(2));
  assert.equal(again.saving().waiting, 0);
});

test('a class the server won’t answer for keeps everything as it was, in order', async () => {
  const app = await appFor(mine);
  const { exchange } = app.server;
  app.server.exchange = async () => {
    throw Object.assign(new Error('not your class'), { code: '42501' });
  };
  app.give(level(mine, mine.ada, 3));
  app.give(level(mine, mine.ada, 4));
  await assert.rejects(app.send());
  assert.deepEqual([app.saving().waiting, app.saving().hasProblem], [2, false]);
  app.server.exchange = exchange;
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(4));
  assert.equal(app.saving().waiting, 0);
});

/** Numbers that look random and are the same every run, so a failure can be run again. */
function dice(seed) {
  let state = seed;
  return sides => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * sides);
  };
}

/** The next request is turned down with an error of the server's own, or was taken in and is said not to have been. */
function turnDownNext(app, how) {
  const { exchange } = app.server;
  app.server.exchange = async sent => {
    if (!sent.changes.length) return exchange.call(app.server, sent);
    app.server.exchange = exchange;
    if (how === 'in all the same') await exchange.call(app.server, sent);
    throw Object.assign(new Error('Turned down by the test'), { code: 'P0001' });
  };
}

/** Two devices, pressed a hundred times by these numbers. `isTurnedDown`: some of their saves are. */
async function pressed(room, seed, isTurnedDown) {
  const [roll, luck] = [dice(seed), dice(seed + 1)];
  const apps = [await appFor(room), await appFor(room)];
  const presses = [[], []];
  for (let step = 0; step < 100; step++) {
    const which = roll(2);
    const app = apps[which];
    const student = [room.ada, room.ben][roll(2)];
    const about = { student, work: room.lab };
    const kinds = [
      () => [level(room, student, 1 + roll(4))],
      () => [level(room, room.ada, 1 + roll(4)), level(room, room.ben, 1 + roll(4))],
      () => [level(room, student, null)],
      () => [words(room, student, 'comment', `Words ${step}`), level(room, student, 1 + roll(4))],
      () => [words(room, student, 'status', ['late', 'missing', null][roll(3)])],
      () => [{ ...about, part: roll(2) ? 'cleared' : 'cleared_all', put: true }],
    ];
    const press = presses[which][roll(presses[which].length + 1)];
    app.clock.behind = (100 - step) * 60_000; // a minute between any two, so which is newer is never close
    if (roll(5) === 0 && press) presses[which].push(app.undo(press));
    else presses[which].push(app.give(...kinds[roll(kinds.length)]()));
    app.clock.behind = 0;
    if (roll(3) !== 0) continue;
    const how = [null, 'taken', 'in all the same'][luck(3)];
    if (isTurnedDown && how) turnDownNext(app, how);
    await app.send().catch(() => undefined);
  }
  for (const app of [...apps, ...apps]) await app.send();
  for (const app of apps) assert.equal(app.saving().waiting, 0);
  const fresh = await appFor(room);
  await fresh.send();
  const seen = app =>
    [room.ada, room.ben].map(student =>
      Object.values(app.read(room.id, markKey({ student, work: room.lab })).parts)
        .map(held => [partKey(held), held.put])
        .sort(),
    );
  for (const app of apps) assert.deepEqual(seen(app), seen(fresh));
  return seen(fresh);
}

const SEEDS = Number(process.env.FV_SEEDS) || 3;
for (let seed = 1; seed <= SEEDS; seed++) {
  test(`marks pressed at random end as they would with none turned down (${seed})`, async () => {
    const turnedDown = await pressed(mine, seed, true);
    const { mine: other } = await makeWorld();
    const none = await pressed(other, seed, false);
    const plain = rows => JSON.stringify(rows).replaceAll(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/g, 'id');
    assert.equal(plain(turnedDown), plain(none));
  });
}
