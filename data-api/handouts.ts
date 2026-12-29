// The handouts and links students open from an assessment: keeping them with the piece, and copying them with it. A file a
// teacher picks is made ready in handoutFiles.ts.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, oneOf, textOf } from './check.ts';
import type { Handout, Held } from './handoutFiles.ts';
import { heldFile, holdFile, letFileGo, newKey } from './handoutFiles.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { keepUnsaved } from './saving.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import {
  addAssessmentHandoutFile,
  openAssessmentHandoutFile,
  openAssessmentHandoutOriginal,
  openAssessmentHandoutPage,
} from '../shared/data-handout-files.ts';
import {
  addAssessmentHandout,
  addAssessmentLink,
  assessmentResourcesOffered,
  getAssessmentResources,
  refreshAssessmentResources,
  removeAssessmentResource,
} from '../shared/data-resources.ts';
import { HandoutFiles } from '../shared/handout-files.ts';

export { holdPdf, linkFrom, readFiles } from './handoutFiles.ts';
export type { FilesRead, Handout, LinkProblem } from './handoutFiles.ts';

// The class's handouts were read, or one has gone up. The data layer tells nothing else of it.
document.addEventListener('fv:resources-changed', noteChoice);

/** The class's Student Page is on, and the server can keep them. */
export const offersHandouts = kept(
  (classId: ClassId): boolean =>
    fieldsOf(getReturnSettings(classId))['student_page'] === true && Boolean(assessmentResourcesOffered(classId)),
);

/** Reads the class's handouts again, for a form that opens on one. */
export const lookForHandouts = (classId: ClassId): void => void refreshAssessmentResources(classId).catch(() => {});

export const readHandouts = kept((classId: ClassId, id: AssessmentId): readonly Handout[] =>
  getAssessmentResources(classId, id).map(row => ({
    key: row.id,
    isKept: true,
    kind: oneOf(row.kind, ['pdf', 'html', 'txt', 'epub']) ?? 'link',
    title: row.title,
    url: textOf(row.url),
    site: textOf(row.host),
    pages: row.pageCount,
    size: HandoutFiles.sizeWord(row.bytes),
    isUploading: row.status === 'uploading',
  })),
);

async function keep(classId: ClassId, id: AssessmentId, { key, kind, title, url }: Handout): Promise<boolean> {
  if (kind === 'link') return (await addAssessmentLink(classId, id, url, title)).ok;
  const file = heldFile(key);
  if (!file) return false;
  const answer = await (kind === 'pdf'
    ? addAssessmentHandout(classId, id, title, file.pages ?? [], file.blob)
    : addAssessmentHandoutFile(classId, id, title, kind, file.blob));
  if (answer.ok) letFileGo(key);
  return answer.ok;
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
  for (const gone of was.filter(({ key }) => !now.some(one => one.key === key)))
    await removeAssessmentResource(classId, gone.key);
  for (const handout of now.filter(({ isKept }) => !isKept))
    if (!(await keep(classId, id, handout).catch(() => false))) lost.push(handout.title);
  keepUnsaved(about, false);
  return lost;
}

/** One handout's file, from this device or the server. Null when it can't be had. */
async function fileOf(classId: ClassId, { key, kind, pages }: Handout): Promise<Held | null> {
  if (kind !== 'pdf') {
    const file = await openAssessmentHandoutFile(classId, key);
    return file && { blob: file.blob, pages: null };
  }
  const drawn = await Promise.all(
    Array.from({ length: pages }, async (_, at) => {
      const page = await openAssessmentHandoutPage(classId, key, at);
      if (!page) return null;
      // oxlint-disable-next-line no-restricted-globals -- a blob: address of this page's own, which only fetch reads back
      const blob = await (await fetch(page.url)).blob();
      page.release();
      return { blob, mime: 'image/jpeg' };
    }),
  );
  const whole = await openAssessmentHandoutOriginal(classId, key);
  const found = drawn.flatMap(page => page ?? []);
  return found.length === pages ? { blob: whole?.blob ?? new Blob(), pages: found } : null;
}

/** Gives a copy the handouts and links of the piece it was made from. */
export async function copyHandouts(
  from: { readonly classId: ClassId; readonly id: AssessmentId },
  to: { readonly classId: ClassId; readonly id: AssessmentId },
): Promise<void> {
  if (!offersHandouts(to.classId)) return;
  await refreshAssessmentResources(from.classId).catch(() => {});
  for (const handout of readHandouts(from.classId, from.id)) {
    const file = handout.kind === 'link' ? null : await fileOf(from.classId, handout).catch(() => null);
    const key = newKey();
    if (file) holdFile(key, file);
    await keep(to.classId, to.id, { ...handout, key, isKept: false }).catch(() => false);
  }
}
