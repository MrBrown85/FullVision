// The signed-in tests answer for today's server in the page (e2e/helpers.js, mockAuth). This is the new one beside it: the calls
// the new layer makes come here, to the server Demo Mode runs on, holding the classes the test left in localStorage.
import { demoServer } from '../../layer/demo/server.ts';
import { TEACHER } from '../helpers.js';
import { changesFrom } from './to-new.js';
import { fieldsIn, sentAs } from './small.js';

/** What the ways back call the teacher's own place, as Demo Mode does. */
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
export const goPast = ({ calls, oldApp }) => {
  if (location.port === oldApp) return;
  const past = client => {
    const { rpc } = client;
    client.rpc = function (name, asks) {
      if (!calls.includes(name)) return rpc.call(this, name, asks);
      const kept = Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('gb-')));
      const failing = window.__e2eFailReads;
      // The list is on the device already, as in today's tests: it is a class that can't be had.
      if (
        name === 'exchange' &&
        (Array.isArray(failing)
          ? failing.includes(asks.p_class)
          : failing && asks.p_class in JSON.parse(kept['gb-courses'] ?? '{}'))
      )
        return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } });
      if (!navigator.onLine) return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } });
      // A save that got no answer, as today's stand-in has it.
      if (window.__e2eFailWrites && asks?.p_changes?.length)
        return Promise.resolve({ data: null, error: { message: 'simulated 504 timeout', code: '504' }, status: 504 });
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
  /** Demo Mode's own server, as this test's log has made it. */
  room = {};
  #reader;
  #refusal;
  #rooms = new Map();
  #server = demoServer({
    now: () => Date.now(),
    classIds: () => [...this.#rooms.keys()],
    classOf: id => this.#rooms.get(id),
    isOwn: id => !this.#rooms.has(id),
  });

  constructor(reader, refusal) {
    this.#reader = reader;
    this.#refusal = refusal;
  }

  /** Every class as it stands. */
  async all() {
    const ids = [...this.#rooms.keys(), TEACHER.id];
    return Object.fromEntries(
      await Promise.all(
        ids.map(async id => [
          id === TEACHER.id ? OWN : id,
          await this.play({ classId: id, sent: { device: 'a-test', changes: [] } }),
        ]),
      ),
    );
  }

  play({ classId, sent, took }) {
    if (took) return this.#server.take(classId, took);
    return this.#server.exchange({ ...structuredClone(sent), classId, since: null });
  }

  async #begin(kept) {
    this.kept = kept;
    const classes = Object.keys(fieldsIn(kept['gb-courses'], {}));
    for (const id of classes) this.#rooms.set(id, {});
    const planRestore = await this.#reader();
    for (const { classId, sent, took, returned } of changesFrom(
      { 'gb-courses': '{"none":{"name":"None"}}' },
      kept,
      planRestore,
      false,
      TEACHER.id,
    )) {
      if (classId === 'none') continue;
      for (const changes of sent) await this.#land(classId, changes);
      this.play({ classId, took });
      if (returned.length) await this.#land(classId, [{ edits: returned }]);
    }
    this.first = await this.all();
  }

  async #land(classId, changes) {
    const { outcomes } = await this.play({ classId, sent: sentAs(changes) });
    const bad = outcomes.findIndex(({ is }) => is !== 'done');
    if (bad >= 0) throw await this.#refusal(this, classId, changes[bad].edits, outcomes[bad].why);
  }

  async ask(name, asks, kept) {
    this.begun ??= this.#begin(kept);
    await this.begun;
    const { p_class: classId } = asks;
    // A class made on the page. Any other place not known is the teacher's own.
    const isMade = ({ thing, id, part, put }) => thing === 'class' && id === classId && part === 'here' && put === true;
    if (name === 'exchange' && asks.p_changes?.some(({ edits }) => edits?.some(isMade)))
      this.#rooms.set(classId, this.#rooms.get(classId) ?? {});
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
