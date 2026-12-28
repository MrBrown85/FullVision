// Bulletins: posts to a class. One written with no internet waits like any change, and students see it once every page of
// its files is stored. Who has seen it isn't kept on the device: the server is asked.
import type { Refusal } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { Files } from './files.ts';
import type { BulletinId, ClassId, FileId, StudentId } from './ids.ts';
import { editsOf, namedIn } from './things.ts';
import type { Thing, Things } from './things.ts';
import { newestFirst } from './when.ts';

interface Bulletin extends Thing<'bulletin'> {
  /** Students can see it. */
  readonly isPosted: boolean;
}

interface NewPage {
  readonly data: Blob;
  readonly small?: Blob;
  readonly type: string;
  readonly sha256: string;
}
/** A photo, or a document as its pages: new ones, or those it was posted with. */
interface Paper {
  readonly name: string;
  readonly kind: 'photo' | 'pdf';
  readonly pages: readonly (NewPage | FileId)[];
  /** It came once the bulletin was posted. */
  readonly isAdded?: true;
}

/** One the server turned down. It stays on this device until it is let go. */
interface RefusedPost {
  readonly change: string;
  /** By this device's clock. */
  readonly writtenAt: number;
  readonly bulletin: Thing<'bulletin'>;
}

type Written = Partial<Omit<Fields<'bulletin'>, 'files' | 'editedAt' | 'postedAt'>>;

/** The students who have seen a bulletin, and the reaction each left. */
type Readers = Readonly<Record<StudentId, { readonly seenAt: string; readonly reaction: string | null }>>;

export interface Bulletins {
  /** The newest first, those waiting to be sent before any. */
  list(classId: ClassId): readonly Bulletin[];
  /** Null, and nothing is done: it says nothing. Rejects when the device has no room for its files: nothing is done then. */
  post(
    classId: ClassId,
    bulletin: Written,
    files: readonly Paper[],
  ): Promise<{ readonly id: BulletinId; readonly change: string } | null>;
  /** The oldest first. */
  refused(classId: ClassId): readonly RefusedPost[];
  letGo(classId: ClassId, change: string): Promise<void>;
  /** `files`: these, in place of those it has. It stays posted while a new one is on its way. Other words, another link or other files show as edited. Null, and nothing is
      done: it would say nothing. Rejects as `post` does. */
  set(classId: ClassId, id: BulletinId, puts: Written, files?: readonly Paper[]): Promise<string | null>;
  remove(classId: ClassId, id: BulletinId): string;
  /** Shows it again to these students, or with none named to everyone who hasn't seen it. */
  remind(classId: ClassId, id: BulletinId, students: readonly StudentId[]): string;
  /** Rejects when there is no answer. */
  readers(classId: ClassId, ids: readonly BulletinId[]): Promise<Readonly<Record<BulletinId, Readers>>>;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly files: Files;
  readonly readers: Bulletins['readers'];
  readonly now: () => Date;
  readonly newId: () => string;
}

const EDITED = ['kind', 'words', 'link', 'linkTitle'];

class OpenBulletins implements Bulletins {
  readonly #needs: Needs;
  readonly readers: Bulletins['readers'];

  constructor(needs: Needs) {
    this.#needs = needs;
    this.readers = needs.readers;
  }

  list = (classId: ClassId): readonly Bulletin[] =>
    this.#needs.things
      .list(classId, 'bulletin')
      .map(bulletin => ({ ...bulletin, postedAt: this.#postedAt(classId, bulletin) }))
      .map(bulletin => ({ ...bulletin, isPosted: bulletin.postedAt !== null }))
      .sort((one, other) => newestFirst(one.postedAt, other.postedAt));

  async post(classId: ClassId, bulletin: Written, papers: readonly Paper[]): ReturnType<Bulletins['post']> {
    if (!bulletin.words?.trim() && !bulletin.link && !papers.length) return null;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a bulletin
    const id = this.#needs.newId() as BulletinId;
    const { files, edits } = await this.#filed(classId, id, papers);
    const made = editsOf('bulletin', id, { here: true, kind: 'announcement', ...bulletin, files });
    return { id, change: this.#needs.changes.add(classId, [...made, ...edits], { staysIfRefused: true }) };
  }

  refused = (classId: ClassId): readonly RefusedPost[] =>
    this.#needs.changes.refused(classId).flatMap(({ change }: Refusal) => {
      const [bulletin] = namedIn(change.edits, 'bulletin');
      return bulletin ? [{ change: change.id, writtenAt: change.madeAt, bulletin }] : [];
    });

  async letGo(classId: ClassId, id: string): Promise<void> {
    const { changes, files } = this.#needs;
    const own = changes.refused(classId).filter(({ change }) => change.id === id);
    await files.drop(own.flatMap(({ change }) => namedIn(change.edits, 'file').map(file => file.id)));
    await changes.letGo(classId, [id]);
  }

  async set(...[classId, id, puts, papers]: Parameters<Bulletins['set']>): Promise<string | null> {
    const { changes, things } = this.#needs;
    const had = things.read(classId, 'bulletin', id);
    const { words, link } = { words: '', link: null, ...had, ...puts };
    if (!words.trim() && !link && !(papers ?? had?.files ?? []).length) return null;
    const { files, edits } = papers
      ? await this.#filed(classId, id, papers.map(addedTo))
      : { files: undefined, edits: [] };
    const pages = files?.flatMap(paper => paper.pages);
    const gone = pages ? (had?.files.flatMap(paper => paper.pages) ?? []).filter(page => !pages.includes(page)) : [];
    const isEdited = Boolean(papers) || Object.keys(puts).some(field => EDITED.includes(field));
    const editedAt = isEdited ? this.#needs.now().toISOString() : undefined;
    return changes.add(classId, [
      ...editsOf('bulletin', id, { ...puts, files, editedAt }),
      ...edits,
      ...gone.flatMap(page => editsOf('file', page, { here: false })),
    ]);
  }

  remove = (classId: ClassId, id: BulletinId): string => this.#needs.things.remove(classId, 'bulletin', id);

  remind(classId: ClassId, bulletin: BulletinId, students: readonly StudentId[]): string {
    const { changes, newId } = this.#needs;
    const named = students.length ? students : [null];
    const edits = named.flatMap(student => editsOf('reminder', newId(), { here: true, bulletin, student }));
    return changes.add(classId, edits);
  }

  /** Keeps the new pages of these on the device. Answers what the bulletin lists, and the edits that name the new ones. */
  async #filed(classId: ClassId, bulletin: BulletinId, papers: readonly Paper[]) {
    const kept = papers.map(({ pages, ...paper }) => ({
      ...paper,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a file
      pages: pages.map(page => (typeof page === 'string' ? { id: page } : { id: this.#needs.newId() as FileId, page })),
    }));
    const added = kept.flatMap(({ pages }) => pages.flatMap(({ id, page }) => (page ? [{ id, ...page }] : [])));
    await this.#needs.files.keep(added.map(({ id, data, small = null }) => ({ id, classId, data, small })));
    return {
      files: kept.map(paper => ({ ...paper, pages: paper.pages.map(({ id }) => id) })),
      edits: added.flatMap(({ id, data, small, type, sha256 }, position) => {
        const sizes = { bytes: data.size, smallBytes: small?.size ?? null };
        return editsOf('file', id, { here: true, bulletin, kind: 'page', type, sha256, position, ...sizes });
      }),
    };
  }

  /** When students could first see it. Null: they can't yet. */
  #postedAt(classId: ClassId, { postedAt, files }: Thing<'bulletin'>): string | null {
    const { things } = this.#needs;
    const own = files.filter(({ isAdded }) => !isAdded);
    const came = own.flatMap(({ pages }) => pages.map(id => things.read(classId, 'file', id)?.arrivedAt ?? null));
    return came.reduce((last, each) => (last && each ? (last > each ? last : each) : null), postedAt);
  }
}

/** One with new pages joins a bulletin that students have. */
const addedTo = (paper: Paper): Paper =>
  paper.pages.some(page => typeof page !== 'string') ? { ...paper, isAdded: true } : paper;

export const openBulletins = (needs: Needs): Bulletins => new OpenBulletins(needs);
