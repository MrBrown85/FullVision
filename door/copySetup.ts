// Copy Grading Setup: what a class's setup is, whose grades it would change in another class, and copying it there. The
// classes are not linked afterwards, and no score changes.
import type { ClassToCopy, SetupCopy, SetupPart, SetupToCopy } from '../data-api/copySetup.ts';
import type { Fields } from '../layer/fields.ts';
import type { Edits } from './asIf.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { kept } from './changes.ts';
import { readOtherClasses, readTerms } from './classes.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import { readGradingSetup } from './gradingSetup.ts';
import type { ClassId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { layer } from './parts.ts';
import { categoryEdits, readPercentSetup } from './percentSetup.ts';

export type * from '../data-api/copySetup.ts';

const rowOf = (classId: ClassId) => layer().things.read(classId, 'class', classId);

export const readSetupToCopy = kept((classId: ClassId): SetupToCopy => {
  const own = rowOf(classId);
  return {
    ...readGradingSetup(classId),
    ...readPercentSetup(classId),
    areCoursesEqual: own?.coursesEqual ?? false,
    areFoldersOne: own?.foldersAsOne ?? true,
    lateWork: (own?.lateWork ?? '').trim(),
    terms: readTerms(classId),
  };
});

/** Reads a class without opening it. False when it couldn't be read. */
export async function readForCopy(classId: ClassId): Promise<boolean> {
  await bring(classId).catch(() => undefined);
  return isHere(classId);
}

/** What each part puts in the class's own settings. Categories are rows of their own. */
function fieldsOf(part: SetupPart, own: Fields<'class'>, isWhole: boolean): Partial<Fields<'class'>> {
  switch (part) {
    case 'gradingSystem':
      return { gradingStyle: own.gradingStyle };
    case 'calcMethod': {
      const { method, decay, recentLimit, foldersAsOne, coursesEqual } = own;
      return { method, decay, recentLimit, foldersAsOne, coursesEqual };
    }
    case 'gradingScale':
      return { scale: own.scale };
    case 'roundPercent':
      return { roundPercent: isWhole };
    case 'levelOrder':
      return { levelOrder: own.levelOrder };
    case 'lateWorkPolicy':
      return { lateWork: own.lateWork };
    case 'reportingTerms':
      return { terms: own.terms };
    case 'categories':
      return {};
  }
}

function editsFor({ from, to, parts, categories, moves }: SetupCopy, which: (part: SetupPart) => boolean): Edits {
  const own = rowOf(from);
  if (!own) return [];
  const { isWhole } = readPercentSetup(from);
  const chosen = parts.filter(which);
  return [
    ...(chosen.includes('categories') ? categoryEdits(to, categories, moves) : []),
    ...chosen.flatMap(part => classEdits(to, fieldsOf(part, own, isWhole))),
  ];
}

const isStyle = (part: SetupPart): boolean => part === 'gradingSystem';

/** Whose grade the copy would change. A new grading system shows every grade another way, which is not counted. */
export const movesOfCopy = (copy: SetupCopy): readonly GradeMove[] | null =>
  gradeMoves(
    copy.to,
    editsFor(copy, part => !isStyle(part)),
    editsFor(copy, isStyle),
  );

/** False when it was refused. */
export const copySetup = (copy: SetupCopy): Promise<boolean> =>
  Promise.resolve(
    rowOf(copy.from) !== null &&
      saveEdits(
        copy.to,
        editsFor(copy, () => true),
      ),
  );

/** The teacher's other classes in use: those that teach the same course first. */
export const readClassesToCopy = kept((classId: ClassId): readonly ClassToCopy[] => {
  const rows = new Map(
    layer()
      .classes.read()
      .map(row => [row.id, row]),
  );
  const nameOf = (id: ClassId): string => (rows.get(id)?.name ?? '').trim().toLowerCase();
  const coursesOf = (id: ClassId): readonly string[] => rows.get(id)?.courses ?? [];
  const others = [...readOtherClasses(classId)].sort((one, other) => one.name.localeCompare(other.name));
  const isLike = ({ id }: ClassToCopy): boolean => {
    const [ours, theirs] = [coursesOf(classId), coursesOf(id)];
    return ours.length && theirs.length ? ours.some(each => theirs.includes(each)) : nameOf(id) === nameOf(classId);
  };
  return [...others.filter(isLike), ...others.filter(each => !isLike(each))];
});
