// The store in the iPhone app, in the browser's place (../browser-store.ts): rows in the app's own database, by account.
import type { Change, ClassRow, MarkState, Refusal } from '../change.ts';
import type { ClassId, FileId, TeacherId } from '../ids.ts';
import type { KeptClass, KeptFile, Landing, Store } from '../store.ts';
import { inTurn, row, shelf } from './shelf.ts';

const nameFor = (teacherId: TeacherId): string => `fullvision ${teacherId}`;

const all = <T>(space: string): readonly T[] =>
  shelf()
    .read<T>(space)
    .map(([, value]) => value);

/** Those open. One whose teacher has signed out keeps nothing more: an answer may still be on its way to it. */
const open = new Set<AppStore>();

class AppStore implements Store {
  readonly device: string;
  readonly #name: string;
  readonly #about: string;
  readonly #numbers: string;
  readonly #waiting: string;
  readonly asOnlySender = inTurn();
  readonly onOtherTab = () => () => undefined;

  constructor(name: string) {
    open.add(this);
    this.#name = name;
    this.#about = `${name} about`;
    this.#numbers = `${name} classes`;
    this.#waiting = `${name} waiting`;
    this.device = this.#deviceId();
  }

  isFor = (name: string): boolean => this.#name === name;

  /** What an account opens with. What waits to be sent, and its files, stay. */
  forgetClasses(): void {
    this.#write([
      { space: this.#numbers },
      { start: `${this.#name} marks ` },
      { space: this.#about, key: 'class list' },
    ]);
  }

  #write(writes: Parameters<ReturnType<typeof shelf>['write']>[0]): void {
    if (open.has(this)) shelf().write(writes);
  }

  #deviceId(): string {
    const known = this.#in<string>(this.#about, 'device');
    if (known) return known;
    const made = crypto.randomUUID();
    this.#write([row(this.#about, 'device', made)]);
    return made;
  }

  #in<T>(space: string, key: string): T | undefined {
    return shelf()
      .read<T>(space)
      .find(([each]) => each === key)?.[1];
  }
  #marks = (classId: ClassId): string => `${this.#name} marks ${classId}`;
  #refused = (classId: ClassId): string => `${this.#name} refused ${classId}`;

  async glance(classId: ClassId): Promise<Pick<KeptClass, 'number' | 'waiting'>> {
    const waiting = all<Change>(this.#waiting).filter(change => change.classId === classId);
    return { number: this.#in<number>(this.#numbers, classId) ?? null, waiting };
  }

  async load(classId: ClassId): Promise<KeptClass> {
    const { number, waiting } = await this.glance(classId);
    return {
      number,
      waiting,
      marks: Object.fromEntries(shelf().read<MarkState>(this.#marks(classId))),
      refused: [...all<Refusal>(this.#refused(classId))].sort((a, b) => a.change.madeAt - b.change.madeAt),
    };
  }

  async add(change: Change): Promise<void> {
    const { changes = [], files = [] } = change.inPlaceOf ?? {};
    const refused = changes.map(key => ({ space: this.#refused(change.classId), key }));
    this.#write([row(this.#waiting, change.id, change), ...refused]); // before anything waits
    if (files.length) await shelf().files.remove(files);
  }

  async land({ classId, number, marks, whole, answered, refused }: Landing): Promise<void> {
    const space = this.#marks(classId);
    this.#write([
      ...(whole ? [{ space }] : []),
      ...Object.entries(marks).map(([key, mark]) => row(space, key, mark)),
      row(this.#numbers, classId, number),
      ...answered.map(key => ({ space: this.#waiting, key })),
      ...refused.map(refusal => row(this.#refused(classId), refusal.change.id, refusal)),
    ]);
  }

  async dropRefused(classId: ClassId, ids: readonly string[]): Promise<void> {
    this.#write(ids.map(key => ({ space: this.#refused(classId), key })));
  }

  countRefused = async (): Promise<number> =>
    (await this.classesHeld()).reduce((sum, classId) => sum + all<Refusal>(this.#refused(classId)).length, 0);

  classes = async (): Promise<readonly ClassRow[]> => this.#in<readonly ClassRow[]>(this.#about, 'class list') ?? [];
  async keepClasses(rows: readonly ClassRow[]): Promise<void> {
    this.#write([row(this.#about, 'class list', rows)]);
  }

  classesWaiting = async (): Promise<readonly ClassId[]> => [
    ...new Set(all<Change>(this.#waiting).map(change => change.classId)),
  ];

  classesHeld = async (): Promise<readonly ClassId[]> =>
    shelf()
      .read<number>(this.#numbers)
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a class's own id is what its number is kept under
      .map(([id]) => id as ClassId);

  async keepFiles(files: readonly KeptFile[]): Promise<void> {
    if (!files.length || !open.has(this)) return;
    await shelf().files.putAll(
      files.map(({ id, classId, data, small }) => ({
        meta: { id, owner: this.#name, file: { id, classId } },
        photo: data,
        thumb: small,
      })),
    );
  }

  async files(): Promise<readonly Pick<KeptFile, 'id' | 'classId'>[]> {
    const kept = await shelf().files.list();
    return kept.flatMap(({ owner, file }) => (owner === this.#name && file ? file : []));
  }

  async file(id: FileId): Promise<KeptFile | null> {
    const classId = (await this.files()).find(each => each.id === id)?.classId;
    const kept = classId && (await shelf().files.blobs(id));
    return kept ? { id, classId, data: kept.photo, small: kept.thumb } : null;
  }

  dropFile = async (id: FileId): Promise<void> => shelf().files.remove([id]);
}

export async function browserStore(teacherId: TeacherId): Promise<Store> {
  return new AppStore(nameFor(teacherId));
}

/** Takes an account's data off the phone, for Sign Out. What waits to be sent goes too, so ask first. */
export async function forgetAccount(teacherId: TeacherId): Promise<void> {
  const name = nameFor(teacherId);
  for (const store of open) if (store.isFor(name)) open.delete(store);
  shelf().write([{ start: `${name} ` }]);
  const theirs = (await shelf().files.list()).filter(({ owner }) => owner === name);
  if (theirs.length) await shelf().files.remove(theirs.map(({ id }) => id));
}

/** The name of every account whose data this phone has, as each of its rows' spaces begins. */
export const accountsHere = async (): Promise<readonly string[]> => shelf().spaces();

/** Nobody is signed in: the classes of whoever was go from the phone, and an answer still on its way brings none back. What had
    yet to be sent stays for that teacher's next sign-in. */
export async function forgetClasses(): Promise<void> {
  for (const store of open) store.forgetClasses();
  open.clear();
}
