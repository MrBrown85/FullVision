// What a change to linked work is made of: each thing the form fills in, as words that mean the same in any class and as
// the other class keeps it; and where the copies are.
import type { Fields as Opaque } from '../data-api/check.ts';
import type { Fields } from '../layer/fields.ts';
import { formatFactor } from '../shared/constants.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import type { NewScoring } from './assessmentFields.ts';
import { formScoring, pieceFrom } from './assessmentFields.ts';
import { readCategories } from './assessments.ts';
import { readModules } from './competencies.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { matchTags, plain, sameNamed, tagsOf } from './matching.ts';
import { kindName, offersDibels, readRubrics } from './newAssessment.ts';
import { readOtherClasses } from './otherClasses.ts';
import { layer } from './parts.ts';
import { lookInClass } from './rubricElsewhere.ts';

/** One thing the form fills in, as words that mean the same in any class, and as the other class would store it. */
export interface Part {
  /** What a copy that changed it for itself keeps: "Its own due date stays as it is." */
  readonly name: string;
  /** `after`: the first class's work as the change leaves it, which can decide what of a piece is compared. */
  readonly inWords: (classId: ClassId, piece: Opaque, after: Opaque) => string;
  /** Null when the other class can't take it. */
  readonly there: (from: ClassId, after: Opaque, to: ClassId) => Opaque | null;
  /** What the change is, in the other class's words. */
  readonly says: (to: ClassId, after: Opaque) => string;
}

type Piece = Fields<'assessment'>;

/** The copies in the teacher's other classes. */
export async function whereIs(
  classId: ClassId,
  group: string,
): Promise<{ readonly classId: ClassId; readonly id: AssessmentId }[]> {
  const others = readOtherClasses(classId).map(({ id }) => id);
  await Promise.all(others.map(lookInClass));
  return others.flatMap(other =>
    layer()
      .work.list(other)
      .filter(({ copyGroup }) => copyGroup === group)
      .map(({ id }) => ({ classId: other, id })),
  );
}

/** A part, told of the layer's own pieces. */
interface Told {
  readonly name: string;
  readonly inWords: (classId: ClassId, piece: Piece, after: Piece) => string;
  readonly there: (from: ClassId, after: Piece, to: ClassId) => Partial<Piece> | null;
  readonly says: (to: ClassId, after: Piece) => string;
}

const part = ({ name, inWords, there, says }: Told): Part => ({
  name,
  inWords: (classId, piece, after) => inWords(classId, pieceFrom(piece), pieceFrom(after)),
  there: (from, after, to): Opaque | null => there(from, pieceFrom(after), to),
  says: (to, after) => says(to, pieceFrom(after)),
});

const day = (value: string | null): string => (value ? formatShortDate(value) : 'none');

const nameIn = (list: readonly { readonly id: string; readonly name: string }[], id: string | null): string =>
  list.find(each => each.id === id)?.name ?? '';

const named = (classId: ClassId, { competencies }: Piece): readonly string[] =>
  tagsOf(classId).flatMap(({ id, label }) => (competencies.some(own => own === id) ? label : []));

const pointsOf = ({ scoring, outOf }: Piece): string => (scoring === 'points' ? String(outOf) : '');

const SCORING: Readonly<Record<NewScoring, string>> = {
  rubric: 'Rubric',
  points: 'Points',
  complete: 'Complete/Incomplete',
  competencies: 'Competencies',
  dibels: 'DIBELS',
};

const OWN: readonly Told[] = [
  {
    name: 'title',
    inWords: (_, { title }) => title,
    there: (_, { title }) => ({ title }),
    says: (_, { title }) => `Title → ${title}`,
  },
  {
    name: 'description',
    inWords: (_, { description }) => description,
    there: (_, { description }) => ({ description }),
    says: (_, { description }) => (description ? 'Description updated' : 'Description cleared'),
  },
  {
    name: 'date assigned',
    inWords: (_, { assigned }) => assigned,
    there: (_, { assigned }) => ({ assigned }),
    says: (_, { assigned }) => `Date Assigned → ${day(assigned)}`,
  },
  {
    name: 'due date',
    inWords: (_, { due }) => due ?? '',
    there: (_, { due }) => ({ due }),
    says: (_, { due }) => `Due Date → ${day(due)}`,
  },
  {
    name: 'scoring',
    // A copy with Max Points of its own keeps them while both are in points, and goes to another scoring with the first.
    inWords: (_, piece, after) => `${piece.scoring} ${after.scoring === 'points' ? pointsOf(piece) : ''}`,
    there: (_, { scoring, outOf }, to) => (scoring === 'reading' && !offersDibels(to) ? null : { scoring, outOf }),
    says: (to, piece) => {
      const points = pointsOf(piece);
      return `Scoring → ${SCORING[formScoring(to, { ...piece })]}${points && ` out of ${points}`}`;
    },
  },
  {
    name: 'Factor',
    inWords: (_, { factor }) => String(factor),
    there: (_, { factor }) => ({ factor }),
    says: (_, { factor }) => `Factor → ${formatFactor(factor)}`,
  },
  {
    name: 'factored score for students',
    inWords: (_, { showsFactored }) => (showsFactored ? 'yes' : ''),
    there: (_, { showsFactored }) => ({ showsFactored }),
    says: (_, { showsFactored }) =>
      showsFactored ? 'Students see the factored score' : 'Students see the score as entered',
  },
  {
    name: 'type',
    inWords: (_, { kind }) => kind,
    there: (_, { kind }) => ({ kind }),
    says: (_, { kind }) => `Type → ${kindName(kind)}`,
  },
  {
    name: 'category',
    inWords: (classId, { category }) => plain(nameIn(readCategories(classId), category)),
    there: (from, piece, to) => {
      const category = sameNamed(readCategories(to), nameIn(readCategories(from), piece.category))?.id;
      return category ? { category } : null;
    },
    says: (to, { category }) => `Category → ${nameIn(readCategories(to), category)}`,
  },
  {
    name: 'rubric',
    inWords: (classId, { rubric }) => plain(nameIn(readRubrics(classId), rubric)),
    there: (from, piece, to) => {
      const name = nameIn(readRubrics(from), piece.rubric);
      if (!name) return { rubric: null };
      const rubric = sameNamed(readRubrics(to), name)?.id;
      return rubric ? { rubric } : null;
    },
    says: (to, { rubric }) => `Rubric → ${nameIn(readRubrics(to), rubric) || 'none'}`,
  },
  {
    name: 'module',
    inWords: (classId, { unit }) => plain(nameIn(readModules(classId), unit)),
    there: (from, { unit }, to) => ({
      unit: sameNamed(readModules(to), nameIn(readModules(from), unit))?.id ?? null,
    }),
    says: (to, { unit }) => `Module → ${nameIn(readModules(to), unit) || 'none'}`,
  },
  {
    name: 'competencies',
    inWords: (classId, piece) => named(classId, piece).map(plain).sort().join('|'),
    there: (from, { competencies }, to) => ({
      competencies: matchTags(from, to, competencies.map(toLinkedTagId)).ids.map(toCompetencyId),
    }),
    says: (to, piece) => `Competencies → ${named(to, piece).join(', ') || 'none'}`,
  },
];

export const PARTS: readonly Part[] = OWN.map(part);
