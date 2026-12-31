// A class's competencies, their folders and its courses, for Class Settings. mapChanges.ts changes them.
import type { Fields } from '../layer/fields.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, FolderId, SubjectId } from './ids.ts';
import { layer } from './parts.ts';
import { newestFirst } from '../layer/when.ts';

export { readMapColours } from '../data-api/colours.ts';

export interface ClassCompetency {
  readonly id: CompetencyId;
  readonly code: string;
  readonly name: string;
  /** Its wording, as the teacher has it. */
  readonly words: string;
  /** The Ministry's. '' for one the teacher made. */
  readonly source: string;
  readonly isEdited: boolean;
  readonly iCan: readonly string[];
  readonly folder: FolderId | null;
  readonly subject: SubjectId | null;
  readonly colour: string;
  /** The curriculum bank's id. '' for none. */
  readonly bankId: string;
  /** Its heading in an older bank. */
  readonly heading: string;
}

export interface MapFolder {
  readonly id: FolderId;
  readonly name: string;
  readonly colour: string;
  /** Its competencies are averaged first, and count as one part of the overall. */
  readonly isOne: boolean;
}

interface MapSubject {
  readonly id: SubjectId;
  readonly name: string;
  readonly colour: string;
  /** Nothing is under it but competencies removed from the class: it is kept for their scores, and no list shows it. */
  readonly isGone: boolean;
}

export interface ClassMap {
  /** In the teacher's order. */
  readonly competencies: readonly ClassCompetency[];
  readonly folders: readonly MapFolder[];
  readonly subjects: readonly MapSubject[];
  /** The class counts folders as one. Off, folders only group. */
  readonly areFoldersOne: boolean;
  /** The BC courses it is linked to, by their short names in the bank. */
  readonly courses: readonly string[];
}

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
    .sort((one, other) => newestFirst(one.goneAt, other.goneAt))
    .map(toClassCompetency),
);

/** How many assessments have a score on it. */
export const readScoredOn = kept((classId: ClassId, id: CompetencyId): number => {
  const grades = classGrades(classId, null);
  const students = layer().students.list(classId);
  return new Set(students.flatMap(student => grades?.evidence(student.id, id).map(({ piece }) => piece.id) ?? [])).size;
});
