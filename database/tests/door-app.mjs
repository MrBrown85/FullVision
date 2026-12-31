// The door on the tests' server, as the web app has it with a teacher signed in and one class open. A door file is fetched
// with `doorFile`, once the page it expects is here.
import { randomUUID } from 'node:crypto';
import { memoryStore } from '../../layer/memory-store.ts';
import { server } from './server.mjs';

const kept = new Map();
const storage = {
  getItem: key => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, String(value)),
  removeItem: key => void kept.delete(key),
};
Object.assign(globalThis, {
  window: globalThis,
  location: { hostname: 'localhost', href: 'http://localhost/', pathname: '/', search: '', hash: '' },
  document: { addEventListener: () => undefined, visibilityState: 'visible' },
  addEventListener: () => undefined,
  BroadcastChannel: undefined,
});
// What a page does later, or every so often, doesn't keep a test running.
for (const name of ['setInterval', 'setTimeout']) {
  const { [name]: start } = globalThis;
  globalThis[name] = (what, wait, ...more) => {
    const timer = start(what, wait, ...more);
    return wait > 1000 || name === 'setInterval' ? timer.unref() : timer;
  };
}
for (const name of ['localStorage', 'sessionStorage'])
  Object.defineProperty(globalThis, name, { value: storage, configurable: true });

export const doorFile = name => import(`../../data-api/${name}.ts`);

/** The layer the door has. There is one door, so one teacher at a time. */
export async function openDoor(room) {
  const { openFor, putTogether } = await doorFile('parts');
  const line = {
    exchange: sent => server.exchange(room.owner, sent),
    classes: () => server.classes(room.owner),
  };
  const [store, door] = [memoryStore(randomUUID()), server.door(room.owner)];
  const parts = putTogether({ teacher: room.owner, server: line, store, door, changed: () => undefined });
  const listed = await line.classes();
  openFor({ ...parts, classes: { read: () => listed, refresh: async () => undefined } });
  await parts.changes.open(room.id);
  await parts.changes.send();
  return parts;
}
