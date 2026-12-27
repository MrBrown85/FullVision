// Work that is handed in, as a screen reads it, and what a teacher does to it: Add Work, Replace, Handed In on Paper and
// Unsubmit. A student's own work is never written over: the server refuses any that comes while other work is in.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { Files } from './files.ts';
import type { AssessmentId, ClassId, FileId, HandinId, StudentId } from './ids.ts';
import { markKey } from './change.ts';
import { revisionIn } from './revision.ts';
import type { Teams } from './teams.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { madeAt } from './view.ts';
import type { Cell } from './work.ts';

const MOST_PAGES = 30;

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

export interface Handins {
  /** One student's, the newest version first. On work a group hands in together, whichever member sent it. */
  of(classId: ClassId, cell: Cell): readonly Handin[];
  /** Rejects when the device has no room for the files: nothing is done then. */
  add(classId: ClassId, cell: Cell, files: readonly NewFile[], how: How): Promise<Added>;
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

class OpenHandins implements Handins {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  of(classId: ClassId, { student, work }: Cell): readonly Handin[] {
    const { changes, things } = this.#needs;
    const senders = this.#senders(classId, { student, work });
    const files = things.list(classId, 'file');
    return things
      .list(classId, 'handin')
      .filter(each => each.work === work && each.student !== null && senders.includes(each.student))
      .map(each => ({
        ...each,
        at: madeAt(changes.read(classId, `handin/${each.id}`)),
        files: files.filter(({ handin }) => handin === each.id),
      }))
      .sort((one, other) => other.version - one.version || (other.at ?? '~').localeCompare(one.at ?? '~'));
  }

  async add(classId: ClassId, cell: Cell, files: readonly NewFile[], how: How): Promise<Added> {
    const { changes, newId } = this.#needs;
    const [latest] = this.#latest(classId, cell);
    const pages = how === 'add' ? (latest?.files.filter(({ kind }) => kind === 'page').length ?? 0) : 0;
    const added = files.filter(({ kind = 'page' }) => kind === 'page').length;
    const why = whyNot(latest, how) ?? (pages + added > MOST_PAGES ? 'too many pages' : null);
    if (why) return { why, room: MOST_PAGES - pages };

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a hand-in
    const handin = how === 'add' && latest ? latest.id : (newId() as HandinId);
    const start = Math.max(-1, ...(how === 'add' && latest ? latest.files.map(({ position }) => position) : [])) + 1;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as above, for a file
    const kept = files.map(file => ({ ...file, id: newId() as FileId }));
    await this.#needs.files.keep(kept.map(({ id, data, small = null }) => ({ id, classId, data, small })));
    const change = changes.add(classId, [
      ...(isReplacing(how) ? editsOf('handin', how.replace, { here: false }) : []),
      ...(how === 'add' ? [] : this.#making(classId, handin, cell, { onPaper: false, ...typedIn(how) })),
      ...kept.flatMap(
        ({ id, data, small, kind = 'page', type, sha256, width = null, height = null, rotation = 0 }, place) =>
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
      ),
    ]);
    return { change };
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
