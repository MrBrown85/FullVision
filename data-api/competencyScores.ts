// What one student's level in a competency rests on: the scores behind it, what each level means, and how it compares
// from one kind of work to another.
import type { Evidence } from '../layer/grades/evidence.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { mean } from '../layer/grades/numbers.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { levelRun } from '../layer/grades/over-time.ts';
import { barOf, methodText, stepText } from '../layer/grades/words.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { assessmentTypeLabel, assessmentTypeOf } from '../shared/constants.ts';
import { formatDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { levelIn } from './competencyLevels.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId, RowId } from './ids.ts';
import { toLinkedTagId, toRowId } from './ids.ts';
import { loadWording, tagOf } from './levelWording.ts';
import { readLevelWords } from './levelWords.ts';
import { layer } from './parts.ts';
import { rubricOf } from './rubricOf.ts';

export { readLevelMeaning } from './levelWording.ts';

export interface EvidenceScore {
  /** Null when its assessment is gone. */
  readonly assessmentId: AssessmentId | null;
  readonly title: string;
  /** The rubric's criterion it was given on, '' for none. */
  readonly criterion: string;
  /** "3−". */
  readonly score: string;
  /** The score itself, to place it on a chart, never to show. */
  readonly value: number;
  readonly level: number;
  /** "2026-10-16", and "Oct 16, 2026". '' when undated. */
  readonly date: string;
  readonly day: string;
}

interface TypeAverage {
  readonly name: string;
  readonly count: number;
  readonly average: CompetencyLevel;
  /** How full its bar is, in percent. */
  readonly fill: number;
}

/** The levels from the first to the last of the scores that count toward the grade, as whole levels, 1 to 4. */
interface LevelRun {
  readonly first: number;
  readonly last: number;
  /** Every one between is the same level too. */
  readonly isSame: boolean;
  readonly count: number;
}

export interface CompetencyScores {
  /** The line of the learning map an observation on it is linked to. Null with no wording. */
  readonly mapLineId: RowId | null;
  /** "Average of all scores". */
  readonly method: string;
  /** What the student can do at their level, and what the next asks for. '' for none. */
  readonly canDo: string;
  readonly next: string;
  /** Better words for these, and for the four levels, haven't come: `askForWording`. */
  readonly awaitsWording: boolean;
  /** The newest first; on one day, the piece made later first. */
  readonly scores: readonly EvidenceScore[];
  /** Null with fewer than two. */
  readonly run: LevelRun | null;
  /** The average on each kind of work, highest first. */
  readonly byType: readonly TypeAverage[];
}

/** What one level means in a competency, read at once. */
export interface LevelMeaning {
  readonly title: string;
  readonly words: string;
  readonly means: readonly string[];
  readonly next: string;
  /** None of the bank's words are still to come. */
  readonly isAll: boolean;
}

function scoreOf(classId: ClassId, { piece, row, value }: Evidence): EvidenceScore {
  const rows = row ? rubricOf(classId, piece.id)?.rows : [];
  return {
    assessmentId: piece.id,
    title: layer().work.read(classId, piece.id)?.title ?? '',
    criterion: rows?.find(({ id }) => id === toRowId(row))?.name ?? '',
    score: stepText(value),
    value,
    level: levelRead(value),
    date: piece.date,
    day: formatDate(piece.date),
  };
}

/** On one day, the piece made later first. The rows of one piece stay in its order. */
function newestFirst({ of }: Grades, scores: readonly Evidence[]): readonly Evidence[] {
  const made = new Map(of.work.map(({ id }, at) => [id, at]));
  const placeOf = ({ piece }: Evidence): number => made.get(piece.id) ?? 0;
  return [...scores].sort(
    (one, other) => other.piece.date.localeCompare(one.piece.date) || placeOf(other) - placeOf(one),
  );
}

function byTypeOf(classId: ClassId, { of }: Grades, scores: readonly Evidence[]): CompetencyScores['byType'] {
  const typeOf = (id: AssessmentId): string =>
    assessmentTypeOf({ evidenceType: layer().work.read(classId, id)?.kind ?? '' });
  return [...new Set(scores.map(({ piece }) => typeOf(piece.id)))]
    .map(type => {
      const those = scores.filter(({ piece }) => typeOf(piece.id) === type);
      const average = mean(those.map(({ value }) => value)) ?? 0;
      return {
        name: assessmentTypeLabel(type),
        count: those.length,
        average: levelIn(of, average),
        fill: Math.min(100, barOf(of, average)),
      };
    })
    .sort((one, other) => other.average.value - one.average.value);
}

export const readCompetencyScores = kept(
  (classId: ClassId, studentId: StudentId, id: CompetencyId): CompetencyScores => {
    const grades = classGrades(classId);
    const tag = tagOf(classId, toLinkedTagId(id));
    const scores = grades?.evidence(studentId, id) ?? [];
    const level = grades?.competency(studentId, id) ?? 0;
    const words = level > 0 ? readLevelWords(classId, id)[Math.max(1, levelRead(level)) - 1] : null;
    return {
      mapLineId: tag && toRowId(id),
      method: grades ? methodText(grades.of) : '',
      canDo: words?.words ?? '',
      next: words?.next ?? '',
      awaitsWording: CompetencyWording.lines(tag, 3)?.ready === false,
      scores: grades ? newestFirst(grades, scores).map(each => scoreOf(classId, each)) : [],
      run: grades && levelRun(grades, studentId, id),
      byType: grades ? byTypeOf(classId, grades, scores) : [],
    };
  },
);

/** Asks for the curriculum bank's wording, which is large and comes only when it is wanted. */
export const askForWording = (): void => void loadWording().catch(reportError);

/** What each of the four levels means in this competency, '' for none. */
export const meaningsOf = (classId: ClassId, id: CompetencyId): Readonly<Record<number, string>> =>
  Object.fromEntries(readLevelWords(classId, id).map(({ level, words }) => [level, words]));
