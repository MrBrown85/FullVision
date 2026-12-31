// Where one student stands in each competency: the level now, how it has moved, and what it rests on. Every level is
// layer/grades'. Observations are counted only: no words of one leave here.
import type { Evidence } from '../layer/grades/evidence.ts';
import type { GradedClass } from '../layer/grades/graded-class.ts';
import { hasPoints } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { startAndNow } from '../layer/grades/over-time.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { classWord, levelText, methodText, NONE, pointsText, stepText } from '../layer/grades/words.ts';
import { formatShortDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, FolderId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

/** A level as the class shows it. */
export interface CompetencyLevel {
  /** To place it on a scale and put it in order, never to show. 0 for none. */
  readonly value: number;
  /** The level it rounds to, 0 to 4. */
  readonly level: number;
  /** "2.8", "2.8 · 70%" or "70%"; "—" for none. */
  readonly text: string;
  /** "Proficient". '' in a Letter class, and for none. */
  readonly word: string;
}

interface LatestScore {
  /** "3−" or "8/10". */
  readonly score: string;
  /** '' when the work is gone. */
  readonly title: string;
  /** "Oct 1", '' when undated. */
  readonly day: string;
}

export interface CompetencyStanding {
  readonly id: CompetencyId;
  readonly name: string;
  /** Where there is little room. */
  readonly shortName: string;
  /** What it asks for, in its own words. '' when that only repeats the name. */
  readonly wording: string;
  /** Whether it has any wording. One with none can't be scored, so there is nothing to open. */
  readonly hasWording: boolean;
  readonly now: CompetencyLevel;
  /** The first four weeks' average, and the last four's. Null with fewer than two scores two weeks apart. */
  readonly moved: { readonly from: CompetencyLevel; readonly to: CompetencyLevel } | null;
  readonly scores: number;
  readonly observations: number;
  readonly latest: LatestScore | null;
  /** The teacher set the level by hand. */
  readonly isOverridden: boolean;
}

interface FolderStanding {
  readonly name: string;
  readonly now: CompetencyLevel;
  /** "Each competency counts on its own.", or '' where the folder counts as one. */
  readonly note: string;
  readonly competencies: readonly CompetencyId[];
}

export interface CompetencyStandings {
  /** "Average of all scores": how the class works a level out. */
  readonly method: string;
  /** In the learning map's order. */
  readonly competencies: readonly CompetencyStanding[];
  /** Only folders with something in them. */
  readonly folders: readonly FolderStanding[];
  /** The competencies in no folder. */
  readonly loose: readonly CompetencyId[];
}

export const levelIn = (of: GradedClass, value: number): CompetencyLevel => ({
  value,
  level: value > 0 ? levelRead(value) : 0,
  text: levelText(of, value),
  word: classWord(of, value),
});

/** A level as the class shows it. */
export function levelOf(classId: ClassId, value: number): CompetencyLevel {
  const grades = classGrades(classId);
  return grades ? levelIn(grades.of, value) : { value: 0, level: 0, text: NONE, word: '' };
}

/** How a folder counts. '' when it is one grade. */
export const folderNote = ({ foldersAsOne }: GradedClass, isOne: boolean): string =>
  foldersAsOne && isOne ? '' : 'Each competency counts on its own.';

const DAY = 86_400_000;

/** Where a run of scores began, and where it is now. One with no day has no place in time. */
export function movedIn(
  of: GradedClass,
  scores: readonly { readonly day: string; readonly value: number }[],
): CompetencyStanding['moved'] {
  const dated = scores.filter(({ day }) => day).map(({ day, value }) => ({ day: Date.parse(day) / DAY, value }));
  const run = startAndNow(dated);
  return run && { from: levelIn(of, run.start), to: levelIn(of, run.now) };
}

/** One score as teachers write it: 3+, or 8/10. */
function scoreOf(grades: Grades, student: StudentId, { piece, value }: Evidence): string {
  const marked = grades.mark(student, piece);
  if (!hasPoints(piece) || piece.scoring === 'complete' || marked.score === null) return stepText(value);
  return `${pointsText(marked.score)}/${pointsText(outOfFor(piece, marked))}`;
}

const competenciesOf = (classId: ClassId) => layer().things.list(classId, 'competency');

function standingOf(
  classId: ClassId,
  grades: Grades,
  student: StudentId,
  competency: ReturnType<typeof competenciesOf>[number],
): CompetencyStanding {
  const { id, name } = competency;
  const scores = grades.evidence(student, id);
  const last = scores.at(-1);
  const heading = headingOf(competency);
  const notes = layer().observations.list(classId);
  return {
    id,
    name: heading,
    shortName: shortHeadingOf(competency),
    wording: name === heading ? '' : name,
    hasWording: true,
    now: levelIn(grades.of, grades.competency(student, id)),
    moved: movedIn(
      grades.of,
      scores.map(({ piece, value }) => ({ day: piece.date, value })),
    ),
    scores: scores.length,
    observations: notes.filter(note => note.student === student && note.competency === id).length,
    latest: last
      ? {
          score: scoreOf(grades, student, last),
          title: layer().work.read(classId, last.piece.id)?.title ?? '',
          day: formatShortDate(last.piece.date),
        }
      : null,
    isOverridden: grades.setByHand(student, id) !== null,
  };
}

export const readCompetencyStandings = kept((classId: ClassId, studentId: StudentId): CompetencyStandings => {
  const grades = classGrades(classId);
  if (!grades) return { method: '', competencies: [], folders: [], loose: [] };
  const all = competenciesOf(classId);
  const named = layer().things.list(classId, 'folder');
  const idsIn = (isIn: (folder: FolderId | null) => boolean): readonly CompetencyId[] =>
    all.filter(({ folder }) => isIn(folder)).map(({ id }) => id);
  const folders = named.map(({ id, name, isOne }) => ({
    name,
    now: levelIn(grades.of, grades.folder(studentId, id)),
    note: folderNote(grades.of, isOne),
    competencies: idsIn(folder => folder === id),
  }));
  return {
    method: methodText(grades.of),
    competencies: all.map(each => standingOf(classId, grades, studentId, each)),
    folders: folders.filter(({ competencies }) => competencies.length),
    loose: idsIn(folder => !named.some(({ id }) => id === folder)),
  };
});
