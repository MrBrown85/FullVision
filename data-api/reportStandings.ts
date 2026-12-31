// Where a student's competencies stood before the report, what changed, and the work each rests on: of the report's own
// grades (reportCard.ts). Every figure, average and word is layer/grades'.
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import { hasPoints } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { mean } from '../layer/grades/numbers.ts';
import type { Basis } from '../layer/grades/overall.ts';
import { overallForStudents } from '../layer/grades/overall.ts';
import { biggestChange, isInTerm, levelsByWork, reportBefore, startAndNow } from '../layer/grades/over-time.ts';
import { percentOf } from '../layer/grades/scale.ts';
import {
  classWord,
  figure,
  forStudents,
  NONE,
  percentChangeText,
  percentText,
  stepName,
  wordOf as anyWordOf,
} from '../layer/grades/words.ts';
import type { AssessmentId, CompetencyId, StudentId } from './ids.ts';

/** What was said before this report, as the class prints a level. */
export interface Earlier {
  /** "Developing", "Developing · 62%" or "62%". '' for none. */
  readonly before: string;
  /** `before` as its word alone. A Letter class prints it only with its Proficiency Word on. */
  readonly beforeWord: string;
  /** "↑ Up", "↓ Down", "Same", "+5%", or "—" with nothing to compare. */
  readonly change: string;
}

/** Progress in One Area measures from the last report, or, for a competency it had no level for, the start of the term. */
interface AreaEarlier {
  readonly title: string;
  readonly before: string;
  readonly change: string;
  readonly isSinceReport: boolean;
}

/** A competency's own mark on one piece: where its standards disagree on the piece, the highest of theirs. */
interface CompetencyMark {
  readonly id: AssessmentId;
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
  /** "Proficient": a Letter class's Proficiency Word. '' in any other. */
  readonly word: string;
}

/** The competency a report follows when the teacher has picked none. */
export interface ReportFocus {
  readonly id: CompetencyId;
  /** It changed most. When none changed it is only the lowest now. */
  readonly isBiggestChange: boolean;
}

/** What a competency has that a folder hasn't. */
export interface CompetencyWork {
  /** The work it rests on, oldest first. */
  readonly marks: readonly CompetencyMark[];
  /** Those with a mark, the best first, and of two alike the newest. */
  readonly bestFirst: readonly AssessmentId[];
  readonly area: AreaEarlier;
}

/** One student's grades as their report has them. */
export interface Reported {
  readonly grades: Grades;
  readonly student: StudentId;
  /** Null in a class with no terms. */
  readonly report: number | null;
  /** What a report of theirs prints for the letter. */
  readonly basisOf: (report: number) => Basis;
}

interface Before extends Earlier, CompetencyWork {}

export interface Standings {
  /** "Report 1", or "Start of Term" on the year's first report. */
  readonly beforeTitle: string;
  readonly overall: Earlier;
  /** Null when no competency has a level. */
  readonly focus: ReportFocus | null;
  readonly of: (competency: CompetencyId) => Before;
  /** A folder's competencies together. */
  readonly together: (competencies: readonly CompetencyId[], now: number) => Earlier;
}

const START_OF_TERM = 'Start of Term';

const DAY = 86_400_000;

/** The oldest first. Of two on one day, the one made first. */
const byDay = ({ of }: Grades) => {
  const order = new Map(of.work.map(({ id }, at) => [id, at]));
  return (one: Piece, other: Piece): number =>
    one.date.localeCompare(other.date) || (order.get(one.id) ?? 0) - (order.get(other.id) ?? 0);
};

/** The level a term's work starts from: its first weeks together, or with too little work its first piece. Work in a 0%
    category is left out, as it is from Now. 0 for none. */
function startOf({ grades, student, report }: Reported, competency: CompetencyId): number {
  const term = grades.of.terms.find(({ number }) => number === report);
  const order = byDay(grades);
  const scores = grades
    .countedEvidence(student, competency)
    .filter(({ piece }) => !term || isInTerm(piece, term))
    .sort((one, other) => order(one.piece, other.piece));
  const dated = scores.filter(({ piece }) => piece.date);
  const run = startAndNow(dated.map(({ piece, value }) => ({ day: Date.parse(piece.date) / DAY, value })));
  const first = scores.filter(({ piece }) => piece === scores[0]?.piece);
  return run ? run.start : (mean(first.map(({ value }) => value)) ?? 0);
}

/** What it counts as in its category: points as they were earned, a level as the class reads one. */
const percentOn = ({ grades, student }: Reported, piece: Piece, value: number): number =>
  (hasPoints(piece) ? grades.percentOf(student, [piece]) : null) ?? percentOf(value, grades.of.scale);

/** The competency's mark on each piece. */
function marked(of: Reported, competency: CompetencyId) {
  const { grades, student } = of;
  return levelsByWork(grades, student, competency)
    .flatMap(({ work, value }) => {
      const piece = grades.work.find(({ id }) => id === work);
      return piece && value > 0 ? [{ piece, value, percent: percentOn(of, piece, value) }] : [];
    })
    .sort((one, other) => byDay(grades)(one.piece, other.piece));
}

function marksOf(of: Reported, competency: CompetencyId): Before['marks'] {
  const { style } = of.grades.of;
  const isLetter = style === 'letter';
  return marked(of, competency).map(({ piece, value, percent }) => ({
    id: piece.id,
    score: isLetter ? figure(value) : stepName(value),
    outOf: isLetter ? '4' : '',
    percent: style === 'proficiency' ? '' : percentText(percent),
    word: isLetter ? anyWordOf(value) : '',
  }));
}

/** Its pieces by the mark each has on the competency. */
function bestOf(of: Reported, competency: CompetencyId): readonly AssessmentId[] {
  const hasPercent = of.grades.of.style !== 'proficiency';
  const order = byDay(of.grades);
  return marked(of, competency)
    .sort(
      (one, other) =>
        (hasPercent ? other.percent - one.percent : 0) || other.value - one.value || order(other.piece, one.piece),
    )
    .map(({ piece }) => piece.id);
}

/** A level as its word alone, in any class. '' with none. */
export const wordOf = ({ of }: Grades, level: number): string =>
  of.style === 'letter' ? anyWordOf(level) : classWord(of, level);

/** As the class prints a level. '' with none. */
export const levelFor = ({ of }: Grades, level: number): string => (level > 0 ? forStudents.level(of, level) : '');

const earlierOf = (grades: Grades, before: number, now: number): Earlier => ({
  before: levelFor(grades, before),
  beforeWord: wordOf(grades, before),
  change: forStudents.change(grades.of, before, now),
});

/** The course percent as a report tells it. Null for none, and where the report holds it back with IE or No Letter Grade: a
    change beside it would give it away. */
const percentTold = (grades: Grades, { student, basisOf }: Reported, report: number | null): number | null =>
  report !== null && basisOf(report) !== 'grade' ? null : grades.course(student).percent;

/** The report before this one, as it stood. Null when there was none, or the student had no level. */
function lastReport(of: Reported) {
  const { grades, student, report, basisOf } = of;
  const term = reportBefore(grades.of, report);
  if (!term) return null;
  const then = grades.as({ until: term.ends });
  if (!grades.of.competencies.some(({ id }) => then.competency(student, id) > 0)) return null;
  return {
    name: `Report ${term.number}`,
    levelOf: (competency: CompetencyId) => then.competency(student, competency),
    overall: then.overall(student),
    course: overallForStudents(then, student, basisOf(term.number)).text,
    percent: percentTold(then, of, term.number),
  };
}

/** Of a Letter or a Both class: the course grade beside the last report's. */
function courseEarlier(of: Reported, last: ReturnType<typeof lastReport>): Earlier {
  const { grades, student, report } = of;
  if (!last) return { before: '', beforeWord: '', change: NONE };
  const change =
    grades.of.style === 'both'
      ? forStudents.change(grades.of, last.overall, grades.overall(student))
      : percentChangeText(last.percent, percentTold(grades, of, report));
  return { before: last.course, beforeWord: last.course, change };
}

/** In the order the report lists them: folder by folder, then those in none. */
export const inOrder = ({ of: { folders, competencies } }: Grades): readonly CompetencyId[] =>
  [...folders.map(({ id }) => id), null].flatMap(folder =>
    competencies.filter(each => each.folder === folder).map(({ id }) => id),
  );

/** Of two that changed alike, the first the report lists. `fromOf`: the level its change is measured from. */
function focusOf({ grades, student }: Reported, fromOf: (id: CompetencyId) => number): ReportFocus | null {
  const rows = inOrder(grades)
    .map(id => ({ id, before: fromOf(id), now: grades.competency(student, id) }))
    .filter(({ now }) => now > 0);
  const found = biggestChange(rows);
  return found && { id: found.row.id, isBiggestChange: found.hasMoved };
}

export function standingsOf(of: Reported): Standings {
  const { grades, student } = of;
  const last = lastReport(of);
  const starts = new Map(grades.of.competencies.map(({ id }) => [id, startOf(of, id)]));
  const startFor = (id: CompetencyId): number => starts.get(id) ?? 0;
  const beforeOf = (id: CompetencyId): number => (last ? last.levelOf(id) : startFor(id));
  const isSinceReport = (id: CompetencyId): boolean => last !== null && beforeOf(id) > 0;
  const fromOf = (id: CompetencyId): number => (isSinceReport(id) ? beforeOf(id) : startFor(id));
  const beforeTitle = last?.name ?? START_OF_TERM;
  return {
    beforeTitle,
    of(id) {
      const now = grades.competency(student, id);
      return {
        ...earlierOf(grades, beforeOf(id), now),
        marks: marksOf(of, id),
        bestFirst: bestOf(of, id),
        area: {
          title: isSinceReport(id) ? beforeTitle : START_OF_TERM,
          before: forStudents.level(grades.of, fromOf(id)),
          change: forStudents.change(grades.of, fromOf(id), now),
          isSinceReport: isSinceReport(id),
        },
      };
    },
    // The plain mean, as the folder's level now is: how its courses count is for the overall alone.
    together: (ids, now) => earlierOf(grades, mean(ids.map(beforeOf).filter(level => level > 0)) ?? 0, now),
    focus: focusOf(of, fromOf),
    overall:
      grades.of.style === 'proficiency'
        ? earlierOf(grades, grades.rollUp(beforeOf), grades.overall(student))
        : courseEarlier(of, last),
  };
}

/** The student's work that has a level, the best first or the lowest first: by the percent printed, or in a Proficiency
    class by level, and of two alike the newest. The order says nothing of the figures behind it. */
export function rankedWork(of: Reported, first: 'best' | 'lowest'): readonly AssessmentId[] {
  const { grades, student } = of;
  const hasPercent = grades.of.style !== 'proficiency';
  const order = byDay(grades);
  const ranked = grades.work.flatMap(piece => {
    const cell = cellOf(grades, student, piece);
    const level = cell.kind === 'points' ? cell.level : cell.kind === 'level' ? cell.value : 0;
    if (!(level > 0)) return [];
    return [{ piece, level, percent: cell.kind === 'level' ? cell.percent : percentOn(of, piece, level) }];
  });
  return ranked
    .sort((x, y) => {
      const [a, b] = first === 'best' ? [y, x] : [x, y];
      const byPercent = a.percent - b.percent;
      return (hasPercent ? byPercent : 0) || a.level - b.level || byPercent || order(y.piece, x.piece);
    })
    .map(({ piece }) => piece.id);
}
