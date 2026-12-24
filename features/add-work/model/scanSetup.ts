// Set Up Like Last Time: a new scan starts with the choices of the last one, and says so. The order of the pile is never
// brought back: only the teacher can say that this one is sorted.
import type { readLastSetup, SplitSetup } from '../../../data-api/addWorkKept.ts';
import type { Scan } from './scan.ts';
import { blanksLeftOut, evenShare, perStudentSet } from './scan.ts';

type LastSetup = NonNullable<ReturnType<typeof readLastSetup>>;

export interface SetUp {
  readonly scan: Scan;
  /** "From Cell Lab: 2 pages per student, blank pages kept. Change anything below." '' when last time changed nothing. */
  readonly said: string;
}

const setupOf = ({ perStudent, leavesBlanksOut }: Scan): SplitSetup => ({ perStudent, leavesBlanksOut });

function wordsOf({ perStudent, leavesBlanksOut }: Partial<SplitSetup>): string {
  return [
    perStudent === undefined ? '' : `${perStudent} ${perStudent === 1 ? 'page' : 'pages'} per student`,
    leavesBlanksOut === undefined ? '' : `blank pages ${leavesBlanksOut ? 'left out' : 'kept'}`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** A scan that divides evenly keeps its own number of pages. */
export function likeLastTime(fresh: Scan, last: LastSetup | null, students: number): SetUp {
  if (!last) return { scan: fresh, said: '' };
  const cut = blanksLeftOut(fresh, last.leavesBlanksOut);
  const scan = perStudentSet(cut, evenShare(cut, students) ?? last.perStudent);
  const changed = {
    ...(scan.perStudent !== fresh.perStudent && { perStudent: scan.perStudent }),
    ...(scan.leavesBlanksOut !== fresh.leavesBlanksOut && { leavesBlanksOut: scan.leavesBlanksOut }),
  };
  const words = wordsOf(changed);
  if (!words) return { scan: fresh, said: '' };
  const from = last.title ? `From ${last.title}` : 'From your last scan';
  return { scan, said: `${from}: ${words.charAt(0).toUpperCase()}${words.slice(1)}. Change anything below.` };
}

/** Start Fresh, and what it says. */
export function startedFresh(scan: Scan, fresh: SplitSetup): SetUp {
  const next = perStudentSet(blanksLeftOut(scan, fresh.leavesBlanksOut), fresh.perStudent);
  return { scan: next, said: `Started fresh: ${wordsOf(setupOf(next))}.` };
}
