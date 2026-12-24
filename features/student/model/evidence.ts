// What an open competency has in it: what the student can do now and what comes next, where it shows best, and each score
// and observation behind it, the newest first.
import { kept } from '../../../data-api/changes.ts';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf, isPrivate, readClassObservations } from '../../../data-api/classObservations.ts';
import type { CompetencyScores, EvidenceScore } from '../../../data-api/competencyScores.ts';
import { readCompetencyScores } from '../../../data-api/competencyScores.ts';
import type { AssessmentId, ClassId, CompetencyId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { LevelByHand } from '../../../data-api/setLevel.ts';
import { readLevelByHand } from '../../../data-api/setLevel.ts';
import { counted } from './counted.ts';
import { longDay } from './days.ts';
import { LABELS } from './labels.ts';
import { typeName } from './noteTypes.ts';

interface ScoreLine {
  readonly kind: 'score';
  readonly key: string;
  readonly assessmentId: AssessmentId | null;
  readonly score: string;
  readonly level: number;
  /** "Lab 3 · Analysis". */
  readonly title: string;
  readonly day: string;
}

interface NoteLine {
  readonly kind: 'note';
  readonly key: string;
  readonly id: ObservationId;
  readonly type: ObservationType | null;
  readonly typeName: string;
  readonly isPrivate: boolean;
  /** Its words wait for Show. */
  readonly isCovered: boolean;
  /** The first line, and all of it. '' while it is covered. */
  readonly first: string;
  readonly text: string;
  readonly day: string;
}

interface TypeBar {
  readonly name: string;
  readonly count: number;
  readonly text: string;
  readonly level: number;
  readonly fill: number;
  /** "Test: 3.0 across 2 scores". */
  readonly said: string;
}

export interface CompetencyInside {
  readonly mapLineId: CompetencyScores['mapLineId'];
  /** "Now · Proficient:" and what that means. '' for none. */
  readonly nowLabel: string;
  readonly canDo: string;
  readonly next: string;
  readonly awaitsWording: boolean;
  /** Where It Shows: none unless the scores come from two kinds of work. */
  readonly byType: readonly TypeBar[];
  /** "Competency level: Most recent score. Overridden to Extending: reason." Only the teacher sees this. */
  readonly explained: string;
  readonly evidence: readonly (ScoreLine | NoteLine)[];
  readonly byHand: LevelByHand;
}

function scoreLine(score: EvidenceScore, at: number): ScoreLine {
  const { assessmentId, title, criterion, level, day } = score;
  return {
    kind: 'score',
    key: `score|${at}|${assessmentId ?? ''}`,
    assessmentId,
    score: score.score,
    level,
    title: criterion ? `${title} · ${criterion}` : title,
    day,
  };
}

function noteLine(note: ClassObservation, uncovered: ReadonlySet<string>): NoteLine {
  const { key, isCovered, text } = coverOf(note, uncovered);
  return {
    kind: 'note',
    key,
    id: note.id,
    type: note.type,
    typeName: note.type ? typeName(note.type) : '',
    isPrivate: isPrivate(note),
    isCovered,
    first: text.split('\n')[0]?.trim() ?? '',
    text,
    day: longDay(note.day),
  };
}

/** Both are newest first already. On one day the observations come first: they carry a time. */
const merged = (lines: readonly { readonly date: string; readonly line: ScoreLine | NoteLine }[]) =>
  // Sorting keeps the order of those on one day.
  [...lines].sort((a, b) => b.date.localeCompare(a.date)).map(({ line }) => line);

function explain(method: string, { set, choices }: LevelByHand): string {
  const worked = `Competency level: ${method || 'Most recent score'}.`;
  if (!set) return worked;
  const name = choices.find(({ level }) => level === set.level)?.name ?? '';
  return `${worked} Overridden to ${name}: ${set.reason}.`;
}

const barsOf = (byType: CompetencyScores['byType']): readonly TypeBar[] =>
  byType.length < 2
    ? []
    : byType.map(({ name, count, average, fill }) => ({
        name,
        count,
        text: average.text,
        level: average.level,
        fill,
        said: `${name}: ${average.text} across ${counted(count, 'score')}`,
      }));

/** `now`: "Proficient", the student's level in the class's words. `uncovered`: the private notes showing, by key. */
export const readCompetencyInside = kept(
  (classId: ClassId, studentId: StudentId, id: CompetencyId, now: string, ...uncovered: string[]): CompetencyInside => {
    const scores = readCompetencyScores(classId, studentId, id);
    const byHand = readLevelByHand(classId, studentId, id);
    const shown = new Set(uncovered);
    const notes = readClassObservations(classId).filter(
      note => note.studentId === studentId && note.mapLineId === scores.mapLineId && scores.mapLineId,
    );
    return {
      mapLineId: scores.mapLineId,
      nowLabel: now ? `${LABELS.now} · ${now}:` : `${LABELS.now}:`,
      canDo: scores.canDo,
      next: scores.next,
      awaitsWording: scores.awaitsWording,
      byType: barsOf(scores.byType),
      explained: explain(scores.method, byHand),
      evidence: merged([
        ...notes.map(note => ({ line: noteLine(note, shown), date: note.day })),
        ...scores.scores.map((score, at) => ({ line: scoreLine(score, at), date: score.date })),
      ]),
      byHand,
    };
  },
);
