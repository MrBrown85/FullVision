// A class made for these tests, and what its files' names say.
import type { FileMatch, Receiver, WorkIn } from '../../../data-api/addWork.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { ReadFile } from '../model/pile.ts';
import type { PageStudent } from '../model/where.ts';

export const CLASS = toClassId('class');
export const LAB = toAssessmentId('lab');
export const PLACES = [{ classId: CLASS, assessmentId: LAB }];
export const [maple, ash, river] = [toStudentId('maple'), toStudentId('ash'), toStudentId('river')];

export const receiver = (studentId: Receiver['studentId'], name: string, more: Partial<Receiver> = {}): Receiver => ({
  studentId,
  name,
  shortName: name.split(' ')[0] ?? name,
  work: null,
  ...more,
});
export const EVERYONE = [receiver(river, 'River Brook'), receiver(ash, 'Ash Stone'), receiver(maple, 'Maple Stone')];

export const match = (more: Partial<FileMatch> = {}): FileMatch => ({
  kind: 'none',
  studentIds: [],
  word: '',
  doubt: null,
  count: more.studentIds?.length ?? 0,
  ...more,
});
export const certain = (studentId: Receiver['studentId']) => match({ kind: 'one', studentIds: [studentId] });

export const file = (id: string, more: Partial<ReadFile> = {}): ReadFile => ({
  id,
  name: `${id}.jpg`,
  pages: 1,
  refusal: '',
  ...more,
});

export const work = (more: Partial<WorkIn> = {}): WorkIn => ({
  isOnPaper: false,
  photos: 2,
  ownPhotos: 2,
  links: 0,
  day: 'Oct 30',
  seen: 'first',
  ...more,
});

export const STUDENTS: readonly PageStudent[] = EVERYONE.map(each => ({
  ...each,
  classId: CLASS,
  assessmentId: LAB,
  className: '',
}));
export const IDS = STUDENTS.map(({ studentId }) => studentId);
