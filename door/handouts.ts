// The handouts and links students open from an assessment: keeping them with the piece, and copying them with it. A file a
// teacher picks is made ready as today (data-api/handoutFiles.ts).
import type { Handout } from '../data-api/handoutFiles.ts';
import { heldFile, letFileGo } from '../data-api/handoutFiles.ts';
import { resourceHost } from '../shared/data-resources.ts';
import { HandoutFiles } from '../shared/handout-files.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { keepUnsaved } from './saving.ts';

export { holdPdf, linkFrom, readFiles } from '../data-api/handoutFiles.ts';
export type { FilesRead, Handout, LinkProblem } from '../data-api/handoutFiles.ts';

/** The class's Student Page is on. */
export const offersHandouts = kept((classId: ClassId): boolean =>
  Boolean(layer().things.read(classId, 'class', classId)?.studentPage),
);

/** They come with the class. */
export const lookForHandouts = (_classId: ClassId): void => undefined;

const TYPES = { html: 'text/html', txt: 'text/plain', epub: 'application/epub+zip', pdf: 'application/pdf' } as const;
const kindOf = ({ kind, type }: { readonly kind: string; readonly type: string }): Handout['kind'] => {
  if (kind === 'link') return 'link';
  return (['html', 'txt', 'epub'] as const).find(each => TYPES[each] === type) ?? 'pdf';
};

export const readHandouts = kept((classId: ClassId, id: AssessmentId): readonly Handout[] =>
  layer()
    .handouts.on(classId, id)
    .map(({ id: key, title, url, bytes, pages, isStored, ...file }) => ({
      key,
      isKept: true,
      kind: kindOf(file),
      title,
      url: url ?? '',
      site: url ? resourceHost(url) : '',
      pages: pages.length,
      size: HandoutFiles.sizeWord(bytes),
      isUploading: !isStored && file.kind !== 'link',
    })),
);

/** Rejects when it couldn't be kept. */
async function keep(classId: ClassId, work: AssessmentId, { key, kind, title, url }: Handout): Promise<void> {
  const { handouts } = layer();
  if (kind === 'link') return void handouts.addLink({ classId, work }, { title, url });
  const file = heldFile(key);
  if (!file) throw new Error('Its file is not here.');
  const { blob, pages } = file;
  await handouts.addFile(
    { classId, work },
    {
      title,
      file: blob.size ? { data: blob, type: TYPES[kind] } : null,
      pages: (pages ?? []).map(({ blob: data, mime: type }) => ({ data, type })),
    },
  );
  letFileGo(key);
}

/** Keeps what was added and takes off what was removed, once the piece is there. Answers with the names of any that
    could not be kept, as on a device with no room left. */
export async function saveHandouts(
  classId: ClassId,
  id: AssessmentId,
  was: readonly Handout[],
  now: readonly Handout[],
): Promise<readonly string[]> {
  const lost: string[] = [];
  const about = `handouts|${id}`;
  keepUnsaved(about, true); // leaving FullVision now would lose what is not kept yet
  const { handouts } = layer();
  for (const each of handouts.on(classId, id))
    if (was.some(({ key }) => key === each.id) && !now.some(({ key }) => key === each.id))
      handouts.remove(classId, each.id);
  for (const handout of now.filter(({ isKept }) => !isKept))
    await keep(classId, id, handout).catch(() => void lost.push(handout.title));
  keepUnsaved(about, false);
  return lost;
}

/** Gives a copy the handouts and links of the piece it was made from. One that can't be had is left out. */
export async function copyHandouts(
  from: { readonly classId: ClassId; readonly id: AssessmentId },
  to: { readonly classId: ClassId; readonly id: AssessmentId },
): Promise<void> {
  if (!offersHandouts(to.classId)) return;
  const { changes, handouts } = layer();
  for (const { pages, isStored: _isStored, ...handout } of handouts.on(from.classId, from.id)) {
    const place = { classId: to.classId, work: to.id };
    const copy = await handouts.copied(from.classId, [handout, ...pages], place).catch(() => null);
    if (copy) changes.add(to.classId, copy.edits);
  }
}
