// Demo Mode's server: the sample class, and what a visitor has done to it since, kept in their browser (layer/demo/). It
// answers what the database would, by the database's own rules.
import { fieldsOf, listOf, textOf } from './check.ts';
import { DemoCards } from '../layer/demo/cards.ts';
import type { DemoLog, Entry } from '../layer/demo/log.ts';
import { forgetDemoLog, openDemoLog } from '../layer/demo/log.ts';
import type { SampleFile } from '../layer/demo/sample.ts';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import type { BulletinId, ClassId, FileId, PrintedId, StudentId, TeacherId } from '../layer/ids.ts';
import { forgetAccount } from '../layer/browser-store.ts';
import type { Answer, Server } from '../layer/change.ts';
import { readUntil } from './cards.ts';
import type { CardWanted, StandIn } from './session.ts';

/** The letters a card's code is made of: none that reads as another (supabase/functions/_shared). */
const LETTERS = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';

/** Any whole number below `count`, each as likely. */
const anyBelow = (count: number): number => Math.floor(Math.random() * count);

/** "K7M4-QX2P" */
function cardCode(): string {
  const code = Array.from({ length: 8 }, () => LETTERS.charAt(anyBelow(LETTERS.length))).join('');
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

type Asked = Parameters<Server['exchange']>[0];

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- nobody is signed in: the one name a visitor has
const VISITOR = 'demo' as TeacherId;
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what is a teacher's own is under their id
const OWN = VISITOR as string as ClassId;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the page's own words, to what asks for them (session.ts)
const as = <T>(put: unknown): T => put as T;

/** The sample class, moved to when this visitor first opened it. */
async function openSample(opened: number): Promise<SampleFile> {
  const { default: file } = await import('./sampleClass.json');
  return movedTo(as<SampleFile>(file), opened);
}

class DemoStandIn implements Omit<StandIn, 'teacher'> {
  readonly #sample: SampleFile;
  readonly #log: DemoLog;
  readonly #server: ReturnType<typeof demoServer>;
  readonly #cards = new Map<ClassId, DemoCards>();
  /** The last of the log this page has done. */
  #done = 0;
  #moment: number;
  /** The classes this page has taken whole: what its device kept was of a server put together before. */
  readonly #taken = new Set<ClassId>();

  constructor(sample: SampleFile, log: DemoLog) {
    this.#sample = sample;
    this.#log = log;
    this.#moment = log.opened;
    this.#server = demoServer({
      now: () => this.#moment,
      classIds: () => [sample.id],
      classOf: id => (id === sample.id ? sampleOf(sample) : id === OWN ? { things: sample.own } : undefined),
      isOwn: id => id === VISITOR,
      shelf: log.shelf,
    });
    for (const [bulletin, readers] of Object.entries(sample.seen))
      for (const [student, reaction] of Object.entries(readers))
        this.#server.see(sample.id, { bulletin: as<BulletinId>(bulletin), student: as<StudentId>(student), reaction });
  }

  async ask(name: string, asks: object): Promise<unknown> {
    const { p_class: classId } = as<{ p_class: ClassId }>(asks);
    const said = fieldsOf(asks);
    switch (name) {
      case 'exchange':
        return this.#exchange(classId, said);
      case 'my_classes':
        return this.#read(() => this.#server.classes());
      case 'starter_uses':
        return this.#read(async () =>
          this.#server.starterUses((await this.#server.classes()).map(({ id }) => as<ClassId>(id))),
        );
      case 'printed_pages':
        return this.#read(() => this.#server.pages(classId, as<PrintedId[]>(said['p_printed'])));
      case 'bulletin_readers':
        return this.#read(() => this.#server.readers(classId, as<BulletinId[]>(said['p_bulletins'])));
      case 'class_cards':
        return this.#read(async () => this.#cardsOf(classId).list(await this.#studentsOf(classId)));
      case 'files_arrived':
        return this.#do({ classId, arrived: as<FileId[]>(said['p_files']) }, () =>
          this.#server.door.arrived(classId, as<FileId[]>(said['p_files'])),
        );
      case 'cards_were_printed':
        return this.#do({ classId, cards: { printed: listOf(said['p_cards']).map(textOf) } });
      case 'unlock_cards':
        return this.#do({ classId, cards: { unlocked: listOf(said['p_cards']).map(textOf) } });
      default:
        return null; // what is asked at each sign-in: nobody signs in here
    }
  }

  put = (name: string, data: Blob): Promise<void> => this.#read(() => this.#server.door.put(name, data));

  async get(name: string): Promise<Blob> {
    const [, file = ''] = name.split('/');
    const isSmall = file.endsWith('-small');
    const [whole, small = whole] = this.#sample.files[isSmall ? file.slice(0, -'-small'.length) : file] ?? [];
    const address = isSmall ? small : whole;
    if (!address) return this.#server.door.get(name);
    // oxlint-disable-next-line eslint/no-restricted-globals -- a sample picture or sound, off the site itself
    const answer = await fetch(address);
    if (!answer.ok) throw new Error('The sample file did not come.');
    return answer.blob();
  }

  async makeCards(classId: ClassId, asks: readonly CardWanted[]) {
    const worksUntil = readUntil(classId).day;
    const cards = this.#cardsOf(classId);
    const mine = asks.map(({ enrollment_id: id, replaces }) => ({
      student: as<StudentId>(id),
      replaces,
      id: crypto.randomUUID(),
    }));
    const wanted = mine.filter(({ student, replaces }) => (cards.of(student)?.id ?? null) === replaces);
    await this.#do({ classId, cards: { made: wanted.map(({ id, student }) => ({ id, student, worksUntil })) } });
    const people = await this.#peopleOf(classId);
    return mine.map(({ id, student }) => {
      if (cards.of(student)?.id !== id) return { enrollment_id: student, result: 'changed' };
      const code = { card_id: id, seq: cards.of(student)?.seq, code: cardCode() };
      const password = people.get(student) ? {} : { password: Array.from({ length: 4 }, () => anyBelow(10)).join('') };
      return { enrollment_id: student, result: 'made', ...code, ...password };
    });
  }

  #cardsOf(classId: ClassId): DemoCards {
    const cards = this.#cards.get(classId) ?? new DemoCards();
    this.#cards.set(classId, cards);
    return cards;
  }

  /** The class's students, and whether each has something to be asked for: a birthday or a number. */
  async #peopleOf(classId: ClassId): Promise<ReadonlyMap<StudentId, boolean>> {
    const { things } = await this.#server.exchange({ device: '', classId, since: null, changes: [] });
    const people = new Map(things.filter(({ thing }) => thing === 'person').map(({ id, fields }) => [id, fields]));
    return new Map(
      things
        .filter(({ thing, goneAt }) => thing === 'student' && !goneAt)
        .map(({ id, fields }) => {
          const { born, schoolNumber } = people.get(textOf(fields.person)) ?? {};
          return [as<StudentId>(id), Boolean(born ?? schoolNumber)] as const;
        }),
    );
  }
  #studentsOf = async (classId: ClassId): Promise<readonly StudentId[]> => [...(await this.#peopleOf(classId)).keys()];

  async #exchange(classId: ClassId, said: Readonly<Record<string, unknown>>): Promise<Answer> {
    const {
      p_device: device,
      p_since,
      p_changes: changes,
    } = as<{
      p_device: string;
      p_since: number | null;
      p_changes: Asked['changes'];
    }>(said);
    const since = this.#taken.has(classId) ? p_since : null;
    const sent = structuredClone({ device, changes });
    const answer = () => this.#server.exchange({ ...sent, classId, since });
    const told = await (changes.length ? this.#do({ classId, sent }, answer) : this.#read(answer));
    this.#taken.add(classId);
    return structuredClone(told);
  }

  /** What was done in another tab is done here first, so every tab's server is the same. */
  async #catchUp(): Promise<void> {
    for (const [number, entry] of await this.#log.after(this.#done)) {
      await this.#play(entry);
      this.#done = number;
    }
  }

  async #play({ classId, at, ...entry }: Entry): Promise<unknown> {
    this.#moment = Math.max(this.#moment, at);
    if ('sent' in entry) return this.#server.exchange({ ...entry.sent, classId, since: null });
    if ('arrived' in entry) return this.#server.door.arrived(classId, entry.arrived);
    return this.#cardsOf(classId).press(entry.cards, at);
  }

  #read = <T>(answer: () => Promise<T>): Promise<T> =>
    this.#log.alone(async () => {
      await this.#catchUp();
      return answer();
    });

  /** Does it, and keeps it for the next time the page is opened. */
  #do<T>(what: DistributiveOmit<Entry, 'at'>, act?: () => Promise<T>): Promise<T> {
    return this.#log.alone(async () => {
      await this.#catchUp();
      const entry: Entry = { ...what, at: Date.now() };
      this.#moment = Math.max(this.#moment, entry.at);
      const answer = await (act ? act() : this.#play(entry));
      this.#done = await this.#log.add(entry);
      return as<T>(answer);
    });
  }
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** Once the browser has drawn what it was about to. A tab out of sight draws nothing, nor does the iPhone app's engine. */
const drawn = (): Promise<void> =>
  new Promise(done => {
    if (!('requestAnimationFrame' in globalThis) || document.hidden) return done();
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 500);
  });

/** Its class is put together once something is asked of it, and not before the page shows what this device kept of the
    class: a server's answer never comes sooner. */
export async function openStandIn(): Promise<StandIn> {
  const log = await openDemoLog(() => Date.now());
  let opening: Promise<DemoStandIn> | null = null;
  const opened = (): Promise<DemoStandIn> =>
    (opening ??= drawn().then(async () => new DemoStandIn(await openSample(log.opened), log)));
  return {
    teacher: VISITOR,
    ask: async (name, asks) => (await opened()).ask(name, asks),
    put: async (name, data) => (await opened()).put(name, data),
    get: async name => (await opened()).get(name),
    makeCards: async (classId, asks) => (await opened()).makeCards(classId, asks),
  };
}

/** Everything a visitor did, gone from this browser. */
export async function forgetDemo(): Promise<void> {
  await Promise.all([forgetDemoLog(), forgetAccount(VISITOR)]);
}
