// The signed-in tests answer for today's server in the page (e2e/helpers.js, mockAuth). This is the new one beside it: the calls
// the new layer makes come here, to the server Demo Mode runs on, holding the classes the test left in localStorage.
import { randomUUID } from 'node:crypto';
import { demoServer } from '../../layer/demo/server.ts';
import { newFrom } from './to-new.js';
import { fieldsIn } from './small.js';

const OWN = 'demo';
const CALLS = [
  'exchange',
  'my_classes',
  'me',
  'starter_uses',
  'printed_pages',
  'bulletin_readers',
  'class_cards',
  'files_arrived',
  'cards_were_printed',
  'unlock_cards',
];

/** In the page, before its own scripts: today's stand-in is made there, and each of these calls goes past it to Node. */
export const goPast = calls => {
  const past = client => {
    const { rpc } = client;
    client.rpc = function (name, asks) {
      if (!calls.includes(name)) return rpc.call(this, name, asks);
      const kept = Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('gb-')));
      if (window.__e2eFailReads)
        return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } });
      return window.__newServer(name, asks ?? {}, kept).then(
        data => ({ data, error: null }),
        error => ({ data: null, error: { message: error.message } }),
      );
    };
    return client;
  };
  let own;
  Object.defineProperty(window, '_supabase', {
    configurable: true,
    get: () => own,
    set: client => void (own = client && past(client)),
  });
};
export const NEW_CALLS = CALLS;

export class SignedIn {
  kept = null;
  first = null;
  #reader;
  #rooms = new Map();
  #server = demoServer({
    now: () => Date.now(),
    classIds: () => [...this.#rooms.keys()],
    classOf: id => this.#rooms.get(id),
    isOwn: id => !this.#rooms.has(id),
  });

  constructor(reader) {
    this.#reader = reader;
  }

  /** Every class as it stands. */
  async all() {
    const ids = [...this.#rooms.keys(), OWN];
    return Object.fromEntries(
      await Promise.all(
        ids.map(async id => [id, await this.play({ classId: id, sent: { device: 'a-test', changes: [] } })]),
      ),
    );
  }

  play({ classId, sent }) {
    return this.#server.exchange({ ...structuredClone(sent), classId, since: null });
  }

  async #begin(kept) {
    this.kept = kept;
    const classes = Object.keys(fieldsIn(kept['gb-courses'], {}));
    for (const id of classes) this.#rooms.set(id, {});
    const planRestore = await this.#reader();
    for (const id of classes) {
      const edits = [...newFrom(kept, id, planRestore).values()]
        .filter(({ put }) => put !== null && put !== false)
        .map(({ edit, put }) => ({ ...edit, put }));
      const [given, rest] = [
        edits.filter(({ part }) => part === 'return'),
        edits.filter(({ part }) => part !== 'return'),
      ];
      for (const those of [rest, given]) {
        const { outcomes } = await this.play({
          classId: id,
          sent: { device: 'a-test', changes: [{ id: randomUUID(), age: 0, edits: those }] },
        });
        if (outcomes[0].is !== 'done')
          throw new Error(`translator: the class a test left was refused: ${outcomes[0].why}`);
      }
    }
    this.first = await this.all();
  }

  async ask(name, asks, kept) {
    this.begun ??= this.#begin(kept);
    await this.begun;
    const { p_class: classId } = asks;
    if (name === 'exchange')
      return this.#server.exchange({ device: asks.p_device, classId, since: asks.p_since, changes: asks.p_changes });
    if (name === 'my_classes') return this.#server.classes();
    if (name === 'starter_uses') return this.#server.starterUses([...this.#rooms.keys()]);
    if (name === 'printed_pages') return this.#server.pages(classId, asks.p_printed);
    if (name === 'bulletin_readers') return this.#server.readers(classId, asks.p_bulletins);
    if (name === 'files_arrived') return this.#server.door.arrived(classId, asks.p_files);
    return name === 'class_cards' ? [] : null;
  }
}
