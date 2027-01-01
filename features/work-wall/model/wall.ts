// The Work Wall's cards: which students show, in what order, and under what headings. The rules are today's.
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { HandedInWork } from '../../../data-api/studentHandIns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { holdsGrades } from '../../../data-api/waiting.ts';
import type { WallRow } from '../../../data-api/workWall.ts';
import { readWallRows, readWallViews, readWholeWallRows, WALL_LEVELS } from '../../../data-api/workWall.ts';
import { LABELS } from './labels.ts';

export type WallSort = 'name' | 'toGrade' | 'level';
export const WALL_SORTS: readonly { readonly id: WallSort; readonly name: string }[] = [
  { id: 'name', name: 'Name' },
  { id: 'toGrade', name: 'To Grade First' },
  { id: 'level', name: 'Level' },
];

/** One level, or how the work stands. */
export type WallShow = 'all' | 'toGrade' | 'toReturn' | 'notIn' | 'level1' | 'level2' | 'level3' | 'level4';
const LEVEL_SHOWS: Readonly<Partial<Record<WallShow, number>>> = { level4: 4, level3: 3, level2: 2, level1: 1 };
const SHOW_OF: Readonly<Record<number, WallShow>> = { 4: 'level4', 3: 'level3', 2: 'level2', 1: 'level1' };

export interface WallChip {
  readonly id: WallShow;
  readonly name: string;
  readonly count: number;
  /** 0 for one that isn't a level's. */
  readonly level: number;
}

export interface WallCard {
  readonly studentId: StudentId;
  readonly name: string;
  readonly handedIn: HandedInWork | null;
  /** In place of a first page. '' when there is one, or some writing. */
  readonly noPage: string;
  /** "3 pages". '' for one or none. */
  readonly pages: string;
  /** "To Grade", "3+". '' for none. */
  readonly mark: string;
  readonly level: number;
  readonly isToGrade: boolean;
  readonly isDraft: boolean;
}

interface WallGroup {
  readonly key: string;
  /** '' while they are in one list. */
  readonly name: string;
  readonly level: number;
  /** "4 students". */
  readonly count: string;
  readonly cards: readonly WallCard[];
}

interface WallChoice {
  readonly id: string;
  readonly name: string;
}

interface WallBy {
  readonly label: string;
  readonly choices: readonly WallChoice[];
}

export interface Wall {
  readonly chips: readonly WallChip[];
  /** What the work can be looked at by, the whole of it first. Null when there is only that. */
  readonly by: WallBy | null;
  readonly groups: readonly WallGroup[];
  /** Those shown, in the order shown: the Grader steps through them so. */
  readonly order: readonly StudentId[];
}

const firstOf = (rows: readonly WallRow[]): WallSort =>
  rows.some(({ state }) => state === 'toGrade') ? 'toGrade' : 'level';

/** To Grade First while work waits, and Level once it is all graded. */
export const firstSort = (classId: ClassId, id: AssessmentId): WallSort => firstOf(readWallRows(classId, id, ''));
export const firstWholeSort = (classId: ClassId, id: AssessmentId): WallSort =>
  firstOf(readWholeWallRows(classId, id, ''));

/** A pair or group graded together is one piece of work: the member whose pages are in stands for it, or the first. */
function onePerGroup(rows: readonly WallRow[]): readonly WallRow[] {
  const standsFor = ({ together }: WallRow) => {
    const all = rows.filter(row => row.together === together);
    return all.find(({ handedIn }) => handedIn?.pages.length) ?? all[0];
  };
  return rows.filter(row => !row.together || standsFor(row) === row);
}

function shownOf(rows: readonly WallRow[], show: WallShow): readonly WallRow[] {
  if (show === 'all') return rows;
  if (show === 'toGrade') return onePerGroup(rows.filter(({ state }) => state === 'toGrade'));
  if (show === 'toReturn') return rows.filter(({ isToReturn }) => isToReturn);
  if (show === 'notIn') return rows.filter(({ state }) => state === 'notIn');
  return rows.filter(({ level }) => level === LEVEL_SHOWS[show]);
}

/** Where a row goes: a lower one is first, and those alike by the level they have, then by name. */
const RANKS: Readonly<Record<WallSort, (row: WallRow) => number>> = {
  name: () => 0,
  toGrade: ({ state }) => (state === 'toGrade' ? 0 : state === 'notIn' ? 2 : 1),
  level: ({ state, level }) => (state === 'notIn' ? 2 : level ? 0 : 1),
};

const sorted = (rows: readonly WallRow[], sort: WallSort): readonly WallRow[] =>
  [...rows].sort((a, b) => RANKS[sort](a) - RANKS[sort](b) || (sort === 'level' ? b.worth - a.worth : 0));

function noPageOf({ handedIn, state }: WallRow): string {
  if (handedIn?.pages.length || handedIn?.writing.length) return '';
  if (handedIn?.isOnPaper) return LABELS.onPaper;
  if (handedIn?.links.length) return LABELS.aLink;
  return state === 'notIn' ? LABELS.notIn : LABELS.noWork;
}

const studentsIn = (count: number): string => `${count} ${count === 1 ? 'student' : 'students'}`;

/** Under a heading for each level when they are in order of level, or one level shows. */
function groupsOf(rows: readonly WallRow[], isByLevel: boolean, cardOf: (row: WallRow) => WallCard) {
  const groupOf = (key: string, name: string, level: number, inside: readonly WallRow[]): WallGroup => ({
    key,
    name,
    level,
    count: studentsIn(inside.length),
    cards: inside.map(cardOf),
  });
  const groups = isByLevel
    ? [
        ...WALL_LEVELS.map(({ level, name }) =>
          groupOf(
            String(level),
            name,
            level,
            rows.filter(row => row.level === level),
          ),
        ),
        groupOf(
          'none',
          LABELS.noLevelYet,
          0,
          rows.filter(({ level, state }) => !level && state !== 'notIn'),
        ),
        groupOf(
          'notIn',
          LABELS.notIn,
          0,
          rows.filter(({ level, state }) => !level && state === 'notIn'),
        ),
      ]
    : [groupOf('all', '', 0, rows)];
  return groups.filter(({ cards }) => cards.length > 0);
}

type Asked = readonly [classId: ClassId, id: AssessmentId, sort: WallSort, show: WallShow, by: string];

function wallOf(rowsOf: typeof readWallRows, ...[classId, id, sort, show, by]: Asked): Wall {
  const { kind, views } = readWallViews(classId, id);
  const rows = rowsOf(classId, id, views.some(view => view.id === by) ? by : '');
  const names = new Map(readStudents(classId, 'lastName').map(student => [student.id, student.name]));
  const cardOf = (row: WallRow): WallCard => {
    const pages = row.handedIn?.pages.length ?? 0;
    const isToGrade = row.state === 'toGrade';
    return {
      studentId: row.studentId,
      name: names.get(row.studentId) ?? '',
      handedIn: row.handedIn,
      noPage: noPageOf(row),
      pages: pages > 1 ? `${pages} pages` : '',
      mark: isToGrade ? LABELS.toGrade : row.mark,
      level: row.level,
      isToGrade,
      isDraft: row.isDraft && row.mark !== '',
    };
  };
  const chip = (chipId: WallShow, name: string, level = 0): WallChip => ({
    id: chipId,
    name,
    level,
    count: shownOf(rows, chipId).length,
  });
  const shown = sorted(shownOf(rows, show), sort);
  const groups = groupsOf(shown, sort === 'level' || show in LEVEL_SHOWS, cardOf);
  return {
    chips: [
      chip('all', LABELS.all),
      ...WALL_LEVELS.map(({ level, name }) => chip(SHOW_OF[level] ?? 'all', name, level)),
      chip('toGrade', LABELS.toGrade),
      ...(holdsGrades(classId) ? [chip('toReturn', LABELS.toReturn)] : []),
      chip('notIn', LABELS.notIn),
    ],
    by: views.length
      ? {
          label: kind === 'criterion' ? LABELS.criterion : LABELS.competency,
          choices: [{ id: '', name: LABELS.wholePiece }, ...views],
        }
      : null,
    groups,
    order: groups.flatMap(({ cards }) => cards.map(({ studentId }) => studentId)),
  };
}

/** `by`: a criterion or competency to look at the work by, '' for the whole of it. */
export const readWall = kept((...asked: Asked): Wall => wallOf(readWallRows, ...asked));
/** The same for the whole class, whoever the work was given to: the phone app's lists hide nobody. */
export const readWholeWall = kept((...asked: Asked): Wall => wallOf(readWholeWallRows, ...asked));
