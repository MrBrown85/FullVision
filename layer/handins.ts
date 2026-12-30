// Work that is handed in, as a screen reads it, and what a teacher does to it: Add Work, Replace, Handed In on Paper and
// Unsubmit. A student's own work is never written over: the server refuses any that comes while other work is in.
import { markKey } from './change.ts';
import type { Change, Refusal } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { Files } from './files.ts';
import type { AssessmentId, ClassId, FileId, HandinId, StudentId } from './ids.ts';
import { revisionIn } from './revision.ts';
import type { Teams } from './teams.ts';
import { editsOf, fieldsIn, namedIn } from './things.ts';
import type { Thing, Things } from './things.ts';
import { madeAt } from './view.ts';
import type { Cell } from './work.ts';
import { newestFirst } from './when.ts';

export const MOST_PAGES = 30;

type HandinFile = Thing<'file'>;

interface Handin extends Thing<'handin'> {
  /** By the server's clock. Null: not sent yet. */
  readonly at: string | null;
  /** In their order. */
  readonly files: readonly HandinFile[];
}

/** A page, or the document pages were made from, as the teacher chose it. */
interface NewFile extends Partial<Pick<Fields<'file'>, 'kind' | 'width' | 'height' | 'rotation'>> {
  readonly data: Blob;
  readonly small?: Blob;
  readonly type: string;
  readonly sha256: string;
}

/** new: nothing is in. writing: the same, for a Word file read as typed work, with its pictures as pages. add: on the
    end of what is in. replace: in place of the work the teacher saw. */
type How =
  'new' | 'add' | { readonly writing: NonNullable<Fields<'handin'>['writing']> } | { readonly replace: HandinId };

type Added =
  | { readonly change: string; readonly why?: undefined }
  /** `room`: how many more pages it takes. */
  | { readonly why: 'already in' | 'nothing in' | 'on paper' | 'too many pages'; readonly room: number };

/** Files the server would not put in, and whose they were to be. */
interface RefusedAdd {
  readonly change: string;
  readonly student: StudentId;
  readonly work: AssessmentId;
  readonly why: string;
  /** In their order. This device has the pictures: `files.open`. */
  readonly pages: readonly HandinFile[];
}

export interface Handins {
  /** One student's, the newest version first. On work a group hands in together, whichever member sent it. */
  of(classId: ClassId, cell: Cell): readonly Handin[];
  /** What more would go with: the newest version, or once it was sent back for revision, only what came after. */
  latest(classId: ClassId, cell: Cell): Handin | null;
  /** Rejects when the device has no room for the files: nothing is done then. Refused, they stay here: `refused`.
      `inPlaceOf`: refused changes whose files these are again. They go as these are kept, and only then. */
  add(classId: ClassId, cell: Cell, files: readonly NewFile[], how: How, inPlaceOf?: readonly string[]): Promise<Added>;
  /** Whether the server has the files a change made since the app opened put in. Never once it has refused them. */
  isIn(classId: ClassId, change: string): boolean;
  /** The oldest first. They stay on this device until the teacher has added them again, or doesn't want them. */
  refused(classId: ClassId): readonly RefusedAdd[];
  letGo(classId: ClassId, changes: readonly string[]): Promise<void>;
  /** For those of these with nothing in. Each is a change of its own, so one that is refused keeps no other back. */
  onPaper(classId: ClassId, work: AssessmentId, students: readonly StudentId[]): readonly string[];
  /** Turns a page for good: 0, 90, 180 or 270. */
  turn(classId: ClassId, page: FileId, rotation: number): string;
  /** Unsubmit. The grade stays, and the work can be put back. */
  remove(classId: ClassId, id: HandinId): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly files: Files;
  readonly teams: Pick<Teams, 'on'>;
  readonly newId: () => string;
}

/** The things of a list by what one field says, each in the list's order. Made once for a list: `things.list` gives a new
    one as soon as anything in the class changes. */
function openIndex<T extends object>(fieldOf: (each: T) => string | null) {
  const made = new WeakMap<readonly T[], Map<string | null, T[]>>();
  return (list: readonly T[], value: string): readonly T[] => {
    let by = made.get(list);
    if (!by) {
      by = new Map();
      for (const each of list) {
        const own = by.get(fieldOf(each));
        if (own) own.push(each);
        else by.set(fieldOf(each), [each]);
      }
      made.set(list, by);
    }
    return by.get(value) ?? [];
  };
}

class OpenHandins implements Handins {
  readonly #needs: Needs;
  readonly #ofWork = openIndex<Thing<'handin'>>(({ work }) => work);
  readonly #ofHandin = openIndex<HandinFile>(({ handin }) => handin);
  /** The files each change made since the app opened put in. */
  readonly #sent = new Map<string, readonly FileId[]>();

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  of(classId: ClassId, { student, work }: Cell): readonly Handin[] {
    const { changes, things } = this.#needs;
    const senders = this.#senders(classId, { student, work });
    const files = things.list(classId, 'file');
    return this.#ofWork(things.list(classId, 'handin'), work)
      .filter(({ student: sender }) => sender !== null && senders.includes(sender))
      .map(each => ({
        ...each,
        at: madeAt(changes.read(classId, `handin/${each.id}`)),
        files: this.#ofHandin(files, each.id),
      }))
      .sort((one, other) => other.version - one.version || newestFirst(one.at, other.at));
  }

  async add(
    classId: ClassId,
    cell: Cell,
    files: readonly NewFile[],
    how: How,
    inPlaceOf: readonly string[] = [],
  ): Promise<Added> {
    const { changes, newId } = this.#needs;
    const [latest] = this.#latest(classId, cell);
    const pages = how === 'add' ? (latest?.files.filter(({ kind }) => kind === 'page').length ?? 0) : 0;
    const added = files.filter(({ kind = 'page' }) => kind === 'page').length;
    const why = whyNot(latest, how) ?? (pages + added > MOST_PAGES ? 'too many pages' : null);
    if (why) return { why, room: MOST_PAGES - pages };

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a hand-in
    const handin = how === 'add' && latest ? latest.id : (newId() as HandinId);
    // From 1, as a student's own pages are, and as today's database asks.
    const start = Math.max(0, ...(how === 'add' && latest ? latest.files.map(({ position }) => position) : [])) + 1;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as above, for a file
    const kept = files.map(file => ({ ...file, id: newId() as FileId }));
    await this.#needs.files.keep(kept.map(({ id, data, small = null }) => ({ id, classId, data, small })));
    const edits = [
      ...(isReplacing(how) ? editsOf('handin', how.replace, { here: false }) : []),
      ...(how === 'add' ? [] : this.#making(classId, handin, cell, { onPaper: false, ...typedIn(how) })),
      ...pagesIn(handin, kept, start),
    ];
    const old = this.#ofThose(classId, inPlaceOf);
    const change = changes.add(classId, edits, {
      staysIfRefused: true,
      handsIn: cell,
      ...(old.changes.length && { inPlaceOf: old }),
    });
    this.#sent.set(
      change,
      kept.map(({ id }) => id),
    );
    return { change };
  }

  latest = (classId: ClassId, cell: Cell): Handin | null => this.#latest(classId, cell)[0] ?? null;

  isIn(classId: ClassId, change: string): boolean {
    const { changes, files } = this.#needs;
    if (changes.isWaiting(classId, change) || changes.refused(classId).some(each => each.change.id === change))
      return false;
    return this.#sent.get(change)?.every(id => !files.isLeft(id)) ?? false;
  }

  refused = (classId: ClassId): readonly RefusedAdd[] =>
    this.#needs.changes.refused(classId).flatMap(refusal => this.#refusedAdd(classId, refusal) ?? []);

  async letGo(classId: ClassId, changes: readonly string[]): Promise<void> {
    await this.#needs.files.drop(this.#ofThose(classId, changes).files);
    await this.#needs.changes.letGo(classId, changes);
    for (const change of changes) this.#sent.delete(change);
  }

  /** Those of these that were refused, and their files. */
  #ofThose(classId: ClassId, ids: readonly string[]): NonNullable<Change['inPlaceOf']> {
    const own = this.#needs.changes.refused(classId).flatMap(({ change }) => (ids.includes(change.id) ? change : []));
    return {
      changes: own.map(({ id }) => id),
      files: own.flatMap(({ edits }) => namedIn(edits, 'file').map(({ id }) => id)),
    };
  }

  #refusedAdd(classId: ClassId, { change, why }: Refusal): RefusedAdd | null {
    const all = namedIn(change.edits, 'file');
    // Added to other work, it says only which, and that may have been refused as well.
    const [made] = namedIn(change.edits, 'handin').filter(({ student }) => student !== null);
    const into = made ?? fieldsIn('handin', this.#needs.changes.read(classId, `handin/${all[0]?.handin}`));
    const home = into.student && into.work ? into : change.handsIn;
    if (!home?.student || !home.work) return null;
    const pages = all.filter(({ kind }) => kind === 'page').sort((one, other) => one.position - other.position);
    return { change: change.id, student: home.student, work: home.work, why, pages };
  }

  onPaper = (classId: ClassId, work: AssessmentId, students: readonly StudentId[]): readonly string[] =>
    students
      .filter(student => !this.#latest(classId, { student, work }).length)
      .map(student => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a hand-in
        const id = this.#needs.newId() as HandinId;
        return this.#needs.changes.add(classId, this.#making(classId, id, { student, work }, { onPaper: true }));
      });

  turn = (classId: ClassId, page: FileId, rotation: number): string =>
    this.#needs.changes.add(classId, editsOf('file', page, { rotation }));

  remove = (classId: ClassId, id: HandinId): string =>
    this.#needs.changes.add(classId, editsOf('handin', id, { here: false }));

  /** What is in now, the newest first: once it was sent back for revision, only what came after. */
  #latest(classId: ClassId, cell: Cell): readonly Handin[] {
    const asked = this.#revision(classId, cell);
    return this.of(classId, cell).filter(({ version }) => !asked || asked.isDone || version > asked.version);
  }

  #making(classId: ClassId, id: HandinId, { student, work }: Cell, more: Partial<Fields<'handin'>>) {
    const [newest] = this.of(classId, { student, work });
    const asked = this.#revision(classId, { student, work });
    const version = asked && !asked.isDone ? asked.version + 1 : (newest?.version ?? 1);
    return editsOf('handin', id, { here: true, student, work, version, ...more });
  }

  #revision = (classId: ClassId, cell: Cell) => revisionIn(this.#needs.changes.read(classId, markKey(cell)));

  #senders(classId: ClassId, { student, work }: Cell): readonly StudentId[] {
    const groups = this.#needs.teams.on(classId, work).filter(({ isTogether }) => isTogether);
    return groups.find(({ members }) => members.includes(student))?.members ?? [student];
  }
}

/** In their order, from place `start`. */
const pagesIn = (handin: HandinId, files: readonly (NewFile & { readonly id: FileId })[], start: number) =>
  files.flatMap(({ id, data, small, kind = 'page', type, sha256, width = null, height = null, rotation = 0 }, place) =>
    editsOf('file', id, {
      here: true,
      handin,
      kind,
      type,
      sha256,
      width,
      height,
      rotation,
      position: start + place,
      bytes: data.size,
      smallBytes: small?.size ?? null,
    }),
  );

/** The things of this kind that some edits are about, with what the edits put in them. */
const isReplacing = (how: How): how is { readonly replace: HandinId } => typeof how === 'object' && 'replace' in how;
const typedIn = (how: How): Partial<Fields<'handin'>> =>
  typeof how === 'object' && 'writing' in how ? { writing: how.writing } : {};

function whyNot(latest: Handin | undefined, how: How) {
  if (how === 'add') return latest ? (latest.onPaper ? 'on paper' : null) : 'nothing in';
  if (!isReplacing(how)) return latest ? 'already in' : null;
  if (!latest) return 'nothing in';
  return latest.id === how.replace ? null : 'already in';
}

export const openHandins = (needs: Needs): Handins => new OpenHandins(needs);
