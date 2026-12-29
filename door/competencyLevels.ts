// Where one student stands in each competency: the level now, how it has moved, and what it rests on. Every level is
// layer/grades'. Observations are counted only: no words of one leave here.
import type { CompetencyLevel, CompetencyStanding, CompetencyStandings } from '../data-api/competencyLevels.ts';
import type { Evidence } from '../layer/grades/evidence.ts';
import { hasPoints } from '../layer/grades/graded-class.ts';
import type { GradedClass } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { startAndNow } from '../layer/grades/over-time.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { classWord, levelText, methodText, NONE, pointsText, stepText } from '../layer/grades/words.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, FolderId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export type * from '../data-api/competencyLevels.ts';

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
