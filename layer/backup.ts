// A class as one file, and the changes that make a new class of it. Every id in it is new in the class it makes, so nothing
// is written over a class the teacher still has. Work students sent, quizzes and bulletins stay out: their files and their
// tries are the server's to keep.
import { notesApart, notesKept } from './alone.ts';
import { markKey } from './change.ts';
import type { Edit, Held, Json, MarkEdit } from './change.ts';
import type { Changes } from './changes.ts';
import { FIELDS } from './fields.ts';
import type { ThingName } from './fields.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { droppedPoints } from './grades/quiz.ts';
import { totalLess } from './grades/set-up.ts';
import { withIds, workNames } from './new-ids.ts';
import { progressIdOf, selfIdOf } from './progress.ts';
import { questionsOf } from './quizzes.ts';
import { isFields, number, text } from './reads.ts';
import type { Put } from './reads.ts';
import { reportIdOf } from './reports.ts';
import { slotId } from './slot.ts';
import { openTeams } from './teams.ts';
import { editsOf, isHere, openThings } from './things.ts';
import { layEdit, madeAt } from './view.ts';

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
  /** On work: when it was made. Null: it wasn't sent yet. A file saved before December 30 2026 has it on none. */
  readonly madeAt?: string | null;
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

/** What the file says otherwise of a piece of work, for what it goes by stays out: a quiz's questions, and the groups
    students made with a code. Its total is without the questions dropped for everyone. Those groups are the piece's own, and
    hand in as one. */
function workAsKept(changes: Changes, classId: ClassId): (id: string) => Readonly<Record<string, Json>> {
  const things = openThings(changes);
  const teams = openTeams({ changes, things });
  const made = new Set(teams.list(classId).flatMap(({ work, members }) => (members.length > 1 ? work : [])));
  const all = things.list(classId, 'assessment').map(({ id, quiz, outOf }) => {
    const dropped = quiz ? droppedPoints(questionsOf(things, classId, id).questions) : 0;
    const total = outOf !== null && dropped > 0 && { outOf: totalLess(outOf, dropped) };
    const grouped = made.has(id) && {
      way: 'group',
      groups: teams.on(classId, id).map(({ members }) => members),
      groupWork: 'group',
    };
    return [id, { ...total, ...grouped }] as const;
  });
  const kept = new Map<string, Readonly<Record<string, Json>>>(all);
  return id => kept.get(id) ?? {};
}

/** Whose words are whose in the groups students made: the restored class has them as the teacher's, where it can't be told. */
function notesToKeep(changes: Changes, classId: ClassId): ReadonlyMap<string, MarkEdit> {
  const things = openThings(changes);
  const teams = openTeams({ changes, things });
  const all = things.list(classId, 'assessment').flatMap(({ id }) => {
    const groups = teams.on(classId, id).map(({ members }) => members);
    const work = { groups, byStudents: teams.byStudents(classId, id), eachStudent: [] };
    return notesApart(work, id, student => changes.read(classId, markKey({ student, work: id })));
  });
  return new Map(all.map(note => [markKey(note), note]));
}

/** Everything the class holds that a backup keeps. */
export function classFile(changes: Changes, classId: ClassId): ClassFile {
  const asKept = workAsKept(changes, classId);
  const told = notesToKeep(changes, classId);
  const kept = changes.keys(classId).map(key => {
    const [state, note] = [changes.read(classId, key), told.get(key)];
    return { key, state: note ? layEdit(state, note) : state };
  });
  const all = KINDS.flatMap(thing =>
    kept.flatMap(({ key, state }): readonly SavedThing[] => {
      if (!key.startsWith(`${thing}/`) || (thing !== 'person' && !isHere(state))) return [];
      const fields = Object.keys(FIELDS[thing]).flatMap(field => {
        const put = LEFT_OUT[thing]?.includes(field) ? null : (state.parts[`${field}/`]?.put ?? null);
        return put === null ? [] : [[field, put] as const];
      });
      const id = key.slice(thing.length + 1);
      if (thing !== 'assessment') return [{ thing, id, fields: Object.fromEntries(fields) }];
      return [{ thing, id, madeAt: madeAt(state), fields: { ...Object.fromEntries(fields), ...asKept(id) } }];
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
    const notes = notesKept(state.parts);
    return parts.length ? [{ student, work: piece, parts: [...parts, ...(notes ? [notes] : [])] }] : [];
  });
  return { fullvision: 2, course: classId, things: all.filter(isOfHere), marks };
}

export const isClassFile = (file: Put): boolean =>
  isFields(file) && file['fullvision'] === 2 && Array.isArray(file['things']) && Array.isArray(file['marks']);

/* ── A new class of it ── */

type Named = Readonly<Partial<Record<Kind, Readonly<Record<string, Kind>>>>>;
/** What each is nothing without, by the field that names it. */
const NEEDS: Named = {
  criterion: { rubric: 'rubric' },
  checkbox: { criterion: 'criterion' },
  progress: { student: 'student', competency: 'competency' },
  selfassessment: { student: 'student' },
  observation: { student: 'student' },
  followup: { observation: 'observation' },
  report: { student: 'student' },
};
/** What each may be in or about, and is still itself without. */
const MAY_HAVE: Named = {
  competency: { course: 'course', folder: 'folder' },
  assessment: { category: 'category', unit: 'unit', rubric: 'rubric' },
  observation: { work: 'assessment', competency: 'competency' },
};

/** A mark without what was given on rows, boxes and competencies that aren't there. A level for the whole of the work counts
    only when there is no other (`grades/piece.ts`): it doesn't start to because the others are gone. */
function partsHere(parts: readonly Held[], isHeld: (kind: Kind, id: string) => boolean): readonly Held[] {
  const here = parts.filter(
    ({ criterion, competency, checkbox }) =>
      (!criterion || isHeld('criterion', criterion)) &&
      (!competency || isHeld('competency', competency)) &&
      (!checkbox || isHeld('checkbox', checkbox)),
  );
  const levels = (all: readonly Held[]): readonly Held[] => all.filter(({ part }) => part === 'level');
  const isLeftAlone = levels(here).length === 1 && levels(parts).length > 1;
  return here.filter(
    ({ part, criterion, competency }) => !(isLeftAlone && part === 'level' && !criterion && !competency),
  );
}

/** The file without what named something it doesn't hold: a class keeps the ids of what was deleted from it, and the
    database makes nothing that names what isn't there. Work loses a deleted module, category or rubric, and an observation
    the work it was about, as the class shows them. Rows of a deleted rubric go, with what was given on them, and so do a
    goal and a level set on a competency that was removed. Done on reading, so a file saved before this is put right too. */
function onlyWhatIsHere(file: ClassFile): ClassFile {
  const here = new Set<string>();
  const nameOf = (kind: Kind, id: string): string => `${kind}/${id}`;
  const lostBy = ({ thing, fields }: SavedThing, named: Named): readonly string[] =>
    Object.entries(named[thing] ?? {}).flatMap(([field, kind]) =>
      here.has(nameOf(kind, text(fields[field]))) ? [] : [field],
    );
  // In their order, so what each names has been looked at first.
  const things = KINDS.flatMap(kind =>
    file.things.flatMap((row): readonly SavedThing[] => {
      if (row.thing !== kind || lostBy(row, NEEDS).length) return [];
      here.add(nameOf(kind, row.id));
      const lost = lostBy(row, MAY_HAVE);
      return [
        { ...row, fields: Object.fromEntries(Object.entries(row.fields).filter(([field]) => !lost.includes(field))) },
      ];
    }),
  );
  // A copy's marks are kept under the row or box it was first copied from, which may be gone.
  const under = new Set([...here, ...things.map(({ thing, fields }) => nameOf(thing, text(fields['copyOf'])))]);
  const marks = file.marks.flatMap(mark => {
    const parts = partsHere(mark.parts, (kind, id) => under.has(nameOf(kind, id)));
    return parts.length ? [{ ...mark, parts }] : [];
  });
  return { ...file, things, marks };
}

interface About {
  readonly classId: ClassId;
  readonly name: string;
  readonly newId: () => string;
  /** Someone the teacher has in another class is the same person in this one. */
  readonly isKnown: (person: string) => boolean;
}

/** The file with a new id for each it holds. A row that was first another's, which is gone, is now the first itself. */
function renamed(file: ClassFile, { classId, newId, isKnown }: About): ClassFile {
  const work = file.things.filter(({ thing }) => thing === 'assessment');
  const saved = work.map(({ id, madeAt: at, fields }) => ({ id, madeAt: at, position: number(fields['position']) }));
  const names = new Map<string, string>([[file.course, classId], ...workNames(saved, newId)]);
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
  return withIds(file, nameOf);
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
  const { things, marks } = renamed(onlyWhatIsHere(file), about);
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
