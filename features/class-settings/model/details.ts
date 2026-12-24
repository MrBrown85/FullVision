// The Details tab: its boxes, what each says, and what a new grade level asks.
import { may } from '../../../data-api/access.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ClassDetails, DetailRefusal, TypedDetail } from '../../../data-api/classDetails.ts';
import { movesOfGradeLevel, readClassDetails } from '../../../data-api/classDetails.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { BlockChoice } from './blocks.ts';
import { blockChoices, longestBlock, otherBlock } from './blocks.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import { isCountable, moveQuestion } from './moves.ts';

/** One thing to type. Each saves as the teacher leaves it (`saveClassDetail`). */
export interface DetailBox {
  readonly id: TypedDetail;
  readonly name: string;
  readonly text: string;
  readonly example: string;
  readonly hint: string;
  readonly isOptional: boolean;
  readonly lines: number;
  /** The most it takes, or 0 for no limit. */
  readonly longest: number;
}

export interface DetailsTab {
  readonly canChange: boolean;
  readonly boxes: readonly DetailBox[];
  /** The block as saved. `blockChosen` says which choice is on while one is typed beside them. */
  readonly block: string;
  readonly blocks: readonly BlockChoice[];
}

/** The class's own row has all of this, so the tab shows before its students have loaded. Null when
    it isn't one of the teacher's classes. */
export const readDetailsTab = kept((classId: ClassId): DetailsTab | null => {
  const of = readClassDetails(classId);
  return of && { canChange: may(classId, 'manage'), boxes: detailBoxes(of), block: of.block, blocks: blockChoices() };
});

const PLAIN = { example: '', hint: '', isOptional: true, lines: 1, longest: 0 };

/** In order. The block's box stands beside its choices and holds one that isn't among them. */
export function detailBoxes(of: ClassDetails): readonly DetailBox[] {
  return [
    { ...PLAIN, id: 'name', name: LABELS.className, text: of.name, isOptional: false },
    { ...PLAIN, id: 'grade', name: LABELS.gradeLevel, text: of.grade, example: LABELS.gradeLevelExample },
    {
      ...PLAIN,
      id: 'block',
      name: LABELS.otherBlock,
      text: otherBlock(of.block),
      example: LABELS.otherBlockExample,
      longest: longestBlock(),
    },
    {
      ...PLAIN,
      id: 'description',
      name: LABELS.description,
      text: of.description,
      example: LABELS.descriptionExample,
      lines: 2,
    },
    {
      ...PLAIN,
      id: 'lateWork',
      name: LABELS.lateWork,
      text: of.lateWork,
      example: LABELS.lateWorkExample,
      hint: LABELS.lateWorkHint,
      lines: 2,
    },
  ];
}

const REFUSED: Readonly<Record<DetailRefusal, string>> = {
  'blank name': LABELS.needsName,
  'not allowed': LABELS.cantChange,
};

export function detailRefusalSays(why: DetailRefusal): string {
  return REFUSED[why];
}

/** What to ask before `saveClassDetail` saves a new grade level. Null: save it at once. */
export function askGradeLevel(classId: ClassId, typed: string): SettingsQuestion | null {
  const of = readClassDetails(classId);
  if (!of || of.grade === typed.trim()) return null;
  const moves = isCountable(readClassState(classId)) ? movesOfGradeLevel(classId, typed) : null;
  return moveQuestion(LABELS.changeGradeLevel, LABELS.change, [LABELS.aboutPercents], moves);
}
