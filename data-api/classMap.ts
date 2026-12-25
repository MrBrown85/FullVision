// A class's competencies, their folders and its courses, for Class Settings. mapChanges.ts changes them.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, CompetencyId, FolderId, SubjectId } from './ids.ts';
import { toCompetencyId, toFolderId, toSubjectId } from './ids.ts';
import './layer.ts';
import { folderCountsAsOne, getFoldersCountAsOne } from '../shared/calc.ts';
import { _AVATAR_COLORS, SUBJECT_COLOURS } from '../shared/constants.ts';
import { getLearningMap, getRemovedSections } from '../shared/data-learning-map.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { _isUuid, cssColor } from '../shared/data-utilities.ts';
import { COURSES } from '../shared/data.ts';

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

/** What a competency is known by in a small space, as the Gradebook heads its column. */
export function codeOf({ code, id, shortName }: Fields): string {
  return textOf(code) || (_isUuid(id) ? '' : textOf(id)) || textOf(shortName);
}

/** The first tag of a section holds what is said of a competency. */
export const tagOf = (section: Fields): Fields => fieldsOf(listOf(section['tags'])[0]);

function toClassCompetency(section: Fields): ClassCompetency {
  const tag = tagOf(section);
  const [words, source] = [textOf(tag['text']), textOf(tag['source_text'])];
  return {
    id: toCompetencyId(section['id']),
    code: codeOf(tag),
    name: textOf(tag['label']) || textOf(section['shortName']) || textOf(section['name']),
    words,
    source,
    isEdited: source !== '' && words.trim() !== source.trim(),
    iCan: listOf(tag['i_can_statements']).map(textOf),
    folder: section['groupId'] ? toFolderId(section['groupId']) : null,
    subject: section['subject'] ? toSubjectId(section['subject']) : null,
    colour: textOf(cssColor(section['color'])),
    bankId: textOf(tag['bank_id']),
    heading: textOf(section['name']),
  };
}

/** The learning map as the data layer holds it. */
export const mapOf = (classId: ClassId): Fields => fieldsOf(getLearningMap(classId));
export const rowsIn = (map: Fields, name: 'sections' | 'subjects' | 'competencyGroups'): readonly Fields[] =>
  listOf(map[name]).map(fieldsOf);

export const readClassMap = kept((classId: ClassId): ClassMap => {
  const map = mapOf(classId);
  const folders = rowsIn(map, 'competencyGroups').map(row => ({
    id: toFolderId(row['id']),
    name: textOf(row['name']),
    colour: textOf(cssColor(row['color'])),
    isOne: Boolean(folderCountsAsOne(classId, textOf(row['id']))),
  }));
  const named = new Set<FolderId | null>(folders.map(({ id }) => id));
  const sections = rowsIn(map, 'sections').filter(section => tagOf(section)['id']);
  const removed = listOf(getRemovedSections(classId)).map(row => fieldsOf(fieldsOf(row)['section'])['subject']);
  const inUse = new Set(sections.map(section => section['subject']));
  return {
    competencies: sections
      .map(toClassCompetency)
      .map(each => (named.has(each.folder) ? each : { ...each, folder: null })),
    folders,
    subjects: rowsIn(map, 'subjects').map(row => ({
      id: toSubjectId(row['id']),
      name: textOf(row['name']),
      colour: textOf(cssColor(row['color'])),
      isGone: !inUse.has(row['id']) && removed.includes(row['id']),
    })),
    areFoldersOne: Boolean(getFoldersCountAsOne(classId)),
    courses: listOf(fieldsOf(fieldsOf(COURSES)[classId])['curriculumTags']).map(textOf),
  };
});

/** Those the teacher removed from the class, as this device knows them, the newest first. Their scores are kept. */
export const readRemoved = kept((classId: ClassId): readonly ClassCompetency[] =>
  listOf(getRemovedSections(classId))
    .map(row => fieldsOf(fieldsOf(row)['section']))
    .filter(section => section['id'] && tagOf(section)['id'])
    .map(toClassCompetency),
);

/** The colours offered for a competency, a folder or a course. */
export const readMapColours = (): readonly string[] => [
  ...new Set([...Object.values(SUBJECT_COLOURS), ..._AVATAR_COLORS].map(colour => colour.toLowerCase())),
];

/** How many assessments have a score on it. */
export const readScoredOn = kept((classId: ClassId, id: CompetencyId): number => {
  const section = rowsIn(mapOf(classId), 'sections').find(each => each['id'] === id);
  const tag = section && tagOf(section)['id'];
  const scores = Object.values(fieldsOf(getScores(classId)))
    .flatMap(listOf)
    .map(fieldsOf);
  const on = scores.filter(({ tagId, score }) => tagId === tag && (numberOf(score) ?? 0) > 0);
  return new Set(on.map(({ assessmentId }) => assessmentId)).size;
});
