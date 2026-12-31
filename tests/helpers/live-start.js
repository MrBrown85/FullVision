/**
 * FullVision started as the live site starts it (data-api/open.ts): the class list and each class come from a server, and what
 * the teacher does goes to it. The server is Demo Mode's, which keeps the database's rules, with these classes in it, and a
 * test says how it answers: late, with a refusal, or not at all. Nothing is kept on this device between tests.
 */
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { demoServer } from '../../layer/demo/server.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { useDoor } from './class-on-door.js';

const TEACHER = 'teacher';

/** Call it first, then import the pages' files (`await import`). Then `startLive` in each test, on classes with ids of their
    own: the pages' files are loaded once. `buildsOnTodays` is `useDoor`'s. */
export function useLive(...buildsOnTodays) {
  vi.doMock(resolve('layer/browser-store.ts'), async original => ({
    ...(await original()),
    browserStore: async () => memoryStore('made-up'),
  }));
  useDoor(...buildsOnTodays);
}

/** What answers in the server's place, and what a test tells it to do. */
class LiveServer {
  /** Every change it was sent, in order, as { classId, edits }, taken or not. */
  sent = [];
  /** The class each exchange was about, in order. */
  asked = [];
  /** What the teacher is in every class: 'owner', 'manage', 'edit' or 'view'. */
  role = 'owner';
  /** True: no answer, as with no internet. */
  isOff = false;
  #refuses = () => '';
  #held = new Map();
  #ways = [];
  #faults = new Map();
  #demo;

  constructor(classes) {
    const made = new Map(classes.map(({ id, fields, things, marks }) => [id, rowsOf(id, fields, things, marks)]));
    this.#demo = demoServer({
      now: () => Date.now(),
      classIds: () => [...made.keys()],
      classOf: id => made.get(id) ?? (id === TEACHER ? { things: [] } : undefined),
      isOwn: id => id === TEACHER,
    });
  }

  /** Keeps a class's answers back. Answers with what lets them go. */
  hold(classId) {
    let land;
    this.#held.set(classId, new Promise(done => (land = done)));
    const letGo = () => {
      this.#held.delete(classId);
      land();
    };
    this.#ways.push(letGo);
    return letGo;
  }
  /** Lets every answer go, so that one test's never holds up the next. */
  letAllGo() {
    this.#ways.splice(0).forEach(letGo => letGo());
  }
  /** `why` is asked of each change, { classId, edits }: words refuse it, and '' takes it. */
  refuse(why) {
    this.#refuses = why;
  }
  /** The server answers of this class that it can't: `failure` has a `code`. */
  fault(classId, failure) {
    this.#faults.set(classId, failure);
  }
  /** What another device is given of a class. */
  read(classId) {
    return this.#demo.exchange({ device: 'another', classId, since: null, changes: [] });
  }
  /** Things that come to a class from elsewhere: another device, or a student. */
  bring(classId, things) {
    this.#demo.take(classId, rowsOf(classId, {}, things).things.slice(1));
  }
  /** A change made on another device. */
  async elsewhere(classId, edits) {
    const id = crypto.randomUUID();
    const { outcomes } = await this.#demo.exchange({ device: 'another', classId, since: null, changes: [{ id, age: 0, edits }] }); // prettier-ignore
    if (outcomes[0].is !== 'done') throw new Error(`Refused: ${outcomes[0].why}`);
  }

  async #exchange({ p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
    this.asked.push(classId);
    this.sent.push(...changes.map(({ edits }) => ({ classId, edits: structuredClone(edits) })));
    await this.#held.get(classId);
    if (this.isOff) throw new TypeError('Failed to fetch');
    if (this.#faults.has(classId)) throw this.#faults.get(classId);
    const whys = new Map(changes.map(({ id, edits }) => [id, this.#refuses({ classId, edits })]));
    const taken = changes.filter(({ id }) => !whys.get(id));
    const answer = await this.#demo.exchange({ device, classId, since, changes: structuredClone(taken) });
    const done = new Map(answer.outcomes.map(outcome => [outcome.id, outcome]));
    const outcomes = changes.map(({ id }) => done.get(id) ?? { id, is: 'refused', why: whys.get(id) });
    return structuredClone({ ...answer, outcomes });
  }

  teacher = TEACHER;
  async ask(name, asks) {
    if (name === 'exchange') return this.#exchange(asks);
    if (this.isOff) throw new TypeError('Failed to fetch');
    if (name === 'my_classes') return (await this.#demo.classes()).map(row => ({ ...row, role: this.role }));
    if (name === 'bulletin_readers') return this.#demo.readers(asks.p_class, asks.p_bulletins);
    return name === 'class_cards' ? [] : name === 'starter_uses' ? {} : null;
  }
  put = (name, data) => this.#demo.door.put(name, data);
  get = name => this.#demo.door.get(name);
  makeCards = async () => [];
}

function rowsOf(id, fields, things = [], marks = []) {
  const all = [['class', id, fields], ...things];
  return {
    things: all.map(([thing, one, put], position) => ({
      ...{ thing, id: one, madeAt: `2026-09-01T00:00:${String(position % 60).padStart(2, '0')}.000Z` },
      fields: { ...(thing !== 'class' && { position }), ...put },
    })),
    marks,
  };
}

/** Classes as `openOnDoor` has them, but for `marks`: { student, work, parts }. `before` is
    given the server before the first class is asked for. `started` is once the class last open, or the first, has come. */
export async function startLive(classes, before = () => undefined) {
  const server = new LiveServer(classes);
  before(server);
  const { standFor } = await import('../../data-api/session.ts');
  const { stopSending } = await import('../../data-api/sending.ts');
  stopSending();
  standFor(server);
  const { openFullVision } = await import('../../data-api/open.ts');
  return { server, started: openFullVision() };
}
