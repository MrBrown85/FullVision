// A class's courses, folders and competencies as a list being changed: what mapChanges.ts makes of it, and the edits that
// leave the class so.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import type { Fields } from '../layer/fields.ts';
import type { Making, Thing } from '../layer/things.ts';
import { editsTo } from '../layer/whole.ts';
import type { Edits } from './asIf.ts';
import type { ClassId } from './ids.ts';
import { anotherId, toCompetencyId, toFolderId, toSubjectId } from './ids.ts';
import { layer } from './parts.ts';

export interface MapRows {
  readonly courses: readonly Thing<'course'>[];
  readonly folders: readonly Thing<'folder'>[];
  readonly competencies: readonly Thing<'competency'>[];
}

export function rowsOf(classId: ClassId): MapRows {
  const { things } = layer();
  return {
    courses: things.list(classId, 'course'),
    folders: things.list(classId, 'folder'),
    competencies: things.list(classId, 'competency'),
  };
}

type Kind = 'course' | 'folder' | 'competency';
type Row<K extends Kind> = Making<K> & { readonly fields: Fields<K> };
/** In the order they are listed. */
const placed = <K extends Kind>(thing: K, rows: readonly Thing<K>[]): readonly Row<K>[] =>
  rows.map(({ id, ...fields }, position) => ({
    thing,
    id,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a thing without its id is its fields
    fields: { ...fields, position } as unknown as Fields<K>,
  }));

/** To be made or saved: what a competency is in comes before it. */
export const makingsOf = ({ courses, folders, competencies }: MapRows) => [
  ...placed('course', courses),
  ...placed('folder', folders),
  ...placed('competency', competencies),
];

export const mapEdits = (classId: ClassId, now: MapRows): Edits =>
  editsTo(layer().changes, classId, makingsOf(now), makingsOf(rowsOf(classId)));

/** The same rows for another class, under ids of their own. */
export function copyOfRows({ courses, folders, competencies }: MapRows): MapRows {
  const [courseTo, folderTo] = [
    new Map(courses.map(({ id }) => [id, anotherId(id)])),
    new Map(folders.map(({ id }) => [id, anotherId(id)])),
  ];
  return {
    courses: courses.map(row => ({ ...row, id: courseTo.get(row.id) ?? row.id })),
    folders: folders.map(row => ({ ...row, id: folderTo.get(row.id) ?? row.id })),
    competencies: competencies.map(row => ({
      ...row,
      id: anotherId(row.id),
      course: (row.course && courseTo.get(row.course)) ?? null,
      folder: (row.folder && folderTo.get(row.folder)) ?? null,
    })),
  };
}

const rowsIn = (map: unknown, name: string) => listOf(fieldsOf(map)[name]).map(fieldsOf);

/** The curriculum bank's courses as shared/data-curriculum-index.ts puts them together. */
export const rowsFromBank = (map: unknown): MapRows =>
  copyOfRows({
    courses: rowsIn(map, 'subjects').map(({ id, name, color }) => ({
      id: toSubjectId(id),
      name: textOf(name),
      colour: textOf(color),
      position: 0,
    })),
    folders: rowsIn(map, 'competencyGroups').map(({ id, name, color }) => ({
      id: toFolderId(id),
      name: textOf(name),
      colour: textOf(color),
      isOne: true,
      position: 0,
    })),
    competencies: rowsIn(map, 'sections').map(section => {
      const tag = fieldsOf(listOf(section['tags'])[0]);
      const [name, heading] = [textOf(tag['label']), textOf(section['name'])];
      return {
        id: toCompetencyId(section['id']),
        name,
        heading: heading === name ? null : heading,
        code: textOf(tag['code']) || null,
        words: textOf(tag['text']) || null,
        source: textOf(tag['source_text']) || null,
        iCan: listOf(tag['i_can_statements']).map(textOf),
        bankId: textOf(tag['bank_id']) || null,
        colour: textOf(section['color']),
        course: toSubjectId(section['subject']),
        folder: section['groupId'] ? toFolderId(section['groupId']) : null,
        position: 0,
      };
    }),
  });
