// Saves, from the device's side: what a teacher typed reaches the database once, whatever the internet does, and what
// they see is what is stored. The server is the real new database on this computer.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { openChanges } from '../../layer/changes.ts';
import { markKey, partKey } from '../../layer/change.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { ask, askAs, makeDatabase, quoted } from '../throwaway.mjs';
import { addAdult, hoursAgo, level, makeWorld, stored, words } from './world.mjs';

let stop = () => {};
let mine;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine } = await makeWorld());
});

/** The new database as a person's server. `next` makes the next request fail: 'offline', or 'lost' once it has landed. */
function serverFor(person) {
  const server = {
    next: null,
    async exchange({ device, classId, since, changes }) {
      const fault = server.next;
      server.next = null;
      if (fault === 'offline') throw new Error('no internet');
      const sent = `${quoted(JSON.stringify(changes))}::jsonb`;
      const answer = await askAs(
        person,
        `select public.exchange('${device}', '${classId}', ${since ?? 'null'}, ${sent})`,
      );
      if (fault === 'lost') throw new Error('the answer was lost');
      return JSON.parse(answer);
    },
  };
  return server;
}

/** The app on one device. `reopen` closes it and opens it again on what the device kept. */
async function appFor(person, store = memoryStore(randomUUID())) {
  const server = serverFor(person);
  const clock = { behind: 0 };
  const changes = openChanges({ server, store, now: () => Date.now() - clock.behind, newId: randomUUID });
  await changes.open(mine.id);
  const see = (student, part) =>
    Object.values(changes.read(mine.id, markKey({ student, work: mine.lab })).parts).find(each => each.part === part)
      ?.put ?? null;
  return Object.assign(changes, {
    server,
    clock,
    see,
    give: (...edits) => changes.add(mine.id, edits),
    reopen: () => appFor(person, store),
  });
}
const three = { level: 3, sign: 0 };
const four = { level: 4, sign: 0 };

test('a level given offline shows at once, outlives closing the app, and is stored when the internet is back', async () => {
  const app = await appFor(mine.owner);
  app.server.next = 'offline';
  app.give(level(mine, mine.ada, 3));
  assert.deepEqual(app.see(mine.ada, 'level'), three);
  await assert.rejects(app.send());
  const again = await app.reopen();
  assert.deepEqual(again.see(mine.ada, 'level'), three);
  assert.equal(await stored(mine, mine.ada, 'level'), null);
  await again.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
  assert.equal(again.saving().waiting, 0);
});

test('a comment whose answer was lost does not come back over the one typed on another device since', async () => {
  const [app, phone] = [await appFor(mine.owner), await appFor(mine.owner)];
  const [old, newer] = [randomUUID(), randomUUID()];
  app.give(words(mine, mine.ada, 'comment', old));
  app.server.next = 'lost';
  await assert.rejects(app.send());
  phone.give(words(mine, mine.ada, 'comment', newer));
  await phone.send();
  await app.send();
  assert.equal(await stored(mine, mine.ada, 'comment'), newer);
  assert.equal(app.see(mine.ada, 'comment'), newer);
});

test('a mark made offline hours ago does not replace one made since on another device', async () => {
  const [app, phone] = [await appFor(mine.owner), await appFor(mine.owner)];
  app.clock.behind = hoursAgo(3);
  app.give(level(mine, mine.ada, 3));
  app.clock.behind = 0;
  await phone.send();
  phone.clock.behind = hoursAgo(1);
  phone.give(level(mine, mine.ada, 4));
  phone.clock.behind = 0;
  await phone.send();
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), four);
  assert.deepEqual(app.see(mine.ada, 'level'), four);
});

test('the marks of a student deleted for good leave every device', async () => {
  const [app, phone] = [await appFor(mine.owner), await appFor(mine.owner)];
  app.give(level(mine, mine.ada, 3), level(mine, mine.ben, 4));
  await app.send();
  await phone.send();
  await ask(`delete from fv.enrollment where id = '${mine.ada}'`);
  await phone.send();
  assert.equal(phone.see(mine.ada, 'level'), null);
  assert.deepEqual(phone.see(mine.ben, 'level'), four);
});

test('a mark there was no room to keep on the device still reaches the database', async () => {
  const full = { ...memoryStore(randomUUID()), add: () => Promise.reject(new Error('no room')) };
  const app = await appFor(mine.owner, full);
  app.give(level(mine, mine.ada, 3));
  await app.send();
  assert.equal(app.saving().hasProblem, true);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
});

test('a mark typed while another is on its way is still there after the answer, and is sent next', async () => {
  const app = await appFor(mine.owner);
  app.give(level(mine, mine.ada, 3));
  const sending = app.send();
  await new Promise(done => setTimeout(done, 5));
  app.give(level(mine, mine.ada, 4));
  await sending;
  assert.deepEqual(app.see(mine.ada, 'level'), four);
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), four);
});

test('a mark the server refuses comes off, and what is stored shows again', async () => {
  const [app, viewer] = [await appFor(mine.owner), await appFor(await addAdult(mine, 'view'))];
  app.give(level(mine, mine.ada, 3));
  await app.send();
  await viewer.send();
  viewer.give(level(mine, mine.ada, 4));
  await viewer.send();
  assert.deepEqual(viewer.see(mine.ada, 'level'), three);
  assert.equal(viewer.saving().hasProblem, true);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
});

test('Undo of a mark already saved shows the old one at once and stores it', async () => {
  const app = await appFor(mine.owner);
  app.give(level(mine, mine.ada, 3));
  const press = app.give(level(mine, mine.ada, 4), level(mine, mine.ben, 4));
  await app.send();
  app.undo(press);
  assert.deepEqual(app.see(mine.ada, 'level'), three);
  assert.equal(app.see(mine.ben, 'level'), null);
  await app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
  assert.equal(await stored(mine, mine.ben, 'level'), null);
});

/** Numbers that look random and are the same every run, so a failure can be run again. */
function dice(seed) {
  let state = seed;
  return sides => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * sides);
  };
}
const rows = ({ parts }) => Object.values(parts).map(held => [partKey(held), held.put]);

for (const seed of [11, 22, 33]) {
  test(`two devices press at random, offline and on, and end the same as the database (${seed})`, async () => {
    const roll = dice(seed);
    const apps = [await appFor(mine.owner), await appFor(mine.owner)];
    const presses = [[], []];
    for (let step = 0; step < 100; step++) {
      const which = roll(2);
      const app = apps[which];
      const student = [mine.ada, mine.ben][roll(2)];
      const about = { student, work: mine.lab };
      const kinds = [
        () => level(mine, student, 1 + roll(4)),
        () => level(mine, student, null),
        () => words(mine, student, 'comment', `Words ${step}`),
        () => words(mine, student, 'status', ['late', 'missing', null][roll(3)]),
        () => ({ ...about, part: 'tick', checkbox: mine.box, put: roll(2) === 1 }),
        () => ({ ...about, part: roll(2) ? 'cleared' : 'cleared_all', put: true }),
      ];
      const press = presses[which][roll(presses[which].length + 1)];
      if (roll(5) === 0 && press) presses[which].push(app.undo(press));
      else presses[which].push(app.give(kinds[roll(kinds.length)]()));
      if (roll(3) === 0) {
        app.server.next = [null, null, 'offline', 'lost'][roll(4)];
        await app.send().catch(() => undefined);
      }
    }
    for (const app of [...apps, ...apps]) await app.send();
    const fresh = await appFor(mine.owner);
    await fresh.send();
    for (const student of [mine.ada, mine.ben]) {
      const key = markKey({ student, work: mine.lab });
      const truth = rows(fresh.read(mine.id, key)).sort();
      for (const app of apps) assert.deepEqual(rows(app.read(mine.id, key)).sort(), truth);
    }
  });
}
