// Work a teacher added that the server refused once they had gone on, or had left Add Work. Its pages stay on this device,
// for the student they were for, until the teacher adds them again or takes them off (Colin, Dec 23 2026: "Keep them on this
// computer").
import type { KeptWork } from '../data-api/keptWork.ts';
import type { WorkPlace } from '../data-api/sameAssessment.ts';
import type { WorkPage } from '../data-api/workPages.ts';
import { layer } from './parts.ts';

export type { KeptWork } from '../data-api/keptWork.ts';

/** This device's refused work for one assessment, the oldest first. */
export const readKeptWork = ({ classId, assessmentId }: WorkPlace): readonly KeptWork[] =>
  layer()
    .handins.refused(classId)
    .filter(({ work }) => work === assessmentId)
    .map(({ change, student }) => ({ upload: change, studentId: student }));

/** With the class it is in. */
function keptIn(uploads: readonly string[]) {
  const { changes, handins } = layer();
  return changes.opened().flatMap(classId =>
    handins
      .refused(classId)
      .filter(({ change }) => uploads.includes(change))
      .map(work => ({ classId, work })),
  );
}

/** Safari can't read a picture that came from the device once the device has let it go, and these outlast that. */
const copyOf = async (picture: Blob): Promise<Blob> => new Blob([await picture.arrayBuffer()], { type: picture.type });

/** Its pages, in order. None when any is no longer on this device: part of a piece of work is never added as the whole. */
export async function openKeptWork(upload: string): Promise<readonly WorkPage[]> {
  const [own] = keptIn([upload]);
  if (!own) return [];
  const { classId, work } = own;
  const { files } = layer();
  const pages = work.pages.map(async (page): Promise<WorkPage> => {
    const [blob, thumb] = await Promise.all([files.open(classId, page, 'whole'), files.open(classId, page, 'small')]);
    return {
      blob: await copyOf(blob),
      thumb: await copyOf(thumb),
      hash: page.sha256 ?? '',
      width: page.width ?? 0,
      height: page.height ?? 0,
    };
  });
  return Promise.all(pages).catch(() => []);
}

/** Nothing takes refused work off this device but `letKeptWorkGo`. */
export const holdKeptWork = (_uploads: readonly string[]): void => undefined;

/** The teacher has added them again, or taken them off. Work that is still on its way is left alone. */
export async function letKeptWorkGo(uploads: readonly string[]): Promise<void> {
  for (const { classId, work } of keptIn(uploads)) await layer().handins.letGo(classId, [work.change]);
}
