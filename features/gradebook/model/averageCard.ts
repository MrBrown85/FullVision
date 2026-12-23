// What the card on a Class Average says. The web's card and the Mac's both ask here.
import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { ClassFigure, Completion, LevelCount, Span, Standing } from '../../../data-api/results.ts';
import { readClassFigure, readCompletion, readLevelCounts, readSpan, readStanding } from '../../../data-api/results.ts';

const DOOR = { readAssessment, readClassFigure, readCompletion, readLevelCounts, readSpan, readStanding };

export interface CardFigure {
  readonly name: string;
  readonly value: string;
}

export const scoredNote = ({ scored, total }: Pick<Standing, 'scored' | 'total'>): string =>
  `${scored} of ${total} scored`;

/** Work that is done or not. */
export const doneFigures = ({ complete, incomplete, unmarked }: Completion): readonly CardFigure[] => [
  { name: 'Complete', value: `${complete.length}` },
  { name: 'Incomplete', value: `${incomplete.length}` },
  { name: 'Unmarked', value: `${unmarked.length}` },
];

export const spanFigures = ({ median, lowest, highest, range }: Span, isPoints: boolean): readonly CardFigure[] => [
  { name: 'Median', value: median },
  ...(isPoints
    ? [
        { name: 'Lowest', value: lowest },
        { name: 'Highest', value: highest },
      ]
    : [{ name: 'Range', value: range }]),
];

/** The card whole, for a screen in another engine: the Mac's. */
export interface AverageCardShown {
  readonly average: ClassFigure;
  /** "25 of 27 scored". */
  readonly scored: string;
  /** Empty for work that is done or not. */
  readonly levels: readonly LevelCount[];
  readonly figures: readonly CardFigure[];
  readonly standing: Standing;
}

/** Null on a reading benchmark, which has none. */
export function averageCardAt(
  classId: ClassId,
  assessmentId: AssessmentId,
  door: typeof DOOR = DOOR,
): AverageCardShown | null {
  const scoring = door.readAssessment(classId, assessmentId)?.scoring;
  if (!scoring || scoring === 'dibels') return null;
  const [standing, span] = [door.readStanding(classId, assessmentId), door.readSpan(classId, assessmentId)];
  const isDone = scoring === 'complete';
  return {
    average: door.readClassFigure(classId, assessmentId),
    scored: scoredNote(standing),
    levels: isDone ? [] : door.readLevelCounts(classId, assessmentId),
    figures: isDone
      ? doneFigures(door.readCompletion(classId, assessmentId))
      : span
        ? spanFigures(span, scoring === 'points')
        : [],
    standing,
  };
}
