import { useState } from 'react';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { Sent, WhyNotAdded } from '../../../data-api/sendWork.ts';
import { sendPages, setOnPaper } from '../../../data-api/sendWork.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { Adding, Run } from '../model/run.ts';
import { answered } from '../model/run.ts';
import { studentsOn } from '../model/where.ts';
import type { Which, Write, Writes } from '../model/writes.ts';
import { isStopped, writesOf } from '../model/writes.ts';
import type { Change } from './useNews.ts';
import type { PagesOf } from './usePages.ts';

const onRun =
  (next: (run: Run) => Partial<Run>) =>
  (was: Adding): Adding => ({ ...was, run: { ...was.run, ...next(was.run) } });

const stopped = (why: WhyNotAdded): Sent => ({ state: 'refused', why, room: 0, upload: '' });

/** Each student's pages, one after another. After a full class or computer the rest are told why, and not tried. */
async function sendEach(writes: readonly Write[], pages: PagesOf, step: () => void, change: Change): Promise<void> {
  const full: { readonly why: WhyNotAdded; readonly write: Write }[] = [];
  for (const write of writes) {
    step();
    const own = write.fileIds.flatMap(id => pages.get(id) ?? []);
    const stop = full.find(each => isStopped(each.why, each.write, write));
    const sent = stop ? stopped(stop.why) : await sendPages(write.cell, own, write.how, write.seen);
    if (sent.why && isStopped(sent.why, write, write)) full.push({ why: sent.why, write });
    const hashes = own.map(({ hash }) => hash);
    change(was => answered(was, write, hashes, sent));
  }
}

/** Then On Paper, for everyone set to it. One not saved stays set. */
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

interface OnPage {
  readonly places: readonly WorkPlace[];
  readonly adding: Adding;
  readonly pages: PagesOf;
}

/** Pressing Add Work, and what can be pressed once it has run. Nothing else can be changed while it does. */
export function useRun({ places, adding, pages }: OnPage, setAdding: Change) {
  const { box, ask } = useQuestion();
  const [isRunning, setIsRunning] = useState(false);
  const send = async (which: Which) => {
    const { students, onPaper, question } = writesOf(places, adding, which);
    const all = students.length + onPaper.reduce((sum, { studentIds }) => sum + studentIds.length, 0);
    if (!all || (question && !(await ask({ ...question, isDanger: true })))) return;
    let now = 0;
    const step = (count = 1) => {
      now += count;
      const at = { now, all };
      setAdding(onRun(() => ({ step: at })));
    };
    try {
      await sendEach(students, pages, step, setAdding);
      await sendPaper(onPaper, step, setAdding);
    } finally {
      setAdding(onRun(() => ({ step: null, hasRun: true })));
    }
  };
  const press = (which: Which) => {
    if (isRunning) return;
    setIsRunning(true);
    send(which)
      .catch(reportError)
      .finally(() => setIsRunning(false));
  };
  return {
    question: box,
    isRunning,
    addAll: () => press('all'),
    addAgainAll: () => press('again'),
    addAgain: (studentId: StudentId, forId: AssessmentId | null) => press({ studentId, forId }),
    ...finishing(places, setAdding),
  };
}

/** The finishing screen's buttons, each for one student. */
function finishing(places: readonly WorkPlace[], setAdding: Change) {
  const paperNow = async (studentId: StudentId) => {
    const student = studentsOn(places).find(each => each.studentId === studentId);
    if (!student) return;
    const without = ({ paperNow: set }: Run) => set.filter(each => each.studentId !== studentId);
    setAdding(onRun(run => ({ paperNow: [...without(run), { studentId, isSaved: false }] })));
    const isSaved = await setOnPaper(student.classId, student.assessmentId, [studentId]);
    const set = isSaved ? [{ studentId, isSaved }] : [];
    setAdding(onRun(run => ({ paperNow: [...without(run), ...set], isPaperLost: !isSaved })));
  };
  return {
    paperNow: (studentId: StudentId) => void paperNow(studentId).catch(reportError),
    leaveNotIn: (studentId: StudentId) =>
      setAdding(onRun(({ leftAlone }) => ({ leftAlone: [...leftAlone, studentId] }))),
  };
}
