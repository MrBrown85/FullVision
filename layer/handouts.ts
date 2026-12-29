// What a teacher gives out with a piece of work: links, and files. A PDF is kept as its pages, with the PDF itself when
// there is one. Students see one once every file of it is stored. A quiz's pictures are copied here too.
import type { Edit } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import { hashOf } from './hash.ts';
import type { Files } from './files.ts';
import type { AssessmentId, ClassId, FileId } from './ids.ts';
import type { KeptFile } from './store.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';

type Kept = Thing<'file'>;
interface Handout extends Kept {
  readonly pages: readonly Kept[];
  /** Whether every file of it is stored. */
  readonly isStored: boolean;
}
interface Place {
  readonly classId: ClassId;
  readonly work: AssessmentId;
}
interface NewFile {
  readonly data: Blob;
  readonly type: string;
}

export interface Handouts {
  /** In their order. */
  on(classId: ClassId, work: AssessmentId): readonly Handout[];
  addLink(place: Place, link: { readonly title: string; readonly url: string }): string;
  /** `file`: null for a PDF with nothing kept but its pages. Rejects when the device has no room: nothing is done then. */
  addFile(
    place: Place,
    handout: { readonly title: string; readonly file: NewFile | null; readonly pages: readonly NewFile[] },
  ): Promise<string>;
  /** One on a quiz's question, which names it by this id. `title`: what it shows, in words. Rejects as `addFile` does. */
  addPicture(place: Place, picture: NewFile & { readonly id: FileId; readonly title: string }): Promise<string>;
  remove(classId: ClassId, id: FileId): string;
  /** Copies of these for another piece: the edits that name them, and the new id of each. Rejects when one can't be had. */
  copied(
    from: ClassId,
    files: readonly Kept[],
    to: Place,
  ): Promise<{ readonly edits: readonly Edit[]; readonly ids: ReadonlyMap<FileId, FileId> }>;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly files: Files;
  readonly newId: () => string;
}

class OpenHandouts implements Handouts {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  on(classId: ClassId, work: AssessmentId): readonly Handout[] {
    const all = this.#needs.things.list(classId, 'file').filter(file => file.work === work);
    return all
      .filter(({ kind }) => kind === 'handout' || kind === 'link')
      .map(handout => {
        const pages = all.filter(({ partOf }) => partOf === handout.id);
        const files = [...(handout.type ? [handout] : []), ...pages];
        return { ...handout, pages, isStored: files.every(({ arrivedAt }) => arrivedAt !== null) };
      });
  }

  addLink = (place: Place, { title, url }: Parameters<Handouts['addLink']>[1]): string =>
    this.#needs.changes.add(place.classId, [
      ...editsOf('file', this.#newId(), { here: true, kind: 'link', title, url, ...this.#at(place) }),
    ]);

  async addFile(place: Place, { title, file, pages }: Parameters<Handouts['addFile']>[1]): Promise<string> {
    const id = this.#newId();
    const handout = { kind: 'handout' as const, title, ...this.#at(place) };
    const made = [
      ...(file ? [await this.#named(id, file, handout)] : [{ id, data: null, fields: handout }]),
      ...(await Promise.all(
        pages.map((page, before) =>
          this.#named(this.#newId(), page, { kind: 'page', work: place.work, partOf: id, position: before + 1 }),
        ),
      )),
    ];
    await this.#keep(
      place.classId,
      made.flatMap(({ id: own, data }) => (data ? [{ id: own, data, small: null }] : [])),
    );
    return this.#needs.changes.add(
      place.classId,
      made.flatMap(({ id: own, fields }) => editsOf('file', own, { here: true, ...fields })),
    );
  }

  async addPicture({ classId, work }: Place, { id, title, ...file }: Parameters<Handouts['addPicture']>[1]) {
    const { data, fields } = await this.#named(id, file, { kind: 'picture', work, ...(title && { title }) });
    await this.#keep(classId, [{ id, data, small: null }]);
    return this.#needs.changes.add(classId, editsOf('file', id, { here: true, ...fields }));
  }

  remove = (classId: ClassId, id: FileId): string => this.#needs.things.remove(classId, 'file', id);

  async copied(from: ClassId, files: readonly Kept[], { classId, work }: Place): ReturnType<Handouts['copied']> {
    const ids = new Map(files.map(({ id }) => [id, this.#newId()]));
    const isStored = ({ type }: Kept): boolean => Boolean(type);
    const data = await Promise.all(
      files.filter(isStored).map(async file => ({
        id: ids.get(file.id) ?? file.id,
        data: await this.#needs.files.open(from, file, 'whole'),
        small: file.smallBytes ? await this.#needs.files.open(from, file, 'small') : null,
      })),
    );
    await this.#keep(classId, data);
    const edits = files.flatMap(({ id, arrivedAt: _at, storedAs: _as, audio: _audio, isByStudent: _by, ...file }) =>
      editsOf('file', ids.get(id) ?? id, {
        here: true,
        ...file,
        work,
        title: file.title || null,
        partOf: file.partOf && (ids.get(file.partOf) ?? null),
      }),
    );
    return { edits, ids };
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a file
  #newId = (): FileId => this.#needs.newId() as FileId;

  /** After those there. */
  #at({ classId, work }: Place): Pick<Fields<'file'>, 'work' | 'position'> {
    return { work, position: Math.max(-1, ...this.on(classId, work).map(({ position }) => position)) + 1 };
  }

  #named = async (id: FileId, { data, type }: NewFile, about: Partial<Fields<'file'>>) => ({
    id,
    data,
    fields: { ...about, type, bytes: data.size, sha256: await hashOf(data) },
  });

  #keep = (classId: ClassId, files: readonly Omit<KeptFile, 'classId'>[]): Promise<void> =>
    this.#needs.files.keep(files.map(file => ({ ...file, classId })));
}

export const openHandouts = (needs: Needs): Handouts => new OpenHandouts(needs);
