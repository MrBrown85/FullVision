// The Gradebook's Export: the whole class as a CSV, whatever the page is filtered or searched to.
import { readAssessments } from '../../../data-api/assessments.ts';
import { readFigures } from '../../../data-api/figures.ts';
import type { ClassId } from '../../../data-api/ids.ts';

const DOOR = { readAssessments, readFigures };

interface ExportFile {
  readonly name: string;
  readonly text: string;
}

const lineOf = (cells: readonly string[]): string => cells.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',');

/** A row for each student by last name, then Class Average under the work, which is newest first. */
export function exportFile(classId: ClassId, door: typeof DOOR = DOOR): ExportFile {
  const { className, showsLetter, folders, competencies, students, averages } = door.readFigures(classId);
  // Not the page's order: work from one day stays in the class's own order here.
  const work = [...door.readAssessments(classId)].sort((a, b) => b.assigned.localeCompare(a.assigned));
  const grades = [
    'Student',
    ...folders.map(name => `${name} (Group Avg)`),
    ...competencies,
    'Overall',
    'Final %',
    ...(showsLetter ? ['Grade'] : []),
  ];
  const rows = students.map(student => [
    student.name,
    ...student.folders,
    ...student.competencies,
    student.overall,
    student.finalPercent,
    ...(showsLetter ? [student.letter] : []),
    ...work.map(({ id }) => student.scores[id] ?? ''),
  ]);
  const head = [...grades, ...work.map(({ title, assigned }) => `${title} (${assigned})`)];
  const foot = ['Class Average', ...grades.slice(1).map(() => ''), ...work.map(({ id }) => averages[id] ?? '')];
  return { name: `${className}_scores.csv`, text: [head, ...rows, foot].map(lineOf).join('\n') };
}
