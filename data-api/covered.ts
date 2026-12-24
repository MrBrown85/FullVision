// What a class's work has covered, over the term now or the year: how many assessments carry each competency and Core
// Competency, and where each student stands on it. shared/calc.ts works out every level, over the year so far.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Band } from './classColumns.ts';
import { columnOf, toBands } from './classColumns.ts';
import { readToday } from './classObservations.ts';
import type { Term } from './classes.ts';
import { readTerms } from './classes.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import './layer.ts';
import { competencyDistribution, formatLevel, readAsOfTerm } from '../shared/calc.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getGroupedSections, getSections } from '../shared/data-learning-map.ts';
import { everyone } from './students.ts';

/** What is counted: the assessments dated in the term now, or the year's. */
export type CoveredSpan = 'term' | 'year';

/** The term whose dates hold today. Null when none does. */
export const readTermNow = kept((classId: ClassId): Term | null => {
  const today = readToday(classId);
  return readTerms(classId).find(({ starts, ends }) => starts && ends && starts <= today && today <= ends) ?? null;
});

/** Drafts are left out, and work with no day is in no term. */
function assessmentsIn(classId: ClassId, span: CoveredSpan) {
  const term = span === 'term' ? readTermNow(classId) : null;
  return listOf(getAssignedAssessments(classId))
    .map(fieldsOf)
    .filter(piece => {
      if (!term) return true;
      const day = textOf(piece['date'] || piece['dateAssigned'] || piece['assigned_at']).slice(0, 10);
      return day >= term.starts && day <= term.ends;
    });
}

/** On the term, as its report will have it: work dated past its end moves no level. */
function levelsFor<T>(classId: ClassId, span: CoveredSpan, read: () => T): T {
  const term = span === 'term' ? readTermNow(classId) : null;
  return term ? readAsOfTerm(classId, term.number, read) : read();
}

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

const bandsOf = (classId: ClassId, id: string): readonly Band[] => {
  const ids = everyone(classId).map(student => student.id);
  return toBands(competencyDistribution(classId, ids, { sectionId: id }).bands);
};

/** In the class's own order, folder by folder. */
export const readCovered = kept((classId: ClassId, span: CoveredSpan): readonly CoveredFolder[] => {
  const pieces = assessmentsIn(classId, span).map(piece => new Set(listOf(piece['tagIds']).map(textOf)));
  const rowOf = (section: unknown): CoveredRow => {
    const row = fieldsOf(section);
    const id = toCompetencyId(row['id']);
    const tags = listOf(row['tags']).map(tag => textOf(fieldsOf(tag)['id']));
    const count = pieces.filter(piece => tags.some(tag => piece.has(tag))).length;
    const name = textOf(row['shortName']) || textOf(row['name']);
    return { id, name, count, bands: count ? bandsOf(classId, id) : [] };
  };
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  return levelsFor(classId, span, () => [
    ...listOf(groups).map(row => {
      const { group, sections } = fieldsOf(row);
      return { name: textOf(fieldsOf(group)['name']), rows: listOf(sections).map(rowOf) };
    }),
    { name: '', rows: listOf(ungrouped).map(rowOf) },
  ]);
});

export interface CoreCovered {
  readonly name: string;
  readonly count: number;
}

/** All of them, in BC's order. */
export const readCoreCovered = kept((classId: ClassId, span: CoveredSpan): readonly CoreCovered[] => {
  const pieces = assessmentsIn(classId, span);
  return CORE_COMPETENCIES.map(({ id, label }) => ({
    name: label,
    count: pieces.filter(piece => listOf(piece['coreCompetencyIds']).includes(id)).length,
  }));
});

/** The students at one level on a competency, the lowest first. */
export interface AtLevel {
  readonly competency: string;
  /** "Proficient". */
  readonly level: string;
  /** The curriculum bank's, for that level. '' when it has none. */
  readonly nextStep: string;
  readonly students: readonly { readonly id: StudentId; readonly text: string }[];
}

/** Null when no one is there. */
export const readAtLevel = kept(
  (classId: ClassId, competencyId: CompetencyId, level: string, span: CoveredSpan): AtLevel | null => {
    const section = listOf(getSections(classId)).find(row => fieldsOf(row)['id'] === competencyId);
    if (!section) return null;
    return levelsFor(classId, span, () => {
      const ids = everyone(classId).map(({ id }) => id);
      const { bands, values } = competencyDistribution(classId, ids, { sectionId: competencyId });
      const band = toBands(bands).find(each => each.level === Number(level));
      if (!band?.students.length) return null;
      const valueOf = (id: StudentId) => numberOf(fieldsOf(values)[id]) ?? 0;
      const [tag] = listOf(fieldsOf(section)['tags']);
      return {
        competency: columnOf(section).name,
        level: band.name,
        nextStep: CompetencyWording.nextStep({ bank_id: textOf(fieldsOf(tag)['bank_id']) }, band.level),
        students: [...band.students]
          .sort((a, b) => valueOf(a) - valueOf(b))
          .map(id => ({ id, text: formatLevel(classId, valueOf(id)) })),
      };
    });
  },
);

/** The next steps are in a file of their own, fetched the first time a list is opened. Without it a list has none. */
export async function lookForNextSteps(): Promise<void> {
  if (await CompetencyWording.loadBank()) noteChoice();
}
