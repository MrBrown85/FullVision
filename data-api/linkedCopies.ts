// A change to work that is in other classes too: which classes have it, what the same change would be there, and making
// it. A field the other copy has changed for itself is left alone. The rules are today's (teacher/assessment-copy.ts);
// that it says what moves grades there, with Undo, is Colin's (docs/decisions/2026-12-23-how-the-other-pages-work.md,
// Assignments 5).
import { may } from './access.ts';
import { readCategories } from './assessments.ts';
import { carryOverall } from './assessmentEdit.ts';
import { formScoring, storedPiece, writePiece } from './assessmentFields.ts';
import type { NewScoring } from './assessmentFields.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClass } from './classes.ts';
import { readModules } from './competencies.ts';
import type { Move } from './gradeMoves.ts';
import { movesOf, undoneBy } from './gradeMoves.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId, toClassId, toLinkedTagId } from './ids.ts';
import './layer.ts';
import { matchTags, plain, sameNamed, tagsOf } from './matching.ts';
import { kindName, offersDibels, readRubrics } from './newAssessment.ts';
import { readOtherClasses } from './otherClasses.ts';
import { lookInClass } from './rubricElsewhere.ts';
import { getAssessmentWeight } from '../shared/calc.ts';
import { formatFactor } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { listAssessmentCopies } from '../shared/data-rpc-wrappers.ts';
import { formatShortDate } from '../shared/data-utilities.ts';

/** A copy in another class, which is loaded. */
export interface LinkedCopy {
  readonly classId: ClassId;
  readonly id: AssessmentId;
  readonly className: string;
}

const findHere = (classId: ClassId, group: string) =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => piece['copyGroup'] === group)
    .map(piece => ({ classId, id: toAssessmentId(piece['id']) }));

/** Demo Mode has every class on this device. Signed in, the server says which classes have one. */
async function whereIs(classId: ClassId, group: string) {
  if (inDemoMode()) {
    const others = readOtherClasses(classId).map(({ id }) => id);
    await Promise.all(others.map(lookInClass));
    return others.flatMap(id => findHere(id, group));
  }
  const { data } = fieldsOf(await listAssessmentCopies(group));
  const found = listOf(data).map(fieldsOf);
  const copies = found.map(row => ({
    classId: toClassId(row['course_id']),
    id: toAssessmentId(row['assessment_id']),
  }));
  await Promise.all(copies.map(copy => lookInClass(copy.classId)));
  return copies;
}

/** None for work that was never copied, or when the server can't be reached. */
export async function findLinked(classId: ClassId, id: AssessmentId): Promise<readonly LinkedCopy[]> {
  const group = textOf(storedPiece(classId, id)?.['copyGroup']);
  if (!group) return [];
  const copies = await whereIs(classId, group).catch(() => []);
  return copies.flatMap(copy => {
    const own = copy.classId === classId ? null : readClass(copy.classId);
    return own && may(copy.classId, 'edit') ? [{ ...copy, className: own.name }] : [];
  });
}

/** One thing the form fills in, as words that mean the same in any class, and as the other class would store it. */
interface Part {
  /** What a copy that changed it for itself keeps: "Its own due date stays as it is." */
  readonly name: string;
  readonly inWords: (classId: ClassId, piece: Fields) => string;
  /** Null when the other class can't take it. */
  readonly there: (from: ClassId, after: Fields, to: ClassId) => Fields | null;
  /** What the change is, in the other class's words. */
  readonly says: (to: ClassId, after: Fields) => string;
}

const day = (value: string): string => (value ? textOf(formatShortDate(value)) : 'none');
const assignedOn = (piece: Fields): string => textOf(piece['dateAssigned']) || textOf(piece['date']);
const categoryOf = (piece: Fields): string => textOf(piece['categoryId']) || textOf(piece['category_id']);
const pointsOf = (piece: Fields): string =>
  piece['scoreMode'] === 'points' ? String(numberOf(piece['maxPoints'])) : '';

const nameIn = (list: readonly { readonly id: string; readonly name: string }[], id: string): string =>
  list.find(each => each.id === id)?.name ?? '';

const named = (classId: ClassId, tagIds: unknown): readonly string[] =>
  tagsOf(classId).flatMap(({ id, label }) => (listOf(tagIds).includes(id) ? label : []));

const SCORING: Readonly<Record<NewScoring, string>> = {
  rubric: 'Rubric',
  points: 'Points',
  complete: 'Complete/Incomplete',
  competencies: 'Competencies',
  dibels: 'DIBELS',
};

const PARTS: readonly Part[] = [
  {
    name: 'title',
    inWords: (_, piece) => textOf(piece['title']),
    there: (_, { title }) => ({ title }),
    says: (_, piece) => `Title → ${textOf(piece['title'])}`,
  },
  {
    name: 'description',
    inWords: (_, piece) => textOf(piece['description']),
    there: (_, piece) => ({ description: textOf(piece['description']) }),
    says: (_, piece) => (piece['description'] ? 'Description updated' : 'Description cleared'),
  },
  {
    name: 'date assigned',
    inWords: (_, piece) => assignedOn(piece),
    there: (_, piece) => ({ date: assignedOn(piece), dateAssigned: assignedOn(piece) }),
    says: (_, piece) => `Date Assigned → ${day(assignedOn(piece))}`,
  },
  {
    name: 'due date',
    inWords: (_, piece) => textOf(piece['dueDate']),
    there: (_, piece) => ({ dueDate: piece['dueDate'] }),
    says: (_, piece) => `Due Date → ${day(textOf(piece['dueDate']))}`,
  },
  {
    name: 'scoring',
    inWords: (_, piece) => `${textOf(piece['scoreMode']) || 'proficiency'} ${pointsOf(piece)}`,
    there: (_, { scoreMode, maxPoints }, to) =>
      scoreMode === 'dibels' && !offersDibels(to) ? null : { scoreMode, maxPoints },
    says: (to, piece) => {
      const points = pointsOf(piece);
      return `Scoring → ${SCORING[formScoring(to, piece)]}${points && ` out of ${points}`}`;
    },
  },
  {
    name: 'Factor',
    inWords: (_, piece) => String(getAssessmentWeight(piece)),
    there: (_, { weight }) => ({ weight }),
    says: (_, piece) => `Factor → ${formatFactor(getAssessmentWeight(piece))}`,
  },
  {
    name: 'factored score for students',
    inWords: (_, piece) => (piece['studentsSeeFactored'] ? 'yes' : ''),
    there: (_, { studentsSeeFactored }) => ({ studentsSeeFactored }),
    says: (_, piece) =>
      piece['studentsSeeFactored'] ? 'Students see the factored score' : 'Students see the score as entered',
  },
  {
    name: 'type',
    inWords: (_, piece) => textOf(piece['evidenceType']),
    there: (_, { evidenceType }) => ({ evidenceType }),
    says: (_, piece) => `Type → ${kindName(textOf(piece['evidenceType']))}`,
  },
  {
    name: 'category',
    inWords: (classId, piece) => plain(nameIn(readCategories(classId), categoryOf(piece))),
    there: (from, piece, to) => {
      const id = sameNamed(readCategories(to), nameIn(readCategories(from), categoryOf(piece)))?.id;
      return id ? { categoryId: id, category_id: id } : null;
    },
    says: (to, piece) => `Category → ${nameIn(readCategories(to), categoryOf(piece))}`,
  },
  {
    name: 'rubric',
    inWords: (classId, piece) => plain(nameIn(readRubrics(classId), textOf(piece['rubricId']))),
    there: (from, piece, to) => {
      const name = nameIn(readRubrics(from), textOf(piece['rubricId']));
      if (!name) return { rubricId: undefined };
      const rubricId = sameNamed(readRubrics(to), name)?.id;
      return rubricId ? { rubricId } : null;
    },
    says: (to, piece) => `Rubric → ${nameIn(readRubrics(to), textOf(piece['rubricId'])) || 'none'}`,
  },
  {
    name: 'module',
    inWords: (classId, piece) => plain(nameIn(readModules(classId), textOf(piece['moduleId']))),
    there: (from, piece, to) => ({
      moduleId: sameNamed(readModules(to), nameIn(readModules(from), textOf(piece['moduleId'])))?.id,
    }),
    says: (to, piece) => `Module → ${nameIn(readModules(to), textOf(piece['moduleId'])) || 'none'}`,
  },
  {
    name: 'competencies',
    inWords: (classId, piece) => named(classId, piece['tagIds']).map(plain).sort().join('|'),
    there: (from, piece, to) => ({ tagIds: matchTags(from, to, listOf(piece['tagIds']).map(toLinkedTagId)).ids }),
    says: (to, piece) => `Competencies → ${named(to, piece['tagIds']).join(', ') || 'none'}`,
  },
];

/** The same change, for one class. */
export interface LinkedChange {
  readonly copy: LinkedCopy;
  readonly says: readonly string[];
  /** What the copy keeps as its own. */
  readonly keeps: readonly string[];
  /** What it would do to grades there. */
  readonly moves: readonly Move[];
}

interface Planned {
  readonly change: LinkedChange;
  readonly before: Fields;
  readonly after: Fields;
}

/** Without competencies the other class doesn't have, which were left off its copy. */
function onlyThere(words: string, to: ClassId): string {
  const there = tagsOf(to).map(({ label }) => plain(label));
  return words
    .split('|')
    .filter(word => there.includes(word))
    .join('|');
}

function planFor(from: ClassId, before: Fields, after: Fields, copy: LinkedCopy): Planned | null {
  const to = copy.classId;
  const piece = storedPiece(to, copy.id);
  if (!piece) return null;
  const inWords = (part: Part, classId: ClassId, one: Fields) => {
    const words = part.inWords(classId, one);
    return part.name === 'competencies' ? onlyThere(words, to) : words;
  };
  const changed = PARTS.filter(part => inWords(part, from, before) !== inWords(part, from, after));
  const own = changed.filter(part => inWords(part, to, piece) !== inWords(part, from, before));
  const found = changed
    .filter(part => !own.includes(part))
    .map(part => ({ part, fields: part.there(from, after, to) }));
  const patch = found.reduce<Fields>((all, { fields }) => ({ ...all, ...fields }), {});
  const next = Object.fromEntries(Object.entries({ ...piece, ...patch }).filter(([, value]) => value !== undefined));
  return {
    before: structuredClone(piece),
    after: next,
    change: {
      copy,
      says: found.flatMap(({ part, fields }) => (fields ? part.says(to, next) : [])),
      keeps: [...own, ...found.flatMap(({ part, fields }) => (fields ? [] : part))].map(({ name }) => name),
      moves: movesOf(to, piece, next),
    },
  };
}

/** The same change in each class that has the work. Only those it would change. `before` and `after` are the work here,
    either side of the save. */
export async function readLinkedChanges(
  classId: ClassId,
  before: Fields,
  after: Fields,
): Promise<readonly LinkedChange[]> {
  if (!before['copyGroup']) return [];
  const copies = await findLinked(classId, toAssessmentId(after['id']));
  return copies.flatMap(copy => {
    const planned = planFor(classId, before, after, copy);
    return planned?.change.says.length ? planned.change : [];
  });
}

/** Makes them. Answers with what takes back the ones that moved grades, or null when none did. */
export function makeLinkedChanges(
  classId: ClassId,
  before: Fields,
  after: Fields,
  copies: readonly LinkedCopy[],
): (() => void) | null {
  const undos = copies.flatMap(copy => {
    const planned = planFor(classId, before, after, copy); // again, as the class is now
    if (!planned?.change.says.length || !may(copy.classId, 'edit')) return [];
    writePiece(copy.classId, copy.id, planned.after);
    carryOverall(copy.classId, planned.before, planned.after);
    return undoneBy(copy.classId, planned.before, planned.after) ?? [];
  });
  return undos.length ? () => undos.forEach(undo => undo()) : null;
}
