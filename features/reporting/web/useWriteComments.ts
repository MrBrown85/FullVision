import { kept } from '../../../data-api/changes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readWriteComments } from '../model/page.ts';

// By day too: a deadline passes at midnight, with nothing saved.
const readPage = kept((classId: ClassId, asked: string, _today: string) => readWriteComments(classId, asked));

/** `asked`: the student the address names, '' for none. */
export const useWriteComments = (classId: ClassId, asked: string) =>
  useDoor(() => readPage(classId, asked, readToday(classId)));
