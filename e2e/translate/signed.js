// The signed-in tests answer for today's server in the page (e2e/helpers.js, mockAuth). This is the new one beside it: the calls
// the new layer makes come here, to the server Demo Mode runs on, holding the classes the test left in localStorage.
import { demoServer } from '../../layer/demo/server.ts';
import { notCarried } from './lost.js';
import { changesFrom } from './to-new.js';
import { todayFrom } from './to-today.js';
import { fieldsIn, isDraftOf, sentAs } from './small.js';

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
  'photos_going',
];

/** In the page, before its own scripts: today's stand-in is made there, and each of these calls goes past it to Node. */
export const goPast = ({ calls, oldApp }) => {
  if (location.port === oldApp) return;
  const past = client => {
    const { rpc } = client;
    client.rpc = function (name, asks) {
      if (!calls.includes(name)) return rpc.call(this, name, asks);
      const kept = Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('gb-')));
      // A test that says what was sent reads it in the same list, whichever layer it is on.
      window.__e2eRpcLog?.push({ name, params: structuredClone(asks ?? {}) });
      // The server knows who asks by their sign-in, as the app does (v2Queue.savedUser).
      const session = Object.keys(localStorage).find(key => /^sb-.+-auth-token$/.test(key));
      const who = JSON.parse(localStorage.getItem(session) ?? 'null')?.user?.id;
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
      return window.__newServer(name, asks ?? {}, kept, who);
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

/** What a test calls a part of its class for today's stand-in (loadServerDb in e2e/helpers.js), where the app's name is another. */
const NAMES = {
  learningMaps: 'learningmap',
  observations: 'quick-obs',
  termRatings: 'term-ratings',
  customTags: 'custom-tags',
  reportConfig: 'report-config',
  courseConfigs: 'courseconfig',
};
const asTheApp = kept =>
  Object.fromEntries(
    Object.entries(kept).map(([name, text]) => [
      name.replace(/^gb-([A-Za-z]+)-/, (whole, part) => (NAMES[part] ? `gb-${NAMES[part]}-` : whole)),
      text,
    ]),
  );
/** As the server says it (database/functions/exchange.sql). */
const NOT_THEIRS = { data: null, error: { message: 'not your class', code: '42501' } };

export class SignedIn {
  /** The first to sign in, whose id is also their own place's. A second on the same device has the test's classes too. */
  who = null;
  #teachers = new Set();
  kept = null;
  first = null;
  /** Demo Mode's own server, as this test's log has made it. */
  room = {};
  #reader;
  #refusal;
  #note;
  #rooms = new Map();
  #server = demoServer({
    now: () => Date.now(),
    classIds: () => [...this.#rooms.keys()],
    classOf: id => this.#rooms.get(id),
    isOwn: id => this.#teachers.has(id),
  });

  constructor(reader, refusal, note = () => {}) {
    this.#reader = reader;
    this.#refusal = refusal;
    this.#note = note;
  }

  /** Every class as it stands. */
  async all() {
    const ids = [...this.#rooms.keys(), this.who];
    return Object.fromEntries(
      await Promise.all(
        ids.map(async id => [
          id === this.who ? OWN : id,
          await this.play({ classId: id, sent: { device: 'a-test', changes: [] } }),
        ]),
      ),
    );
  }

  play({ classId: place, sent, took }) {
    const classId = place === OWN ? this.who : place;
    if (took) return this.#server.take(classId, took);
    return this.#server.exchange({ ...structuredClone(sent), classId, since: null });
  }

  async #begin(asked) {
    const kept = asTheApp(asked);
    this.kept = kept;
    const classes = Object.keys(fieldsIn(kept['gb-courses'], {}));
    for (const id of classes) this.#rooms.set(id, {});
    const planRestore = await this.#reader();
    for (const { classId, sent, took, returned } of changesFrom(
      { 'gb-courses': '{"none":{"name":"None"}}' },
      kept,
      planRestore,
      false,
      this.who,
    )) {
      if (classId === 'none') continue;
      for (const changes of sent) await this.#land(classId, changes);
      this.play({ classId, took });
      if (returned.length) await this.#land(classId, [{ edits: returned }]);
    }
    this.first = await this.all();
    const silent = new Set();
    const missing = notCarried({}, kept, todayFrom({}, this.first, {}, isDraftOf), silent);
    for (const each of silent) this.#note(each);
    if (missing.length)
      throw new Error(
        `translator: can’t carry ${missing.length} of the class it starts from: ${missing.slice(0, 6).join(' | ')}`,
      );
  }

  async #land(classId, changes) {
    const { outcomes } = await this.play({ classId, sent: sentAs(changes) });
    const bad = outcomes.findIndex(({ is }) => is !== 'done');
    if (bad >= 0) throw await this.#refusal(this, classId, changes[bad].edits, outcomes[bad].why);
  }

  /** @returns {Promise<{ data: unknown, error: { message: string, code?: string } | null }>} */
  async ask(name, asks, kept, who) {
    this.who ??= who;
    if (who) this.#teachers.add(who);
    this.begun ??= this.#begin(kept);
    await this.begun;
    const { p_class: classId } = asks;
    const isMade = ({ thing, id, part, put }) => thing === 'class' && id === classId && part === 'here' && put === true;
    if (name === 'exchange' && asks.p_changes?.some(({ edits }) => edits?.some(isMade)))
      this.#rooms.set(classId, this.#rooms.get(classId) ?? {});
    if ('p_class' in asks && classId !== who && !this.#rooms.has(classId)) return NOT_THEIRS;
    return { data: await this.#answer(name, asks), error: null };
  }

  #answer(name, { p_class: classId, ...asks }) {
    if (name === 'exchange')
      return this.#server.exchange({ device: asks.p_device, classId, since: asks.p_since, changes: asks.p_changes });
    if (name === 'my_classes') return this.#server.classes();
    if (name === 'starter_uses') return this.#server.starterUses([...this.#rooms.keys()]);
    if (name === 'printed_pages') return this.#server.pages(classId, asks.p_printed);
    if (name === 'bulletin_readers') return this.#server.readers(classId, asks.p_bulletins);
    if (name === 'files_arrived') return this.#server.door.arrived(classId, asks.p_files);
    // No cards made yet, and no class so long unopened that its photos are to go.
    return name === 'class_cards' || name === 'photos_going' ? [] : null;
  }
}
