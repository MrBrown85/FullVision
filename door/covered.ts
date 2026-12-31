// What a class's work has covered, over the term now or the year: how many assessments carry each competency and Core
// Competency, and where each student stands on it.
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { isInTerm } from '../layer/grades/over-time.ts';
import { levelText } from '../layer/grades/words.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { kept, noteChoice } from './changes.ts';
import type { Band } from './classColumns.ts';
import { spreadOn } from './classColumns.ts';
import { classGrades } from './classGrades.ts';
import type { Term } from './classes.ts';
import { readTerms } from './classes.ts';
import { shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';

/** What is counted: the assessments dated in the term now, or the year's. */
export type CoveredSpan = 'term' | 'year';

export interface CoveredRow {
  readonly id: CompetencyId;
  readonly name: string;
  /** Assessments that carry it, scored or not. */
  readonly count: number;
  /** Who is at each level, Emerging to Extending. Nobody when nothing carries it. */
  readonly bands: readonly Band[];
}

export interface CoveredFolder {
  /** '' for those in no folder. */
  readonly name: string;
  readonly rows: readonly CoveredRow[];
}

export interface CoreCovered {
  readonly name: string;
  readonly count: number;
}

/** The students at one level on a competency, the lowest first. */
export interface AtLevel {
  readonly competency: string;
  /** "Proficient". */
  readonly level: string;
  /** The curriculum bank's, for that level. '' when it has none. */
  readonly nextStep: string;
  readonly students: readonly { readonly id: StudentId; readonly text: string }[];
}

/** The term whose dates hold today. Null when none does. */
export const readTermNow = kept((classId: ClassId): Term | null => {
  const today = layer().today(classId);
  return readTerms(classId).find(({ starts, ends }) => starts && ends && starts <= today && today <= ends) ?? null;
});

const termIn = (classId: ClassId, span: CoveredSpan): Term | null => (span === 'term' ? readTermNow(classId) : null);

/** On the term, as its report will have it: work dated past its end moves no level. */
function gradesFor(classId: ClassId, span: CoveredSpan): Grades | null {
  const term = termIn(classId, span);
  return term ? classGrades(classId, term.ends) : classGrades(classId);
}

/** Drafts are left out, and work with no day is in no term. */
function workIn(classId: ClassId, span: CoveredSpan): readonly Piece[] {
  const term = termIn(classId, span);
  const all = classGrades(classId)?.of.work.filter(({ isDraft }) => !isDraft) ?? [];
  return term ? all.filter(piece => isInTerm(piece, term)) : all;
}

/** In the class's own order, folder by folder. */
export const readCovered = kept((classId: ClassId, span: CoveredSpan): readonly CoveredFolder[] => {
  const { things } = layer();
  const [grades, work] = [gradesFor(classId, span), workIn(classId, span)];
  const all = things.list(classId, 'competency');
  const rowOf = (own: (typeof all)[number]): CoveredRow => {
    const count = work.filter(({ competencies }) => competencies.includes(own.id)).length;
    const bands = count && grades ? spreadOn(grades, idsIn(classId), { competency: own.id }).bands : [];
    return { id: own.id, name: shortHeadingOf(own), count, bands };
  };
  const folders = things.list(classId, 'folder');
  const isIn = (folder: string | null): boolean => folders.some(({ id }) => id === folder);
  return [
    ...folders.map(({ id, name }) => ({ name, rows: all.filter(({ folder }) => folder === id).map(rowOf) })),
    { name: '', rows: all.filter(({ folder }) => !isIn(folder)).map(rowOf) },
  ];
});

/** All of them, in BC's order. */
export const readCoreCovered = kept((classId: ClassId, span: CoveredSpan): readonly CoreCovered[] => {
  const core = workIn(classId, span).map(({ id }) => layer().work.read(classId, id)?.core ?? []);
  return CORE_COMPETENCIES.map(({ id, label }) => ({
    name: label,
    count: core.filter(ids => ids.includes(id)).length,
  }));
});

/** Null when no one is there. */
export const readAtLevel = kept(
  (classId: ClassId, competencyId: CompetencyId, level: string, span: CoveredSpan): AtLevel | null => {
    const own = layer().things.read(classId, 'competency', competencyId);
    const grades = gradesFor(classId, span);
    if (!own || !grades) return null;
    const { bands, levels } = spreadOn(grades, idsIn(classId), { competency: competencyId });
    const band = bands.find(each => each.level === Number(level));
    if (!band?.students.length) return null;
    return {
      competency: shortHeadingOf(own),
      level: band.name,
      nextStep: CompetencyWording.nextStep({ bank_id: own.bankId ?? '' }, band.level),
      students: levels
        .filter(({ student }) => band.students.includes(student))
        .sort((one, other) => one.value - other.value)
        .map(({ student, value }) => ({ id: student, text: levelText(grades.of, value) })),
    };
  },
);

/** The next steps are in a file of their own, fetched the first time a list is opened. Without it a list has none. */
export async function lookForNextSteps(): Promise<void> {
  if (await CompetencyWording.loadBank()) noteChoice();
}
