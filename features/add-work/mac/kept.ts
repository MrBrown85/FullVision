// Work this Mac keeps because the server refused it after the teacher had left Add Work: back on its student as the page
// opens, and gone from the Mac once it is added or taken off. The web's is useKept.ts.
import type { KeptWork } from '../../../data-api/keptWork.ts';
import { holdKeptWork, letKeptWorkGo, openKeptWork, readKeptWork } from '../../../data-api/keptWork.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { Adding } from '../model/run.ts';
import { broughtBack } from '../model/run.ts';
import { studentsOn } from '../model/where.ts';

type Put = (id: string, pages: readonly WorkPage[], next: (was: Adding) => Adding) => void;

const nameOf = ({ classId, assessmentId }: WorkPlace): string => `${classId} ${assessmentId}`;

async function bringBack(places: readonly WorkPlace[], place: WorkPlace, work: KeptWork, put: Put): Promise<void> {
  const { upload, studentId } = work;
  const pages = await openKeptWork(upload);
  if (!pages.length) return;
  const file = { id: `kept-${upload}`, name: '', pages: pages.length, refusal: '' };
  const shortName = studentsOn(places).find(each => each.studentId === studentId)?.shortName ?? '';
  put(file.id, pages, was => {
    const isHere = was.pile.files.some(({ kept }) => kept === upload) || was.run.tries.some(t => t.upload === upload);
    return isHere ? was : broughtBack(was, { ...place, studentId }, shortName, file, upload);
  });
}

/** Asked once there are students to put it on. Each place is looked at once while it is on the page: `lookedAt` has the
 * names of those already looked at. */
export function keptBrought(places: readonly WorkPlace[], lookedAt: Set<string>, put: Put): void {
  const here = places.map(nameOf);
  for (const name of lookedAt) if (!here.includes(name)) lookedAt.delete(name);
  for (const place of places) {
    if (lookedAt.has(nameOf(place))) continue;
    lookedAt.add(nameOf(place));
    for (const work of readKeptWork(place)) bringBack(places, place, work, put).catch(reportError);
  }
}

const uploadsOn = ({ pile }: Adding): readonly string[] => [...new Set(pile.files.flatMap(({ kept }) => kept || []))];
const refusedIn = ({ run }: Adding): readonly string[] =>
  run.tries.flatMap(({ upload, refused }) => (refused && upload ? upload : []));

/** What was refused is kept until the teacher says, and what has been added again or taken off is let go. */
export function keptFollowed(was: Adding, now: Adding): void {
  if (was === now) return;
  const refused = refusedIn(now);
  if (refused.length) holdKeptWork(refused);
  const here = uploadsOn(now);
  const gone = uploadsOn(was).filter(upload => !here.includes(upload));
  if (gone.length) letKeptWorkGo(gone).catch(reportError);
}
