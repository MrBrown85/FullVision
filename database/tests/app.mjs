// The app's side of saving, on one device, for the tests.
import { randomUUID } from 'node:crypto';
import { openChanges } from '../../layer/changes.ts';
import { markKey } from '../../layer/change.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { fineClock } from './fine-clock.mjs';
import { server } from './server.mjs';

/** The server as one person reaches it. `next` makes the next request fail: 'offline', or 'lost' once it has landed. */
function serverFor(person) {
  const line = {
    next: null,
    classes: () => server.classes(person),
    async exchange(sent) {
      const fault = line.next;
      line.next = null;
      if (fault === 'offline') throw new Error('no internet');
      const answer = await server.exchange(person, sent);
      if (fault === 'lost') throw new Error('the answer was lost');
      return answer;
    },
  };
  return line;
}

/** The app on one device. `reopen` closes it and opens it again on what the device kept. */
export async function appFor(room, person = room.owner, store = memoryStore(randomUUID())) {
  const line = serverFor(person);
  const clock = { behind: 0 };
  const changes = openChanges({ server: line, store, now: () => fineClock() - clock.behind, newId: randomUUID });
  await changes.open(room.id);
  const see = (student, part) =>
    Object.values(changes.read(room.id, markKey({ student, work: room.lab })).parts).find(each => each.part === part)
      ?.put ?? null;
  return Object.assign(changes, {
    server: line,
    store,
    clock,
    see,
    give: (...edits) => changes.add(room.id, edits),
    reopen: () => appFor(room, person, store),
  });
}
