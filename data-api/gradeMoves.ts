// Whose grade a change to a class would move, before it is saved. shared/calc.ts works out every grade, once as the class
// is and once with the change in its memory, which is taken out again: nothing is saved, sent or told.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { _swapProfCaches, readAsOfTerm, studentGradeSummary, viewedReportTerm } from '../shared/calc.ts';
import { getCourseConfig } from '../shared/data-config-settings.ts';
import { getReportingTerms } from '../shared/data-courses-terms.ts';
import { COURSES } from '../shared/data.ts';
import { _cache } from '../shared/data-state.ts';
import { readStudents } from './students.ts';

/** One grade that would read differently. */
export interface GradeMove {
  readonly studentId: StudentId;
  readonly name: string;
  /** The report it is on, by its term's number, or null for the year so far. */
  readonly term: number | null;
  /** As the page shows it: "B 78.9%". '' for none. */
  readonly from: string;
  readonly to: string;
}

type Fields = Readonly<Record<string, unknown>>;
/** Fields of the class's row (`course`) and of its settings, by the data layer's names. */
export interface ClassChange {
  readonly course?: Fields;
  readonly settings?: Fields;
  /** Its categories, assessments or competencies, whole. */
  readonly lists?: Readonly<Partial<Record<'categories' | 'assessments' | 'learningMaps', unknown>>>;
}

/** Puts `change` in `held` and answers with how to take it out. */
function putIn(held: unknown, change: Fields = {}): () => void {
  if (typeof held !== 'object' || held === null) return () => {};
  const had = Object.keys(change).map(name => [name, Object.getOwnPropertyDescriptor(held, name)] as const);
  Object.assign(held, change);
  return () => {
    for (const [name, was] of had) {
      if (was) Object.defineProperty(held, name, was);
      else Reflect.deleteProperty(held, name);
    }
  };
}

/** Every grade `read` asks for is worked out anew. Those worked out before are put back after it. */
function withFreshCaches<T>(before: Parameters<typeof _swapProfCaches>[0], read: () => T): T {
  try {
    return read();
  } finally {
    _swapProfCaches(before);
  }
}

/** What `read` answers with the change made. */
export function asIf<T>(classId: ClassId, change: ClassChange, read: () => T): T {
  const lists = Object.entries(change.lists ?? {});
  const takeOut = [
    putIn(fieldsOf(COURSES)[classId], change.course),
    putIn(getCourseConfig(classId), change.settings),
    ...lists.map(([name, list]) => putIn(fieldsOf(_cache)[name], { [classId]: list })),
  ];
  return withFreshCaches(_swapProfCaches(), () => {
    try {
      return read();
    } finally {
      for (const out of takeOut) out();
    }
  });
}

const termsNow = (classId: ClassId): readonly (number | null)[] => [
  null,
  ...listOf(getReportingTerms(classId)).map(term => numberOf(fieldsOf(term)['ordinal'])),
];

type Shown = ReadonlyMap<number | null, ReadonlyMap<StudentId, string>>;

/** Every student's grade for the year so far and on each report. */
function everyGrade(classId: ClassId, students: readonly StudentId[]): Shown {
  const read = () =>
    new Map(
      students.map(id => [id, textOf(fieldsOf(studentGradeSummary(classId, id, viewedReportTerm(classId)))['text'])]),
    );
  return new Map(termsNow(classId).map(term => [term, readAsOfTerm(classId, term, read)]));
}

/** Whether its settings are in memory. Until they are, each read makes new ones, and a change put in them is lost. */
export function hasSettings(classId: ClassId): boolean {
  const one: unknown = getCourseConfig(classId);
  const again: unknown = getCourseConfig(classId);
  return one === again;
}

/** Ask only of a class that has loaded. Null when it can't be told. A report only one side has is left out: there is nothing
    to compare it with. */
export function gradeMoves(classId: ClassId, change: ClassChange): readonly GradeMove[] | null {
  if (change.settings && !hasSettings(classId)) return null;
  const students = readStudents(classId, 'lastName');
  const ids = students.map(({ id }) => id);
  // The term in view is put back once the class's own terms are.
  const [before, after] = readAsOfTerm(classId, null, () => [
    everyGrade(classId, ids),
    asIf(classId, change, () => everyGrade(classId, ids)),
  ]);
  return [...before].flatMap(([term, was]) => {
    const now = after.get(term);
    if (!now) return [];
    return students.flatMap(({ id, name }) => {
      const [from, to] = [was.get(id) ?? '', now.get(id) ?? ''];
      return from === to ? [] : [{ studentId: id, name, term, from, to }];
    });
  });
}
