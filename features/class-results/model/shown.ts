// The panel whole, for a screen in another engine (the Mac's): what the web's panel says, in its words and its order.
import type { Assessment } from '../../../data-api/assessments.ts';
import { printName, readAssessment, readCategories } from '../../../data-api/assessments.ts';
import { readBenchmark } from '../../../data-api/benchmark.ts';
import type { WorkCopy } from '../../../data-api/copies.ts';
import type { Shown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readObservationsOn } from '../../../data-api/observations.ts';
import { readResultRows } from '../../../data-api/resultRows.ts';
import type { LevelCount, Standing } from '../../../data-api/results.ts';
import {
  readBelow,
  readClassFigure,
  readCompletion,
  readCourseShare,
  readFeedback,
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
import { levelFigures, pointsFigures, readingFigures } from './figures.ts';
import type { NamesFolded } from './folds.ts';
import { completeFold, feedbackFold } from './folds.ts';
import { subtitle, titleOf } from './heading.ts';
import type { Named, StudentsListed } from './lists.ts';
import { followUps, listed, readingLists, undone } from './lists.ts';
import type { ResultsLook } from './look.ts';
import { FIRST_LOOK, rowsBy } from './look.ts';
import type { ClassLine } from './others.ts';
import { classLines } from './others.ts';
import type { Pick } from './picks.ts';
import { picked, readingPicks, rowPicks, spreadPicks } from './picks.ts';
import type { ReadingShown } from './reading.ts';
import { readingShown } from './reading.ts';
import type { Seen } from './seen.ts';
import { seen } from './seen.ts';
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
  readFeedback,
  readLevelCounts,
  readObservationsOn,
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
  /** `printName`. */
  readonly prints: string;
  readonly look: ResultsLook;
  /** The part of a chart that is picked, while it holds anyone. */
  readonly picked: string | null;
  readonly figures: readonly Figure[];
  /** The bar of levels under them, for work in levels and a reading benchmark. */
  readonly levels: readonly LevelCount[];
  /** "25 of 27 Scored", before how many are Missing, Excused and Late. '' where a figure says so. */
  readonly lead: string;
  /** Null where the figures say it all. */
  readonly standing: Standing | null;
  /** Complete/Incomplete work: its ring, and the average in the middle. */
  readonly completion: readonly CompletionPart[];
  readonly completionWords: string;
  readonly average: Shown;
  readonly others: readonly ClassLine[];
  readonly trend: TrendShown | null;
  readonly rows: RowsShown | null;
  readonly spread: SpreadShown | null;
  readonly reading: ReadingShown | null;
  readonly lists: readonly StudentsListed[];
  /** Feedback Written, or who is Complete. */
  readonly names: NamesFolded | null;
  readonly seen: Seen | null;
}

/** A piece of work, and what is asked of it. */
interface Asked {
  readonly classId: ClassId;
  readonly work: Assessment;
  readonly look: ResultsLook;
  readonly key: string | null;
  readonly named: Named;
  readonly door: ResultsDoor;
}

/** What depends on the kind of work. */
type Body = Omit<ResultsShown, 'title' | 'about' | 'prints' | 'look' | 'average' | 'others' | 'trend' | 'seen'>;

const EMPTY: Body = {
  picked: null,
  figures: [],
  levels: [],
  lead: '',
  standing: null,
  completion: [],
  completionWords: '',
  rows: null,
  spread: null,
  reading: null,
  lists: [],
  names: null,
};

/** Work that is scored: the students to follow up with, and how many have a comment. */
function scoredBody({ classId, work: { id }, named, door }: Asked, pick: Pick | null) {
  const standing = door.readStanding(classId, id);
  return {
    ...EMPTY,
    picked: pick?.key ?? null,
    standing,
    lists: listed(followUps(pick, door.readBelow(classId, id), standing.missing), named),
    names: feedbackFold(door.readFeedback(classId, id), named),
  };
}

function levelsBody(asked: Asked): Body {
  const { classId, work, look, key, door } = asked;
  const { id } = work;
  const [rubric, competency] = [
    door.readResultRows(classId, id, 'rubric'),
    door.readResultRows(classId, id, 'competency'),
  ];
  const { by, rows, hasBoth } = rowsBy(look, rubric, competency);
  const body = scoredBody(asked, picked(rowPicks(by, rows), key));
  return {
    ...body,
    figures: levelFigures(door.readClassFigure(classId, id), door.readSpan(classId, id), body.standing),
    levels: door.readLevelCounts(classId, id),
    rows: rowsShown(by, rows, hasBoth),
  };
}

function pointsBody(asked: Asked): Body {
  const { classId, work, look, key, named, door } = asked;
  const spread = door.readScoreSpread(classId, work.id);
  const body = scoredBody(asked, spread && picked(spreadPicks(spread), key));
  return {
    ...body,
    figures: pointsFigures(door.readClassFigure(classId, work.id), door.readSpan(classId, work.id)),
    lead: scoredLead(body.standing),
    spread: spread && spreadShown(spread, look.chart, one => named.get(one)?.name ?? ''),
  };
}

function completeBody({ classId, work, named, door }: Asked): Body {
  const completion = door.readCompletion(classId, work.id);
  return {
    ...EMPTY,
    completion: completionParts(completion),
    completionWords: completionWords(completion),
    lists: listed(undone(completion), named),
    names: completeFold(completion, named),
  };
}

function readingBody({ classId, work, key, named, door }: Asked): Body {
  const benchmark = door.readBenchmark(classId, work.id);
  const pick = picked(readingPicks(benchmark.windows), key);
  const levels = benchmark.latest?.levels ?? [];
  return {
    ...EMPTY,
    picked: pick?.key ?? null,
    figures: readingFigures(benchmark),
    levels: levels.map(({ level, name, readers }) => ({ level, name, students: readers.map(one => one.studentId) })),
    reading: readingShown(benchmark),
    lists: listed(readingLists(benchmark, pick), named),
  };
}

const BODIES = {
  levels: levelsBody,
  points: pointsBody,
  complete: completeBody,
  dibels: readingBody,
} as const satisfies Record<Assessment['scoring'], (asked: Asked) => Body>;

/** Null once the work is gone. With no `look` it opens as it does on the web. `copies` are the same work in other
    classes, once they are found (data-api/copies.ts). */
export function resultsAt(
  classId: ClassId,
  assessmentId: AssessmentId,
  look: ResultsLook | null,
  key: string | null,
  copies: readonly WorkCopy[],
  door: ResultsDoor = DOOR,
): ResultsShown | null {
  const work = door.readAssessment(classId, assessmentId);
  if (!work) return null;
  const { id, scoring, categoryId } = work;
  const isBenchmark = scoring === 'dibels';
  const category = door.readCategories(classId).find(one => one.id === categoryId)?.name ?? '';
  const window = isBenchmark ? (door.readBenchmark(classId, id).latest?.name ?? null) : null;
  const { text, level } = door.readClassFigure(classId, id);
  const named: Named = new Map(door.readStudents(classId, 'lastName').map(student => [student.id, student]));
  const own = { classId, assessmentId, className: '' };
  return {
    title: titleOf(work),
    prints: printName(work.scoring),
    about: subtitle({ assessment: work, category, share: door.readCourseShare(classId, id), window }),
    look: look ?? FIRST_LOOK,
    average: { text: text || '—', level },
    others: isBenchmark ? [] : classLines(own, copies, copy => door.readClassFigure(copy.classId, copy.assessmentId)),
    trend: isBenchmark ? null : trendShown(door.readTrend(classId, id), category),
    ...BODIES[scoring]({ classId, work, look: look ?? FIRST_LOOK, key, named, door }),
    seen: seen(door.readObservationsOn(classId, id), named),
  };
}
