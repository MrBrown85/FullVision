// A class's competencies, their folders and its courses, for Class Settings. mapChanges.ts changes them.
import type { ClassCompetency, ClassMap } from '../data-api/classMap.ts';
import type { Fields } from '../layer/fields.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId } from './ids.ts';
import { layer } from './parts.ts';

export { readMapColours } from '../data-api/classMap.ts';
export type * from '../data-api/classMap.ts';

type Its = Fields<'competency'> & { readonly id: CompetencyId };

function toClassCompetency(its: Its): ClassCompetency {
  const [words, source] = [its.words ?? '', its.source ?? ''];
  return {
    id: its.id,
    code: its.code || shortHeadingOf(its),
    name: its.name,
    words,
    source,
    isEdited: source !== '' && words.trim() !== source.trim(),
    iCan: its.iCan,
    folder: its.folder,
    subject: its.course,
    colour: cssColor(its.colour),
    bankId: its.bankId ?? '',
    heading: headingOf(its),
  };
}

export const readClassMap = kept((classId: ClassId): ClassMap => {
  const { things } = layer();
  const own = things.read(classId, 'class', classId);
  const areFoldersOne = own?.foldersAsOne ?? true;
  const folders = things.list(classId, 'folder').map(({ id, name, colour, isOne }) => ({
    id,
    name,
    colour: cssColor(colour),
    isOne: areFoldersOne && isOne,
  }));
  const named = new Set<string | null>(folders.map(({ id }) => id));
  const competencies = things.list(classId, 'competency').map(toClassCompetency);
  const taught = new Set(competencies.map(({ subject }) => subject));
  const removed = new Set(things.deleted(classId, 'competency').map(({ course }) => course));
  return {
    competencies: competencies.map(each => (named.has(each.folder) ? each : { ...each, folder: null })),
    folders,
    subjects: things.list(classId, 'course').map(({ id, name, colour }) => ({
      id,
      name,
      colour: cssColor(colour),
      isGone: !taught.has(id) && removed.has(id),
    })),
    areFoldersOne,
    courses: own?.courses ?? [],
  };
});

/** Those the teacher removed from the class, the newest first. Their scores are kept. */
export const readRemoved = kept((classId: ClassId): readonly ClassCompetency[] =>
  [...layer().things.deleted(classId, 'competency')]
    // One not sent yet has no day, and is the newest.
    .sort((one, other) => (other.goneAt ?? '~').localeCompare(one.goneAt ?? '~'))
    .map(toClassCompetency),
);

/** How many assessments have a score on it. */
export const readScoredOn = kept((classId: ClassId, id: CompetencyId): number => {
  const grades = classGrades(classId, null);
  const students = layer().students.list(classId);
  return new Set(students.flatMap(student => grades?.evidence(student.id, id).map(({ piece }) => piece.id) ?? [])).size;
});
