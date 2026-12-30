// Saves the server can't take, from the device's side (LA2): the rest go in, none is dropped in silence, and one tried
// again later never comes back over something newer. The rules are Colin's: CLAUDE.md, rule 5, and
// docs/decisions/2026-12-18-newer-mark-wins.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { markKey, partKey } from '../../layer/change.ts';
import { appFor } from './app.mjs';
import { server } from './server.mjs';
import { picture, workApp } from './work-app.mjs';
import { deviceFor, level, makeWorld, newStudent, stored, words } from './world.mjs';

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

test('one save the server can’t take holds up none behind it, stays in sight, and goes in once it can', async () => {
  const app = await appFor(mine);
  const said = randomUUID();
  turnDown(app, holds(said));
  app.give(words(mine, mine.ada, 'comment', said));
  app.give(level(mine, mine.ada, 3));
  app.give(level(mine, mine.ben, 4));
  await assert.rejects(app.send());
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(3));
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(4));
  assert.equal(await stored(mine, mine.ada, 'comment'), null);
  assert.equal(app.see(mine.ada, 'comment'), said);
  assert.deepEqual([app.saving().waiting, app.saving().hasProblem], [1, true]);

  const closed = await restart(app, holds(said));
  assert.equal(closed.see(mine.ada, 'comment'), said);
  assert.equal(closed.saving().hasProblem, true);
  closed.give(level(mine, mine.ben, 2));
  await closed.send();
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(2));

  const again = await restart(closed);
  await again.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), said);
  assert.deepEqual([again.saving().waiting, again.saving().hasProblem], [0, false]);
});

test('tried again, it doesn’t come back over a comment typed on another device since, there or on screen', async () => {
  const app = await appFor(mine);
  const [older, newer] = [randomUUID(), randomUUID()];
  turnDown(app, holds(older));
  app.give(words(mine, mine.ada, 'comment', older));
  await assert.rejects(app.send());
  const phone = await appFor(mine);
  phone.give(words(mine, mine.ada, 'comment', newer));
  await phone.send();
  // What this device does next is dated after the phone's.
  app.give(level(mine, mine.ben, 4));
  await app.send();
  assert.equal(app.see(mine.ada, 'comment'), newer);

  const again = await restart(app);
  await again.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), newer);
  assert.equal(again.see(mine.ada, 'comment'), newer);
  assert.equal(again.saving().waiting, 0);
});

test('marked again in part, what was marked again stands and the rest still goes in', async () => {
  const app = await appFor(mine);
  turnDown(app, ({ edits }) => edits.length === 2);
  app.give(level(mine, mine.ada, 3), level(mine, mine.ben, 3));
  await assert.rejects(app.send());
  app.give(level(mine, mine.ada, null)); // back to what it was before
  await app.send();
  assert.equal(app.see(mine.ada, 'level'), null);
  assert.deepEqual(app.see(mine.ben, 'level'), at(3));
  assert.equal(app.saving().waiting, 1);

  const again = await restart(app);
  await again.send();
  assert.equal(await stored(mine, mine.ada, 'level'), null);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(3));
});

test('it is let go once later marks cover all it set, and not before', async () => {
  const app = await appFor(mine);
  const said = randomUUID();
  turnDown(app, ({ edits }) => edits.length === 2);
  app.give(level(mine, mine.ada, 3), words(mine, mine.ada, 'comment', said));
  await assert.rejects(app.send());
  // Clear Score takes the level and leaves the comment.
  app.give({ student: mine.ada, work: mine.lab, part: 'cleared', put: true });
  await app.send();
  assert.equal(app.see(mine.ada, 'level'), null);
  assert.equal(app.see(mine.ada, 'comment'), said);
  assert.equal(app.saving().waiting, 1);
  const again = randomUUID();
  app.give(words(mine, mine.ada, 'comment', again));
  await app.send();
  assert.deepEqual([app.saving().waiting, app.saving().hasProblem], [0, false]);

  const later = await restart(app);
  await later.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), again);
  assert.equal(await stored(mine, mine.ada, 'level'), null);
});

test('a new student who can’t go in keeps their marks waiting with them, and all go in later', async () => {
  const app = await appFor(mine);
  const [kai, person] = [randomUUID(), randomUUID()];
  turnDown(app, holds(person));
  app.give(...newStudent(kai, person, { firstName: 'Kai' }));
  app.give(level(mine, kai, 2));
  app.give(level(mine, mine.ada, 4));
  await assert.rejects(app.send());
  app.give(words(mine, kai, 'comment', 'Joined late'));
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(4));
  assert.deepEqual(app.see(kai, 'level'), at(2));
  assert.equal(app.saving().waiting, 3);

  const again = await restart(app);
  await again.send();
  assert.deepEqual(await stored(mine, kai, 'level'), at(2));
  assert.equal(await stored(mine, kai, 'comment'), 'Joined late');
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
  await app.send();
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

test('the server’s passing trouble sets nothing aside, until the same save has met it five times', async () => {
  const app = await appFor(mine);
  const said = randomUUID();
  const right = turnDown(app, holds(said), { code: '57014' });
  app.give(words(mine, mine.ada, 'comment', said));
  for (let time = 0; time < 4; time++) await assert.rejects(app.send());
  assert.equal(app.saving().hasProblem, false);
  right();
  await app.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), said);

  const more = randomUUID();
  turnDown(app, holds(more), { code: '57014' });
  app.give(words(mine, mine.ada, 'comment', more));
  app.give(level(mine, mine.ben, 1));
  for (let time = 0; time < 5; time++) await assert.rejects(app.send());
  await app.send();
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(1));
  assert.equal(app.see(mine.ada, 'comment'), more);
  assert.equal(app.saving().hasProblem, true);
});

test('while the whole server is down nothing is counted against a save, however long that lasts', async () => {
  const app = await appFor(mine);
  const said = randomUUID();
  app.give(words(mine, mine.ada, 'comment', said));
  const { exchange } = app.server;
  app.server.exchange = async () => {
    throw Object.assign(new Error('the database is starting up'), { code: '57P03' });
  };
  for (let time = 0; time < 12; time++) await assert.rejects(app.send());
  app.server.exchange = exchange;
  app.give(level(mine, mine.ben, 3));
  // Back, and slow at first: once isn't five times.
  const right = turnDown(app, holds(said), { code: '57014' });
  await assert.rejects(app.send());
  assert.equal(app.saving().hasProblem, false);
  right();
  await app.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), said);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), at(3));
});

test('undone, the mark that took its place gives it back', async () => {
  const app = await appFor(mine);
  const right = turnDown(app, holds('"level":3'));
  app.give(level(mine, mine.ada, 3));
  await assert.rejects(app.send());
  const four = app.give(level(mine, mine.ada, 4));
  await app.send();
  assert.equal(app.saving().waiting, 0);
  app.undo(four);
  assert.deepEqual(app.see(mine.ada, 'level'), at(3));
  right();
  app.tryAside();
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(3));
  assert.deepEqual(app.see(mine.ada, 'level'), at(3));
});

test('photos of work that can’t go in wait on the device with it, hold up no others, and go up once it is in', async () => {
  const laptop = await workApp(mine);
  const cell = student => ({ student, work: mine.lab });
  const right = turnDown(laptop.app, holds(mine.ada));
  await laptop.handins.add(mine.id, cell(mine.ada), [picture()], 'new');
  await laptop.handins.add(mine.id, cell(mine.ben), [picture()], 'new');
  await assert.rejects(laptop.files.send());
  await laptop.files.send();
  const seen = async student => {
    const other = await workApp(mine);
    return other.handins.latest(mine.id, cell(student))?.files.length ?? 0;
  };
  assert.deepEqual([await seen(mine.ada), await seen(mine.ben)], [0, 1]);
  const here = await laptop.files.waiting();
  assert.equal(here.length, 1);
  // Signing out counts it once: the change is what waits.
  assert.deepEqual([laptop.files.left(), laptop.app.saving().waiting], [0, 1]);

  right();
  laptop.app.tryAside();
  await laptop.files.send();
  assert.equal(await seen(mine.ada), 1);
  assert.equal((await laptop.files.waiting()).length, 0);
  assert.equal(laptop.app.saving().waiting, 0);
});

test('undone while something newer waits, what comes back isn’t shown over it', async () => {
  const app = await appFor(mine);
  turnDown(app, holds('"level":3'));
  app.give(level(mine, mine.ada, 3));
  await assert.rejects(app.send());
  const four = app.give(level(mine, mine.ada, 4));
  await app.send();
  app.give(level(mine, mine.ada, 2));
  app.undo(four);
  assert.deepEqual(app.see(mine.ada, 'level'), at(2));
  assert.deepEqual((await app.reopen()).see(mine.ada, 'level'), at(2));
  await app.send();
  assert.deepEqual(app.see(mine.ada, 'level'), at(2));
  assert.deepEqual(await stored(mine, mine.ada, 'level'), at(2));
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
    const isLast = sent.changes.length === 1;
    if (isLast) app.server.exchange = exchange;
    if (how === 'in all the same') await exchange.call(app.server, sent);
    throw Object.assign(new Error('Turned down by the test'), { code: 'P0001' });
  };
}

/** Two devices, pressed a hundred times by these numbers. `isTurnedDown`: some of their saves are, and are tried again. */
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
    const how = [null, 'taken', 'in all the same', 'try'][luck(4)];
    if (isTurnedDown && how === 'try') app.tryAside();
    else if (isTurnedDown && how) turnDownNext(app, how);
    await app.send().catch(() => undefined);
  }
  for (const app of [...apps, ...apps, ...apps]) {
    app.tryAside();
    await app.send().catch(() => undefined);
  }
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
