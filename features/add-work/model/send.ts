// Pressing Add Work: each student's pages, one after another, then On Paper. The web and the Mac both send by this.
import type { StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { Sent, WhyNotAdded } from '../../../data-api/sendWork.ts';
import { sendPages, setOnPaper } from '../../../data-api/sendWork.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { Adding, Run } from './run.ts';
import { answered } from './run.ts';
import { studentsOn } from './where.ts';
import type { Write, Writes } from './writes.ts';
import { isStopped } from './writes.ts';

type Change = (next: (was: Adding) => Adding) => void;
/** The pages of each file on the page, by the page's own name for it. */
type PagesOf = ReadonlyMap<string, readonly WorkPage[]>;

const onRun =
  (next: (run: Run) => Partial<Run>) =>
  (was: Adding): Adding => ({ ...was, run: { ...was.run, ...next(was.run) } });

const stopped = (why: WhyNotAdded): Sent => ({ state: 'refused', why, room: 0, upload: '' });

/** After a full class or computer the rest are told why, and not tried. */
async function sendEach(writes: readonly Write[], pages: PagesOf, step: () => void, change: Change): Promise<void> {
  const full: { readonly why: WhyNotAdded; readonly write: Write }[] = [];
  for (const write of writes) {
    step();
    const own = write.fileIds.flatMap(id => pages.get(id) ?? []);
    const stop = full.find(each => isStopped(each.why, each.write, write));
    const sent = stop ? stopped(stop.why) : await sendPages(write.cell, own, write.how, write.seen, write.kept);
    if (sent.why && isStopped(sent.why, write, write)) full.push({ why: sent.why, write });
    const hashes = own.map(({ hash }) => hash);
    change(was => answered(was, write, hashes, sent));
  }
}

/** For everyone set to it. One not saved stays set. */
async function sendPaper(onPaper: Writes['onPaper'], step: (count: number) => void, change: Change): Promise<void> {
  for (const { classId, assessmentId, studentIds } of onPaper) {
    step(studentIds.length);
    const isSaved = await setOnPaper(classId, assessmentId, studentIds);
    change(onRun(() => ({ isPaperLost: !isSaved })));
    if (!isSaved) continue;
    change(({ pile, run }) => ({
      pile: { ...pile, onPaper: pile.onPaper.filter(id => !studentIds.includes(id)) },
      run: { ...run, onPaper: [...run.onPaper, ...studentIds] },
    }));
  }
}

/** How many students there is something to send for. */
export const countOf = ({ students, onPaper }: Writes): number =>
  students.length + onPaper.reduce((sum, { studentIds }) => sum + studentIds.length, 0);

export async function sendAll(writes: Writes, pages: PagesOf, change: Change): Promise<void> {
  const all = countOf(writes);
  let now = 0;
  const step = (count = 1) => {
    now += count;
    const at = { now, all };
    change(onRun(() => ({ step: at })));
  };
  try {
    await sendEach(writes.students, pages, step, change);
    await sendPaper(writes.onPaper, step, change);
  } finally {
    change(onRun(() => ({ step: null, hasRun: true })));
  }
}

/** On Paper on the finishing screen, which saves at once. */
export async function paperNow(places: readonly WorkPlace[], studentId: StudentId, change: Change): Promise<void> {
  const student = studentsOn(places).find(each => each.studentId === studentId);
  if (!student) return;
  const without = ({ paperNow: set }: Run) => set.filter(each => each.studentId !== studentId);
  change(onRun(run => ({ paperNow: [...without(run), { studentId, isSaved: false }] })));
  const isSaved = await setOnPaper(student.classId, student.assessmentId, [studentId]);
  const set = isSaved ? [{ studentId, isSaved }] : [];
  change(onRun(run => ({ paperNow: [...without(run), ...set], isPaperLost: !isSaved })));
}

export const leftNotIn = (was: Adding, studentId: StudentId): Adding =>
  onRun(({ leftAlone }) => ({ leftAlone: [...leftAlone, studentId] }))(was);
