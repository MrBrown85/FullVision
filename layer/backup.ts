// A class as one file, and the changes that make a new class of it. Every id in it is new in the class it makes, so nothing
// is written over a class the teacher still has. Work students sent, quizzes and bulletins stay out: their files and their
// tries are the server's to keep.
import type { Edit, Held, Json } from './change.ts';
import type { Changes } from './changes.ts';
import { FIELDS } from './fields.ts';
import type { ThingName } from './fields.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { progressIdOf, selfIdOf } from './progress.ts';
import { isFields, number, text } from './reads.ts';
import type { Put } from './reads.ts';
import { reportIdOf } from './reports.ts';
import { slotId } from './slot.ts';
import { editsOf, isHere } from './things.ts';

/** In the order they are made in: what a thing is of comes before it. */
const KINDS = [
  ...(['class', 'category', 'unit', 'course', 'folder', 'competency'] as const),
  ...(['rubric', 'criterion', 'checkbox', 'person', 'student', 'assessment', 'noschool'] as const),
  ...(['progress', 'selfassessment', 'observation', 'followup', 'report'] as const),
] satisfies readonly ThingName[];
type Kind = (typeof KINDS)[number];

/** A restored class starts with its Student Page off, and is no copy of the other's work. */
const LEFT_OUT: Readonly<Partial<Record<Kind, readonly string[]>>> = {
  class: ['isArchived', 'studentPage', 'cardsWorkUntil', 'sendWork', 'reflect', 'showOverall'],
  rubric: ['copyGroup'],
  assessment: ['copyGroup', 'quiz', 'fixesClosed'],
  observation: ['starter'],
};
const OF_QUIZZES_AND_REVISIONS = new Set(['assessed', 'review', 'remark', 'quiz', 'wrote', 'writeOn', 'revision']);

interface SavedThing {
  readonly thing: Kind;
  readonly id: string;
  readonly fields: Readonly<Record<string, Json>>;
}
interface SavedMark {
  readonly student: string;
  readonly work: string;
  readonly parts: readonly Held[];
}
export interface ClassFile {
  readonly fullvision: 2;
  readonly course: string;
  readonly things: readonly SavedThing[];
  readonly marks: readonly SavedMark[];
}

/** Everything the class holds that a backup keeps. */
export function classFile(changes: Changes, classId: ClassId): ClassFile {
  const kept = changes.keys(classId).map(key => ({ key, state: changes.read(classId, key) }));
  const all = KINDS.flatMap(thing =>
    kept.flatMap(({ key, state }): readonly SavedThing[] => {
      if (!key.startsWith(`${thing}/`) || (thing !== 'person' && !isHere(state))) return [];
      const fields = Object.keys(FIELDS[thing]).flatMap(field => {
        const put = LEFT_OUT[thing]?.includes(field) ? null : (state.parts[`${field}/`]?.put ?? null);
        return put === null ? [] : [[field, put] as const];
      });
      return [{ thing, id: key.slice(thing.length + 1), fields: Object.fromEntries(fields) }];
    }),
  );
  const [people, students, work] = [
    new Set(all.flatMap(({ thing, fields }) => (thing === 'student' ? text(fields['person']) : []))),
    new Set(all.flatMap(({ thing, id }) => (thing === 'student' ? id : []))),
    new Set(all.flatMap(({ thing, id }) => (thing === 'assessment' ? id : []))),
  ];
  const isOfHere = ({ thing, id, fields }: SavedThing): boolean =>
    thing === 'person' ? people.has(id) : !fields['student'] || students.has(text(fields['student']));
  const marks = kept.flatMap(({ key, state }): readonly SavedMark[] => {
    const [student = '', piece = ''] = key.split('/');
    if (!students.has(student) || !work.has(piece)) return [];
    const parts = Object.values(state.parts).filter(
      ({ part, put }) => put !== null && !OF_QUIZZES_AND_REVISIONS.has(part),
    );
    return parts.length ? [{ student, work: piece, parts }] : [];
  });
  return { fullvision: 2, course: classId, things: all.filter(isOfHere), marks };
}

export const isClassFile = (file: Put): boolean =>
  isFields(file) && file['fullvision'] === 2 && Array.isArray(file['things']) && Array.isArray(file['marks']);

/* ── A new class of it ── */

const ANY_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

interface About {
  readonly classId: ClassId;
  readonly name: string;
  readonly newId: () => string;
  /** Someone the teacher has in another class is the same person in this one. */
  readonly isKnown: (person: string) => boolean;
}

/** The file with a new id for each it holds. A row that was first another's, which is gone, is now the first itself. */
function renamed(file: ClassFile, { classId, newId, isKnown }: About): ClassFile {
  const names = new Map([[file.course, classId as string]]);
  const nameOf = (id: string): string => {
    const name = names.get(id) ?? (isKnown(id) ? id : newId());
    names.set(id, name);
    return name;
  };
  const here = new Set(file.things.map(({ id }) => id));
  for (const { id, fields } of file.things) {
    const first = text(fields['copyOf']);
    if (first && !here.has(first) && !names.has(first)) names.set(first, nameOf(id));
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same file, but for its ids
  return JSON.parse(JSON.stringify(file).replaceAll(ANY_ID, nameOf)) as ClassFile;
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an id from the file, of the kind its field keeps
const as = <T extends string>(put: Put): T => text(put) as T;

/** Those there is only one of for what they are about go by an id worked out from that. */
function idFor({ thing, id, fields }: SavedThing, classId: ClassId): string {
  const student = as<StudentId>(fields['student']);
  if (thing === 'progress') return progressIdOf({ student, competency: as<CompetencyId>(fields['competency']) });
  if (thing === 'selfassessment') return selfIdOf({ student, term: number(fields['term']) });
  if (thing === 'report') return reportIdOf({ student, report: number(fields['report']) });
  return thing === 'noschool' ? slotId('noschool', classId, text(fields['day'])) : id;
}

export function editsFromFile(file: ClassFile, about: About): readonly Edit[] {
  const { things, marks } = renamed(file, about);
  const isFirst = ({ id, fields }: SavedThing): boolean => !fields['copyOf'] || fields['copyOf'] === id;
  const make = (row: SavedThing): readonly Edit[] => {
    const { thing, id, fields } = row;
    if (thing === 'person' && about.isKnown(id)) return [];
    const own = thing === 'class' ? { name: about.name } : {};
    return editsOf(thing, idFor(row, about.classId), {
      here: true,
      ...fields,
      ...own,
      ...('copyOf' in fields && isFirst(row) && { copyOf: null }),
    });
  };
  const isNote = ({ thing }: SavedThing): boolean => KINDS.indexOf(thing) >= KINDS.indexOf('progress');
  const inOrder = KINDS.flatMap(kind => {
    const own = things.filter(({ thing }) => thing === kind);
    return [...own.filter(isFirst), ...own.filter(row => !isFirst(row))];
  });
  return [
    ...inOrder.filter(row => !isNote(row)).flatMap(make),
    ...marks.flatMap(({ student, work, parts }) =>
      parts.map(held => ({ ...held, student: as<StudentId>(student), work: as<AssessmentId>(work) })),
    ),
    ...inOrder.filter(isNote).flatMap(make),
  ];
}
