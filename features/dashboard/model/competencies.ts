// The Competencies tile: what the class's work has covered, and where each student stands.
import { kept } from '../../../data-api/changes.ts';
import type { AtLevel, CoreCovered, CoveredFolder, CoveredRow, CoveredSpan } from '../../../data-api/covered.ts';
import { readAtLevel, readCoreCovered, readCovered, readTermNow } from '../../../data-api/covered.ts';
import { readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import { shortNameOf } from './students.ts';

/** One student on one competency. */
export interface Tick {
  readonly studentId: StudentId;
  /** 0 with no mark. */
  readonly level: number;
  /** "Cy Eng, Extending". */
  readonly words: string;
}

export interface CurricularRow {
  readonly id: CompetencyId;
  readonly name: string;
  readonly count: number;
  /** The strongest first, no mark last. */
  readonly ticks: readonly Tick[];
}

interface CurricularFolder {
  /** '' where only one set has rows. */
  readonly name: string;
  readonly rows: readonly CurricularRow[];
}

interface CoreRow {
  readonly name: string;
  readonly count: number;
  /** Of its bar, in percent. */
  readonly fill: number;
}

interface NotCovered {
  /** "3 Not Assessed This Term". */
  readonly words: string;
  readonly names: readonly string[];
}

export interface CompetenciesTile {
  readonly page: 'curricular' | 'core';
  readonly span: CoveredSpan;
  /** The term's name, for the switch. '' when there is none now, and the year is counted. */
  readonly term: string;
  readonly folders: readonly CurricularFolder[];
  /** In place of the rows, when there are none. */
  readonly noCurricular: string;
  /** Those with nothing, whose names open a new assessment. */
  readonly notAssessed: NotCovered;
  readonly notAssessedIds: readonly CompetencyId[];
  readonly core: readonly CoreRow[];
  readonly noCore: string;
  readonly notTagged: NotCovered;
}

/** By last name within a level. */
export function ticksOf(students: readonly Pick<Student, 'id' | 'name'>[], { bands }: CoveredRow): readonly Tick[] {
  const at = new Map(bands.flatMap(({ level, name, students: ids }) => ids.map(id => [id, { level, name }] as const)));
  return students
    .map(({ id, name }) => {
      const { level, name: word } = at.get(id) ?? { level: 0, name: LABELS.noMark };
      return { studentId: id, level, words: `${name}, ${word}` };
    })
    .sort((a, b) => b.level - a.level);
}

/** Only what has work, and a folder's name only when more than one set does. */
function foldersOf(folders: readonly CoveredFolder[], students: readonly Student[]): readonly CurricularFolder[] {
  const some = folders
    .map(({ name, rows }) => ({ name, rows: rows.filter(({ count }) => count) }))
    .filter(({ rows }) => rows.length);
  return some.map(({ name, rows }) => ({
    name: some.length > 1 ? name || LABELS.otherCompetencies : '',
    rows: rows.map(row => ({ id: row.id, name: row.name, count: row.count, ticks: ticksOf(students, row) })),
  }));
}

/** The most tagged first. Those that tie stay in BC's order. */
function coreRows(core: readonly CoreCovered[]): readonly CoreRow[] {
  const most = Math.max(...core.map(({ count }) => count));
  return core
    .filter(({ count }) => count)
    .sort((a, b) => b.count - a.count)
    .map(({ name, count }) => ({ name, count, fill: Math.max(4, (count / most) * 100) }));
}

const DOOR = { readTermNow, readCovered, readCoreCovered, readStudents, readClassChoice };

/** The span a class is on: what was last picked, or the term. The year when there is no term now. */
const spanOf = (classId: ClassId, door: typeof DOOR): CoveredSpan =>
  door.readTermNow(classId) && door.readClassChoice('comp-span', classId) !== 'year' ? 'term' : 'year';

export function competenciesTile(classId: ClassId, door = DOOR): CompetenciesTile {
  const span = spanOf(classId, door);
  const when = span === 'term' ? 'This Term' : 'This Year';
  const covered = door.readCovered(classId, span);
  const core = door.readCoreCovered(classId, span);
  const without = covered.flatMap(({ rows }) => rows).filter(({ count }) => !count);
  const untagged = core.filter(({ count }) => !count).map(({ name }) => name);
  const folders = foldersOf(covered, door.readStudents(classId, 'lastName'));
  const nothing = without.length ? `Nothing assessed ${when.toLowerCase()} yet.` : LABELS.noCompetencies;
  return {
    page: door.readClassChoice('comp-page', classId) === 'core' ? 'core' : 'curricular',
    span,
    term: door.readTermNow(classId)?.name ?? '',
    folders,
    noCurricular: folders.length ? '' : nothing,
    notAssessed: { words: `${without.length} Not Assessed ${when}`, names: without.map(({ name }) => name) },
    notAssessedIds: without.map(({ id }) => id),
    core: coreRows(core),
    noCore: untagged.length === core.length ? `Nothing is tagged ${when.toLowerCase()} yet.` : '',
    notTagged: { words: `${untagged.length} Not Tagged ${when}`, names: untagged },
  };
}

/** Whether anything dated this term, or this year with no term, carries a competency. Until it does the tile is narrow. */
export const isSpanCovered = (classId: ClassId): boolean => {
  const span = readTermNow(classId) ? 'term' : 'year';
  const rows = readCovered(classId, span).flatMap(folder => folder.rows);
  return [...rows, ...readCoreCovered(classId, span)].some(({ count }) => count > 0);
};

export const readCompetenciesTile = kept((classId: ClassId): CompetenciesTile => competenciesTile(classId));

/** What they have, as the class shows grades. */
interface ListedStudent {
  readonly id: StudentId;
  readonly name: string;
  readonly text: string;
}

export interface LevelList {
  /** "Inquiry · Proficient · 5" */
  readonly title: string;
  readonly nextStep: string;
  readonly students: readonly ListedStudent[];
}

/** What a tick opens. Null when no one is at that level any more. */
export const readLevelList = kept((classId: ClassId, competencyId: CompetencyId, level: string): LevelList | null => {
  const at: AtLevel | null = readAtLevel(classId, competencyId, level, spanOf(classId, DOOR));
  if (!at) return null;
  const names = new Map(readStudents(classId, 'lastName').map(student => [student.id, shortNameOf(student)]));
  return {
    title: [at.competency, at.level, at.students.length].join(' · '),
    nextStep: at.nextStep,
    students: at.students.map(({ id, text }) => ({ id, name: names.get(id) ?? '', text })),
  };
});
