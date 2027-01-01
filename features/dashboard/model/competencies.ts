// The Competencies tile: what the class's work has covered, and where each student stands.
import { kept } from '../../../data-api/changes.ts';
import type { AtLevel, CoreCovered, CoveredFolder, CoveredRow } from '../../../data-api/covered.ts';
import { readAtLevel, readCoreCovered, readCovered } from '../../../data-api/covered.ts';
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
  /** "3 Not Assessed This Year". */
  readonly words: string;
  readonly names: readonly string[];
}

export interface CompetenciesTile {
  readonly page: 'curricular' | 'core';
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

const DOOR = { readCovered, readCoreCovered, readStudents, readClassChoice };

export function competenciesTile(classId: ClassId, door = DOOR): CompetenciesTile {
  const covered = door.readCovered(classId);
  const core = door.readCoreCovered(classId);
  const without = covered.flatMap(({ rows }) => rows).filter(({ count }) => !count);
  const untagged = core.filter(({ count }) => !count).map(({ name }) => name);
  const folders = foldersOf(covered, door.readStudents(classId, 'lastName'));
  const nothing = without.length ? 'Nothing assessed this year yet.' : LABELS.noCompetencies;
  return {
    page: door.readClassChoice('comp-page', classId) === 'core' ? 'core' : 'curricular',
    folders,
    noCurricular: folders.length ? '' : nothing,
    notAssessed: { words: `${without.length} Not Assessed This Year`, names: without.map(({ name }) => name) },
    notAssessedIds: without.map(({ id }) => id),
    core: coreRows(core),
    noCore: untagged.length === core.length ? 'Nothing is tagged this year yet.' : '',
    notTagged: { words: `${untagged.length} Not Tagged This Year`, names: untagged },
  };
}

/** Whether anything carries a competency yet. Until it does the tile is narrow. */
export const isAnyCovered = (classId: ClassId): boolean => {
  const rows = readCovered(classId).flatMap(folder => folder.rows);
  return [...rows, ...readCoreCovered(classId)].some(({ count }) => count > 0);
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
  const at: AtLevel | null = readAtLevel(classId, competencyId, level);
  if (!at) return null;
  const names = new Map(readStudents(classId, 'lastName').map(student => [student.id, shortNameOf(student)]));
  return {
    title: [at.competency, at.level, at.students.length].join(' · '),
    nextStep: at.nextStep,
    students: at.students.map(({ id, text }) => ({ id, name: names.get(id) ?? '', text })),
  };
});
