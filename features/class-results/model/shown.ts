// The panel whole, for a screen in another engine (the Mac's): what the web's panel says, in its words and its order.
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessment, readCategories } from '../../../data-api/assessments.ts';
import { readBenchmark } from '../../../data-api/benchmark.ts';
import type { Shown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readResultRows } from '../../../data-api/resultRows.ts';
import type { LevelCount, Standing } from '../../../data-api/results.ts';
import {
  readBelow,
  readClassFigure,
  readCompletion,
  readCourseShare,
  readLevelCounts,
  readSpan,
  readStanding,
  readTrend,
} from '../../../data-api/results.ts';
import { readScoreSpread } from '../../../data-api/scoreSpread.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { RowsShown, SpreadShown } from './charts.ts';
import { rowsShown, spreadShown } from './charts.ts';
import type { Figure } from './figures.ts';
import { levelFigures, pointsFigures } from './figures.ts';
import { subtitle, titleOf } from './heading.ts';
import type { StudentsListed } from './lists.ts';
import { listsShown } from './lists.ts';
import type { ResultsLook } from './look.ts';
import { FIRST_LOOK, rowsBy } from './look.ts';
import { picked, rowPicks, spreadPicks } from './picks.ts';
import type { TrendShown } from './trend.ts';
import { trendShown } from './trend.ts';
import type { CompletionPart } from './words.ts';
import { completionParts, completionWords, scoredLead } from './words.ts';

const DOOR = {
  readAssessment,
  readBelow,
  readBenchmark,
  readCategories,
  readClassFigure,
  readCompletion,
  readCourseShare,
  readLevelCounts,
  readResultRows,
  readScoreSpread,
  readSpan,
  readStanding,
  readStudents,
  readTrend,
};
export type ResultsDoor = typeof DOOR;

export interface ResultsShown {
  readonly title: string;
  readonly about: string;
  readonly look: ResultsLook;
  /** The part of a chart that is picked, while it holds anyone. */
  readonly picked: string | null;
  /** A reading benchmark, whose results the Mac does not have yet. */
  readonly isBenchmark: boolean;
  readonly figures: readonly Figure[];
  /** The bar of levels under them, for work in levels. */
  readonly levels: readonly LevelCount[];
  /** "25 of 27 Scored", before how many are Missing, Excused and Late. '' where a figure says so. */
  readonly lead: string;
  readonly standing: Standing;
  /** Complete/Incomplete work: its ring, and the average in the middle. */
  readonly completion: readonly CompletionPart[];
  readonly completionWords: string;
  readonly average: Shown;
  readonly trend: TrendShown | null;
  readonly rows: RowsShown | null;
  readonly spread: SpreadShown | null;
  readonly lists: readonly StudentsListed[];
}

/** The chart of work in levels or points, and what is picked in it. */
function chartOf(
  classId: ClassId,
  { id, scoring }: Assessment,
  look: ResultsLook,
  key: string | null,
  door: ResultsDoor,
) {
  if (scoring === 'points') {
    const spread = door.readScoreSpread(classId, id);
    const everyone = door.readStudents(classId, 'lastName');
    const nameOf = (one: StudentId) => everyone.find(student => student.id === one)?.name ?? '';
    return {
      spread: spread && spreadShown(spread, look.chart, nameOf),
      rows: null,
      pick: spread && picked(spreadPicks(spread), key),
    };
  }
  if (scoring !== 'levels') return { spread: null, rows: null, pick: null };
  const [rubric, competency] = [
    door.readResultRows(classId, id, 'rubric'),
    door.readResultRows(classId, id, 'competency'),
  ];
  const { by, rows, hasBoth } = rowsBy(look, rubric, competency);
  return { spread: null, rows: rowsShown(by, rows, hasBoth), pick: picked(rowPicks(by, rows), key) };
}

/** The line under the title. */
function aboutOf(classId: ClassId, assessment: Assessment, category: string, door: ResultsDoor): string {
  const { id, scoring } = assessment;
  const window = scoring === 'dibels' ? (door.readBenchmark(classId, id).latest?.name ?? null) : null;
  return subtitle({ assessment, category, share: door.readCourseShare(classId, id), window });
}

/** Null once the work is gone. With no `look` it opens as it does on the web. */
export function resultsAt(
  classId: ClassId,
  assessmentId: AssessmentId,
  look: ResultsLook | null,
  key: string | null,
  door: ResultsDoor = DOOR,
): ResultsShown | null {
  const work = door.readAssessment(classId, assessmentId);
  if (!work) return null;
  const { id, scoring } = work;
  const [isBenchmark, isLevels, isPoints] = [scoring === 'dibels', scoring === 'levels', scoring === 'points'];
  const category = door.readCategories(classId).find(one => one.id === work.categoryId)?.name ?? '';
  const [average, span] = [door.readClassFigure(classId, id), door.readSpan(classId, id)];
  const [standing, completion] = [door.readStanding(classId, id), door.readCompletion(classId, id)];
  const { pick, ...chart } = chartOf(classId, work, look ?? FIRST_LOOK, key, door);
  const below = isLevels || isPoints ? door.readBelow(classId, id) : [];
  return {
    title: titleOf(work),
    about: aboutOf(classId, work, category, door),
    look: look ?? FIRST_LOOK,
    picked: pick?.key ?? null,
    isBenchmark,
    figures: isLevels ? levelFigures(average, span, standing) : isPoints ? pointsFigures(average, span) : [],
    levels: isLevels ? door.readLevelCounts(classId, id) : [],
    lead: isPoints ? scoredLead(standing) : '',
    standing,
    completion: scoring === 'complete' ? completionParts(completion) : [],
    completionWords: completionWords(completion),
    average: { text: average.text || '—', level: average.level },
    trend: isBenchmark ? null : trendShown(door.readTrend(classId, id), category),
    ...chart,
    lists: isBenchmark ? [] : listsShown(door.readStudents(classId, 'lastName'), pick, below, standing.missing),
  };
}
