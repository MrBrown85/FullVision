// A small made-up class for a test of a page's rules (features/*/tests), written short and opened as a teacher's own class
// is: Demo Mode's server holds it, and nothing is kept on the device.
import { noteChoice, tellPages } from '../../data-api/changes.ts';
import { tellClassState } from '../../data-api/classes.ts';
import type { ClassId } from '../../data-api/ids.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../data-api/ids.ts';
import { layer, openFor, putTogether } from '../../data-api/parts.ts';
import { markKey } from '../../layer/change.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { fieldsFrom } from '../../layer/things.ts';

type Fields = Readonly<Record<string, unknown>>;
export type MadeThing = readonly [thing: string, id: string, fields: Fields];

export interface MadeRow {
  readonly id: string;
  readonly name: string;
  readonly words: Fields;
  /** The competencies it scores. */
  readonly competencies?: readonly string[];
  readonly boxes?: readonly { readonly id: string; readonly level: number; readonly label: string }[];
}

export interface MadeClass {
  readonly id: string;
  /** The class's own fields: its name, its grading style, its terms. */
  readonly fields: Fields;
  /** What the teacher may do in it. Theirs unless it says. */
  readonly role?: 'owner' | 'edit' | 'view';
  /** First names. They are s1, s2… */
  readonly students: readonly string[];
  /** Under one heading, each its own id and name. */
  readonly competencies?: readonly string[];
  readonly categories?: readonly { readonly id: string; readonly name: string; readonly weight: number }[];
  readonly rubrics?: readonly {
    readonly id: string;
    readonly rows: readonly MadeRow[];
    readonly [field: string]: unknown;
  }[];
  readonly work?: readonly { readonly id: string; readonly [field: string]: unknown }[];
  /** A level given: who, on what, on which of its rubric's rows or its competencies. */
  readonly levels?: readonly MadeLevel[];
  readonly more?: readonly MadeThing[];
}
export type MadeLevel = readonly [student: string, work: string, row: string, level: number];

export const TERMS = [
  { number: 1, name: 'Term 1', starts: '2026-09-01', ends: '2026-11-30' },
  { number: 2, name: 'Term 2', starts: '2026-12-01', ends: '2027-03-12' },
];

const nobody = async (): Promise<never> => Promise.reject(new Error('There is no server here.'));

function thingsOf({ id, fields, students, competencies, categories, rubrics, work, more }: MadeClass) {
  const listed = <T>(all: readonly T[] | undefined, make: (one: T, position: number) => readonly MadeThing[]) =>
    (all ?? []).flatMap(make);
  const all: readonly MadeThing[] = [
    ['class', id, { timeZone: 'America/Vancouver', ...fields }],
    ...listed(categories, ({ id: category, ...own }, position) => [['category', category, { ...own, position }]]),
    ...listed(competencies, (name, position) => [['competency', name, { name, heading: 'Inquiry', position }]]),
    ...listed(rubrics, ({ id: rubric, rows, ...own }, place) => [
      ['rubric', rubric, { ...own, position: place }],
      ...listed(rows, ({ id: criterion, boxes, competencies: scored = [], ...row }, position) => [
        ['criterion', criterion, { ...row, rubric, competencies: scored, position }],
        ...listed(boxes, ({ id: box, ...said }, at) => [['checkbox', box, { ...said, criterion, position: at }]]),
      ]),
    ]),
    ...listed(work, ({ id: piece, ...own }, position) => [['assessment', piece, { ...own, position }]]),
    ...listed(students, (firstName, position) => {
      const student = `s${position + 1}`;
      const person = `${student}-person`;
      return [
        ['person', person, { firstName, lastName: `Pupil ${position + 1}` }],
        ['student', student, { person, position }],
      ];
    }),
    ...(more ?? []),
  ];
  return all.map(([thing, one, held]) => ({ thing, id: one, fields: held, madeAt: '2026-10-01T18:00:00.000Z' }));
}

function marksOf({ levels = [], rubrics = [] }: MadeClass) {
  const rows = new Set(rubrics.flatMap(({ rows: all }) => all.map(({ id }) => id)));
  const cells = Map.groupBy(levels, ([student, work]) => `${student} ${work}`);
  return [...cells.values()].map(all => ({
    student: all[0]?.[0],
    work: all[0]?.[1],
    parts: all.map(([, , row, level]) => ({
      ...{ part: 'level', ...(rows.has(row) ? { criterion: row } : { competency: row }) },
      put: { level, sign: 0 },
    })),
  }));
}

/** Opens these for the pages to read, and answers with the first. */
export async function openMadeClasses(...classes: readonly MadeClass[]): Promise<ClassId> {
  const samples = new Map(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the server reads each field by its own reader
    classes.map(one => [toClassId(one.id), { things: thingsOf(one), marks: marksOf(one) } as never]),
  );
  const server = demoServer({
    now: () => Date.now(),
    classIds: () => [...samples.keys()],
    classOf: id => samples.get(id),
    isOwn: () => false,
  });
  const none = { put: nobody, get: nobody, arrived: nobody };
  const parts = putTogether({ teacher: null, server, store: memoryStore('made'), door: none, changed: noteChoice });
  const rows = classes.map(({ id, fields, role = 'owner' }) => ({
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- read as its kind by the field's own reader
    ...fieldsFrom('class', field => fields[field] as never),
    ...{ id: toClassId(id), role, madeAt: '' },
  }));
  openFor({ ...parts, classes: { read: () => rows, refresh: nobody } });
  for (const { id } of rows) {
    await layer().changes.open(id);
    tellClassState(id, 'here');
  }
  await layer().changes.send(rows.map(({ id }) => id));
  tellPages(parts.changes);
  noteChoice();
  const [first] = rows;
  if (!first) throw new Error('No class to open.');
  return first.id;
}

export const keyOfMark = (student: string, work: string): string =>
  markKey({ student: toStudentId(student), work: toAssessmentId(work) });

/** What is kept of one part of a student's mark, or undefined: the part's key is `level/c1` for a level on row c1. */
export const heldOn = (classId: ClassId, student: string, work: string, part: string): unknown =>
  layer().changes.read(classId, keyOfMark(student, work)).parts[part]?.put;
