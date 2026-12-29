// What one student's level in a competency rests on: the scores behind it, what each level means, and how it compares
// from one kind of work to another. The observations on it are studentNotes.ts's.
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { entriesOn, levelOf } from './competencyLevels.ts';
import type { AssessmentId, ClassId, CompetencyId, LinkedTagId, RowId, StudentId } from './ids.ts';
import { toAssessmentId, toRowId } from './ids.ts';
import './layer.ts';
import {
  averageLevels,
  describeCalcMethod,
  evidenceChange,
  getSectionProficiency,
  levelBarPercent,
  roundLevel,
  samePieceDateOrder,
  sectionCountedEvidence,
} from '../shared/calc.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { assessmentTypeLabel, assessmentTypeOf, formatScoreLevel } from '../shared/constants.ts';
import { getSections, getTagById } from '../shared/data-learning-map.ts';
import { formatDate } from '../shared/data-utilities.ts';
import '../shared/rubric-draft.ts'; // CompetencyWording finds a teacher's own wording by it
import { pieceOf } from './piece.ts';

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

/** The first line of the learning map in a competency, as the data layer keeps it. Null when it has none. */
function lineOf(classId: ClassId, id: CompetencyId): Fields | null {
  const section = listOf(getSections(classId)).find(each => fieldsOf(each)['id'] === id);
  const line = fieldsOf(listOf(fieldsOf(section)['tags'])[0]);
  return line['id'] ? line : null;
}

function scoreOf(classId: ClassId, entry: Fields): EvidenceScore {
  const { assessmentId, criterionName, level, score, mod, date } = entry;
  const piece = assessmentId ? pieceOf(classId, toAssessmentId(assessmentId)) : null;
  const given = numberOf(level);
  return {
    assessmentId: piece && toAssessmentId(assessmentId),
    title: piece ? textOf(piece['title']) : 'Unknown',
    criterion: textOf(criterionName),
    score: given ? formatScoreLevel(given, mod) : textOf(score) || '—',
    value: numberOf(score) ?? 0,
    level: roundLevel(given ?? numberOf(score) ?? 0),
    date: textOf(date).slice(0, 10),
    day: textOf(formatDate(textOf(date))),
  };
}

function newestFirst(classId: ClassId, entries: readonly Fields[]): readonly Fields[] {
  const day = (entry: Fields) => textOf(entry['date']).slice(0, 10);
  return [...entries].sort(
    (a, b) =>
      day(b).localeCompare(day(a)) || samePieceDateOrder(classId, textOf(b['assessmentId']), textOf(a['assessmentId'])),
  );
}

function byTypeOf(classId: ClassId, entries: readonly Fields[]): readonly TypeAverage[] {
  const typeOf = ({ assessmentId }: Fields) =>
    textOf(assessmentTypeOf(assessmentId ? pieceOf(classId, toAssessmentId(assessmentId)) : null));
  return [...new Set(entries.map(typeOf))]
    .flatMap(type => {
      const those = entries.filter(entry => typeOf(entry) === type);
      const average = averageLevels(handBack(those));
      if (average === null) return [];
      return {
        name: textOf(assessmentTypeLabel(type)),
        count: those.length,
        average: levelOf(classId, average),
        fill: levelBarPercent(classId, average),
      };
    })
    .sort((a, b) => b.average.value - a.average.value);
}

function runOf(classId: ClassId, studentId: StudentId, id: CompetencyId): LevelRun | null {
  const change = evidenceChange(sectionCountedEvidence(classId, studentId, id));
  return change && { first: change.first, last: change.last, isSame: change.same, count: change.count };
}

export const readCompetencyScores = kept(
  (classId: ClassId, studentId: StudentId, id: CompetencyId): CompetencyScores => {
    const line = lineOf(classId, id);
    const entries = line ? entriesOn(classId, studentId, textOf(line['id'])) : [];
    const level = getSectionProficiency(classId, studentId, id);
    const words = level > 0 ? CompetencyWording.lines(line, Math.max(1, Math.min(4, roundLevel(level)))) : null;
    return {
      mapLineId: line && toRowId(line['id']),
      method: describeCalcMethod(classId),
      canDo: words?.descriptor ?? '',
      next: words?.next ?? '',
      awaitsWording: CompetencyWording.lines(line, 3)?.ready === false,
      scores: newestFirst(classId, entries).map(entry => scoreOf(classId, entry)),
      run: runOf(classId, studentId, id),
      byType: byTypeOf(classId, entries),
    };
  },
);

/** Asks for the curriculum bank's wording, which is large and comes only when it is wanted. The reads say it once it is
 * here. Without the internet it doesn't come: ask again the next time. */
export function askForWording(): void {
  CompetencyWording.loadBank().then(isHere => isHere && noteChoice(), noteChoice);
}

/** What each of the four levels means in this competency, '' for none. */
export function meaningsOf(classId: ClassId, id: CompetencyId): Readonly<Record<number, string>> {
  const line = lineOf(classId, id);
  return Object.fromEntries([1, 2, 3, 4].map(level => [level, CompetencyWording.lines(line, level)?.descriptor ?? '']));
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

/** Null once the competency is gone. */
export function readLevelMeaning(classId: ClassId, tagId: LinkedTagId, level: number): LevelMeaning | null {
  const tag = fieldsOf(getTagById(classId, tagId));
  const { descriptor, iCans, next, ready } = fieldsOf(CompetencyWording.lines(tag, level));
  if (!tag['id']) return null;
  const title = textOf(tag['label']) || textOf(tag['code']);
  const says = { title, words: textOf(descriptor), means: listOf(iCans).map(textOf), next: textOf(next) };
  return { ...says, isAll: ready === true };
}
