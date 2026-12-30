// What Add Work sends: one student at a time in the list's order, then On Paper for everyone set to it.
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { HowAdded, WhyNotAdded } from '../../../data-api/sendWork.ts';
import { isFull, mayTryAgain } from './notAdded.ts';
import type { ReplaceQuestion } from './replaceQuestion.ts';
import { replaceQuestion } from './replaceQuestion.ts';
import type { Adding } from './run.ts';
import type { Spot } from './spots.ts';
import { spotsOf } from './spots.ts';
import type { PageStudent } from './where.ts';
import { studentsOn } from './where.ts';

/** One student's files for one assessment. */
export interface Write {
  readonly cell: Cell;
  readonly forId: AssessmentId | null;
  readonly shortName: string;
  readonly how: HowAdded;
  /** The work the teacher chose to replace. */
  readonly seen: string;
  readonly fileIds: readonly string[];
  /** The refused uploads this device has these files under, that no other student's have a part of. */
  readonly kept: readonly string[];
  /** The first place in the scan of what came off one, 0 for none. */
  readonly scanPlace: number;
}

/** all: everything ready. again: only those refused whose reason may have passed. Or one student's for one assessment. */
export type Which = 'all' | 'again' | { readonly studentId: StudentId; readonly forId: AssessmentId | null };

const isAsked = (which: Which, { cell, forId, refused }: Spot): boolean => {
  if (which === 'all') return true;
  if (which === 'again') return refused !== null && (mayTryAgain(refused) || isFull(refused));
  return cell.studentId === which.studentId && forId === which.forId;
};

export interface Writes {
  readonly students: readonly Write[];
  readonly onPaper: readonly (WorkPlace & { readonly studentIds: readonly StudentId[] })[];
  /** Asked before anything is sent. */
  readonly question: ReplaceQuestion | null;
}

const howOf = ({ work, chosen }: Spot): HowAdded => (!work ? 'new' : chosen === 'replace' ? 'replace' : 'add');

const keptWith = ({ pile }: Adding, { files }: Spot): readonly string[] => {
  const others = new Set(pile.files.filter(file => !files.includes(file)).map(({ kept }) => kept));
  return [...new Set(files.flatMap(({ kept }) => (kept && !others.has(kept) ? kept : [])))];
};

const writeOf = (adding: Adding, { shortName }: PageStudent, spot: Spot): Write => ({
  cell: spot.cell,
  forId: spot.forId,
  shortName,
  how: howOf(spot),
  seen: spot.work?.seen ?? '',
  fileIds: spot.files.map(({ id }) => id),
  kept: keptWith(adding, spot),
  scanPlace: spot.files.find(file => file.scanPlace)?.scanPlace ?? 0,
});

export function writesOf(places: readonly WorkPlace[], adding: Adding, which: Which): Writes {
  const students = studentsOn(places);
  const ready = students
    .flatMap(student => spotsOf(adding, student).map(spot => ({ student, spot })))
    .filter(({ spot }) => spot.isReady && isAsked(which, spot));
  const replaced = ready
    .filter(({ spot }) => spot.chosen === 'replace')
    .map(({ student, spot: { work, pages } }) => {
      const ownPhotos = work?.ownPhotos ?? 0;
      return {
        shortName: student.shortName,
        ownPhotos,
        addedBefore: (work?.photos ?? 0) - ownPhotos,
        newPages: pages,
      };
    });
  const isSet = new Set(which === 'all' ? adding.pile.onPaper : []);
  return {
    students: ready.map(({ student, spot }) => writeOf(adding, student, spot)),
    onPaper: places
      .map(place => ({
        ...place,
        studentIds: students
          .filter(({ classId, studentId, work }) => classId === place.classId && !work && isSet.has(studentId))
          .map(({ studentId }) => studentId),
      }))
      .filter(({ studentIds }) => studentIds.length),
    question: replaceQuestion(replaced),
  };
}

/** Whether a refusal stops this write too: a full class stops that class, a full computer everything. */
export const isStopped = (why: WhyNotAdded, at: Write, next: Write): boolean =>
  isFull({ why, room: 0 }) && (why === 'storage_full' || next.cell.classId === at.cell.classId);
