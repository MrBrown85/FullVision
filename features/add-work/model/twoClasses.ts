// One pile with two classes' papers in it. Turning the second class on or off matches the files again: one no longer
// certain goes back to waiting, and none ever goes to another student by itself.
import type { FileMatch } from '../../../data-api/addWork.ts';
import { compareFileNames } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace, SameWork } from '../../../data-api/sameAssessment.ts';
import { matchIn } from './match.ts';
import type { Pile, PileFile } from './pile.ts';
import { fileBack, fileRead, noted } from './pile.ts';
import { isTakenBy, studentsOn } from './where.ts';

interface Again {
  readonly pile: Pile;
  /** What moved. */
  readonly said: string;
}

const filesWords = (count: number): string => (count === 1 ? '1 file' : `${count} files`);

/** Matched by its name alone: not one the teacher placed, nor a piece of a scan. */
const isOnlyNamed = (file: PileFile): boolean => file.match !== null && !file.refusal && !file.scanPlace;

/** Every file the page matched by its name, matched again now that both classes are listed. A file the teacher placed stays
 * where it is. */
export function secondClassOn(places: readonly WorkPlace[], pile: Pile): Again {
  let now = pile;
  // Those waiting first, so a file sent back below isn't placed again.
  for (const file of pile.files.filter(each => !each.studentId && isOnlyNamed(each))) {
    now = fileRead({ ...now, files: now.files.filter(each => each !== file) }, file, matchIn(places, file.name));
    now = { ...now, files: now.files.map(each => (each.id === file.id ? { ...each, forPlace: file.forPlace } : each)) };
  }
  const placed = now.files.filter(
    ({ id, studentId }) => studentId && !pile.files.find(was => was.id === id)?.studentId,
  );
  const back = pile.files
    .filter(({ studentId, isByName }) => studentId && isByName)
    .map(file => ({ file, match: matchIn(places, file.name) }))
    .filter(({ file, match }) => match.kind !== 'one' || match.studentIds[0] !== file.studentId)
    .sort((a, b) => compareFileNames(a.file.name, b.file.name));
  for (const { file, match } of back) now = fileBack(now, file.id, match);
  const moved = [
    back.length && `${filesWords(back.length)} went back to Waiting for a Student`,
    placed.length && `${placed.length} waiting ${placed.length === 1 ? 'file was' : 'files were'} placed`,
  ].filter(Boolean);
  return { pile: now, said: moved.length ? `Both classes are listed. ${moved.join(', and ')}.` : '' };
}

/** The second class's files wait again, never on a student of the first. */
export function secondClassOff(places: readonly WorkPlace[], pile: Pile): Again {
  const [first, second] = places;
  if (!first || !second) return { pile, said: '' };
  const theirs = new Set(studentsOn(places).flatMap(each => (each.classId === second.classId ? each.studentId : [])));
  const matchOf = (file: PileFile): FileMatch => matchIn([first], file.name);
  const back = pile.files.filter(({ studentId }) => studentId && theirs.has(studentId));
  let now: Pile = {
    ...pile,
    files: pile.files.map(file => (!file.studentId && isOnlyNamed(file) ? { ...file, match: matchOf(file) } : file)),
    onPaper: pile.onPaper.filter(id => !theirs.has(id)),
  };
  for (const file of back) now = fileBack(now, file.id, matchOf(file));
  const name = readClass(second.classId)?.name ?? '';
  const said = back.length ? `${filesWords(back.length)} from ${name} went back to Waiting for a Student.` : '';
  return { pile: now, said };
}

/** What the switch says. */
export function switchWords(isOn: boolean, others: readonly SameWork[], title: string): string {
  if (isOn) return 'Both classes are listed. Each student’s pages go to their own class.';
  const [only] = others;
  const who = only && others.length === 1 ? only.className : 'Another class';
  return `${who} has ${title || 'this assessment'} too. Turn this on when the pile has papers from both.`;
}

const titleOf = ({ classId, assessmentId }: WorkPlace): string =>
  readAssessment(classId, assessmentId)?.title || 'Untitled';

/** A file's For choice goes with it to waiting and back. On a student it can't hold for, it is for their class's own
 * assessment, and the row says so. */
export function forKept(places: readonly WorkPlace[], pile: Pile, fileId: string, studentId: StudentId): Pile {
  const file = pile.files.find(({ id }) => id === fileId);
  const student = studentsOn(places).find(each => each.studentId === studentId);
  if (!file?.forPlace || !student || isTakenBy(file.forPlace, studentId)) return pile;
  const { forPlace, name } = file;
  const isSameClass = forPlace.classId === student.classId;
  const was = `${name || 'This file'} was for ${titleOf(forPlace)}`;
  const own = `${titleOf(student)}.`;
  const words = isSameClass
    ? `${was}, which ${student.name} is not part of. It is for ${own}`
    : `${was} in ${readClass(forPlace.classId)?.name ?? ''}. Here it is for ${own}`;
  const now = { ...pile, files: pile.files.map(each => (each === file ? { ...file, forPlace: null } : each)) };
  return noted(now, studentId, words);
}
