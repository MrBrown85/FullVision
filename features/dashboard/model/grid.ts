// The Dashboard's students as a table: a row for each, a column for each folder and competency, and the class under them.
import { readNoticed } from '../../../data-api/cardFigures.ts';
import { kept } from '../../../data-api/changes.ts';
import { readColumnLevels, readColumnsOf, readColumnSpreads, readLevelNames } from '../../../data-api/classColumns.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readClassGrade } from '../../../data-api/glance.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readGrade } from '../../../data-api/grades.ts';
import { LABELS } from './labels.ts';
import type { Sort } from './order.ts';
import { headingOf } from './order.ts';
import { LONG_AGO, shapeOf, shortNameOf, studentsShown } from './students.ts';

/** How many of the class are at one level, and how tall that makes its bar, in percent of the tallest. */
interface LevelBarShown {
  readonly level: number;
  readonly count: number;
  readonly height: number;
}

export interface GridHeading {
  /** What a press sorts by. */
  readonly id: string;
  readonly name: string;
  readonly tip: string;
  readonly sorted: 'ascending' | 'descending' | 'none';
  /** None in a Letter class, and over Student, Overall and Last Observed. */
  readonly bars: readonly LevelBarShown[];
  readonly spokenBars: string;
}

export interface GridCell {
  /** '—' for none. */
  readonly text: string;
  readonly level: number;
  readonly shape: string;
  readonly tip: string;
}

export interface GridRow {
  readonly id: StudentId;
  readonly name: string;
  readonly flagged: boolean;
  /** Overall, then each column. */
  readonly cells: readonly GridCell[];
  readonly observed: string;
  readonly isLongAgo: boolean;
}

interface ShapeKey {
  readonly shape: string;
  readonly name: string;
}

export interface StudentsGrid {
  readonly headings: readonly GridHeading[];
  readonly rows: readonly GridRow[];
  /** The class's average under Overall and each column. */
  readonly averages: readonly string[];
  readonly key: readonly ShapeKey[];
}

function observedWords(days: number | null): string {
  if (days === null) return 'None Yet';
  if (days < 2) return days ? 'Yesterday' : 'Today';
  return `${days} days ago`;
}

function headingsOf(classId: ClassId, sort: Sort): readonly GridHeading[] {
  const now = headingOf(sort);
  const plain = (id: string, name: string, tip = ''): GridHeading => ({
    id,
    name,
    tip,
    sorted: now?.heading !== id ? 'none' : now.isUp ? 'ascending' : 'descending',
    bars: [],
    spokenBars: '',
  });
  const spreads = readLevelNames(classId).length ? readColumnSpreads(classId) : [];
  const columns = readColumnsOf(classId).map(({ key, name, title, note }, i) => {
    const heading = plain(`col:${key}`, name, [title, note].filter(Boolean).join('\n'));
    const bands = spreads[i]?.bands ?? [];
    const most = Math.max(1, ...bands.map(({ students }) => students.length));
    return {
      ...heading,
      bars: bands.map(({ level, students }) => ({
        level,
        count: students.length,
        height: Math.round((students.length / most) * 100),
      })),
      spokenBars: bands.length
        ? `${title}: ${bands.map(band => `${band.students.length} ${band.name}`).join(', ')}`
        : '',
    };
  });
  return [
    plain('name', LABELS.student),
    plain('overall', LABELS.overall),
    ...columns,
    plain('obs', LABELS.lastObserved),
  ];
}

/** `show`: 'all' or 'flagged'. The headings and the averages are always the whole class's. */
export const readStudentsGrid = kept((classId: ClassId, search: string, show: string, sort: Sort): StudentsGrid => {
  const columns = readColumnsOf(classId);
  const today = readToday(classId);
  const cell = (text: string, level: number, tip: string): GridCell =>
    text ? { text, level, shape: shapeOf(classId, level), tip } : { text: '—', level: 0, shape: '', tip };
  const rows = studentsShown(classId, search, show === 'flagged', sort).map((student): GridRow => {
    const grade = readGrade(classId, student.id);
    const { days } = readNoticed(classId, student.id, today);
    const cells = readColumnLevels(classId, student.id).map(({ text, level, word }, i) => {
      const title = columns[i]?.title ?? '';
      return cell(text, level, text ? [`${title}: ${text}`, word].filter(Boolean).join(' ') : title);
    });
    return {
      id: student.id,
      name: shortNameOf(student),
      flagged: student.flagged,
      cells: [cell(grade.text, grade.level, ''), ...cells],
      observed: observedWords(days),
      isLongAgo: days === null || days >= LONG_AGO,
    };
  });
  return {
    headings: headingsOf(classId, sort),
    rows,
    averages: [readClassGrade(classId).text || '—', ...readColumnSpreads(classId).map(({ average }) => average)],
    key: readLevelNames(classId).map(({ level, name }) => ({ shape: shapeOf(classId, level), name })),
  };
});
