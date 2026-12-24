import { useEffect, useEffectEvent, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PagesMade } from '../../../data-api/workPages.ts';
import { makePages } from '../../../data-api/workPages.ts';
import type { BeingRead } from '../model/page.ts';

/** A file to read. */
export interface Job {
  readonly id: string;
  readonly file: File;
  /** Whose it is, when it was put on a student. */
  readonly studentId: StudentId | null;
}

/** The files not read yet, and how many of the page's own have been since it last had none. */
interface Queue {
  readonly jobs: readonly Job[];
  readonly done: number;
}

function beingRead({ jobs, done }: Queue): Pick<BeingRead, 'done' | 'all' | 'studentIds'> {
  const own = jobs.filter(({ studentId }) => !studentId).length;
  return { done, all: own && done + own, studentIds: jobs.flatMap(({ studentId }) => studentId ?? []) };
}

function afterFirst({ jobs, done }: Queue): Queue {
  const [first, ...rest] = jobs;
  if (rest.every(({ studentId }) => studentId)) return { jobs: rest, done: 0 };
  return { jobs: rest, done: done + Number(!first?.studentId) };
}

/** Reads files into pages one at a time. More join the end. */
export function useReading(onRead: (job: Job, made: PagesMade) => void) {
  const [queue, setQueue] = useState<Queue>({ jobs: [], done: 0 });
  const land = useEffectEvent((job: Job, made: PagesMade) => {
    onRead(job, made);
    setQueue(afterFirst);
  });
  const [job] = queue.jobs;
  useEffect(() => {
    if (!job) return;
    let isLeft = false;
    makePages(job.file)
      .then(made => (isLeft ? undefined : land(job, made)))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [job]);
  return {
    reading: beingRead(queue),
    add: (files: readonly File[], studentId: StudentId | null) => {
      const jobs = files.map(file => ({ id: crypto.randomUUID(), file, studentId }));
      setQueue(was => ({ ...was, jobs: [...was.jobs, ...jobs] }));
    },
  };
}
