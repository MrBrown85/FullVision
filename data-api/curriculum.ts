// The BC curriculum bank: its courses, and their competencies as a class takes them. It is a large file, read the first
// time it is asked for.
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { NewCompetency } from './mapChanges.ts';
import './layer.ts';
import {
  buildLearningMapFromTags,
  curriculumCompKey,
  CURRICULUM_INDEX,
  loadCurriculumIndex,
} from '../shared/data-curriculum-index.ts';

let crosswalk: Fields = {};
export type CurriculumState = 'not asked' | 'coming' | 'here' | 'failed';
let state: CurriculumState = 'not asked';

export const readCurriculumState = (): CurriculumState => state;

/** What an older class's competencies became. Without it they are matched by their words and codes alone. */
async function loadCrosswalk(): Promise<void> {
  try {
    // oxlint-disable-next-line no-restricted-globals -- a file of this site's own, read here so no page has to
    const answer = await fetch('/curriculum_crosswalk.json');
    if (answer.ok) crosswalk = fieldsOf(await answer.json());
  } catch {
    crosswalk = {};
  }
}

export async function loadCurriculum(): Promise<void> {
  if (state === 'here' || state === 'coming') return;
  state = 'coming';
  noteChoice();
  const [index] = await Promise.all([loadCurriculumIndex(), loadCrosswalk()]);
  state = index ? 'here' : 'failed';
  noteChoice();
}

export interface BcCourse {
  /** Its short name: "SCI8". */
  readonly key: string;
  readonly name: string;
  readonly subject: string;
  readonly grade: number;
  readonly competencies: number;
  readonly folders: number;
}

const courseRow = (key: string): Fields => fieldsOf(fieldsOf(CURRICULUM_INDEX)[key]);

/** Null for one the bank doesn't have. */
export function readCourse(key: string): BcCourse | null {
  const { course_name: name, subject, grade, categories } = courseRow(key);
  if (!name) return null;
  const headings = listOf(categories).map(fieldsOf);
  const filled = headings.filter(({ competencies }) => listOf(competencies).length);
  return {
    key,
    name: textOf(name),
    subject: textOf(subject),
    grade: numberOf(grade) ?? 0,
    competencies: filled.reduce((sum, { competencies }) => sum + listOf(competencies).length, 0),
    folders: filled.filter(({ folder }) => folder === true).length,
  };
}

/** A grade's courses, by name. */
export const readCourses = kept((grade: string): readonly BcCourse[] =>
  Object.keys(fieldsOf(CURRICULUM_INDEX))
    .flatMap(key => readCourse(key) ?? [])
    .filter(course => String(course.grade) === grade)
    .sort((one, other) => one.name.localeCompare(other.name)),
);

/** A competency of the bank, as these courses together give it to a class. */
export interface BankCompetency extends NewCompetency {
  /** Names it among the courses' competencies. */
  readonly key: string;
}

/** Every competency of these courses, in the Ministry's order. */
export function readBankCompetencies(courses: readonly string[]): readonly BankCompetency[] {
  const built = fieldsOf(buildLearningMapFromTags([...courses]));
  const named = (list: unknown, id: unknown) => fieldsOf(listOf(list).find(row => fieldsOf(row)['id'] === id));
  const keys = courses.flatMap(course =>
    listOf(courseRow(course)['categories']).flatMap(category =>
      listOf(fieldsOf(category)['competencies']).map(each => textOf(curriculumCompKey(course, fieldsOf(each)))),
    ),
  );
  return listOf(built['sections']).map((row, at) => {
    const section = fieldsOf(row);
    const tag = fieldsOf(listOf(section['tags'])[0]);
    const subject = named(built['subjects'], section['subject']);
    return {
      key: keys[at] ?? '',
      name: textOf(tag['label']),
      code: textOf(tag['code']),
      words: textOf(tag['text']),
      source: textOf(tag['source_text']),
      iCan: listOf(tag['i_can_statements']).map(textOf),
      bankId: textOf(tag['bank_id']),
      folder: textOf(named(built['competencyGroups'], section['groupId'])['name']),
      makesFolder: false,
      course: {
        key: textOf(section['subject']),
        name: textOf(subject['name']),
        colour: textOf(subject['color']),
      },
    };
  });
}

/** Where the bank has it: the course, then the Ministry's headings. */
export const readBankPlace = kept((bankId: string): { readonly course: string; readonly path: string } | null => {
  for (const course of Object.values(fieldsOf(CURRICULUM_INDEX)).map(fieldsOf))
    for (const { path, folder, name, competencies } of listOf(course['categories']).map(fieldsOf)) {
      if (!listOf(competencies).some(each => fieldsOf(each)['id'] === bankId)) continue;
      const headings = listOf(path).length ? listOf(path) : folder ? [name] : [];
      return { course: textOf(course['course_name']), path: headings.map(textOf).join(' › ') };
    }
  return null;
});

/** A course the Ministry dropped, and what replaces it. */
export interface DroppedCourse {
  readonly name: string;
  readonly successors: readonly string[];
  /** All of them replace it, so they start ticked. Otherwise the teacher picks. */
  readonly isSettled: boolean;
}

export function readDropped(key: string): DroppedCourse | null {
  const { dropped, name, successors, decided } = fieldsOf(fieldsOf(crosswalk['courses'])[key]);
  if (readCourse(key) || !dropped) return null;
  const known = listOf(successors)
    .map(textOf)
    .filter(each => readCourse(each));
  return { name: textOf(name), successors: known, isSettled: Boolean(decided) };
}

/** What became of one of an older bank's competencies. */
export interface CrosswalkRow {
  readonly code: string;
  readonly words: string;
  /** The Ministry kept its wording. */
  readonly isExact: boolean;
  /** The bank's ids for what it is now. */
  readonly to: readonly string[];
}

export const readCrosswalk = (courses: readonly string[]): readonly CrosswalkRow[] =>
  [...new Set(courses)].flatMap(course =>
    listOf(fieldsOf(crosswalk['pairs'])[course]).map(row => {
      const { code, raw, kind, to } = fieldsOf(row);
      return { code: textOf(code), words: textOf(raw), isExact: kind === 'exact', to: listOf(to).map(textOf) };
    }),
  );
