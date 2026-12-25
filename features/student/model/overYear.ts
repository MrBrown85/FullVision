// The line of the grade over the year: where each day's point goes, from 0 to 100 across and down, and what it says. The
// grades and their words are gradeLine.ts's; this only places them.
import type { GradeDay, GradeLine } from '../../../data-api/gradeLine.ts';
import type { AssessmentId, CompetencyId } from '../../../data-api/ids.ts';
import type { StudentOutlook, StudentPiece } from '../../../data-api/studentPieces.ts';
import { LABELS } from './labels.ts';
import { scoreOf } from './pieces.ts';
import { dayNumbered, numberOfDay, shortDay, shortMonth } from './words.ts';

interface DayPiece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly text: string;
}

export interface YearPoint {
  readonly day: string;
  /** "Oct 4", or "Today". */
  readonly name: string;
  readonly text: string;
  readonly word: string;
  readonly level: number;
  readonly across: number;
  readonly down: number;
  /** The strip of the chart nearest to it, which counts as that day. */
  readonly from: number;
  readonly to: number;
  readonly pieces: readonly DayPiece[];
  /** The competencies that day's work was scored on. */
  readonly competencyIds: readonly CompetencyId[];
  /** "Today: 3.1 Proficient. Quiz 81%", for a screen reader. */
  readonly said: string;
}

interface ScaleLine {
  readonly name: string;
  readonly down: number;
}

interface MonthMark {
  readonly name: string;
  readonly across: number;
}

interface YearAhead {
  readonly down: number;
  readonly words: string;
}

export interface YearChart {
  readonly points: readonly YearPoint[];
  readonly lines: readonly ScaleLine[];
  readonly months: readonly MonthMark[];
  /** Where the grade goes with the missing work in: "If missing work is in: A 88%". */
  readonly ahead: YearAhead | null;
}

/** Of the chart, kept clear at its edges. */
const PAD = { top: 6, bottom: 6, right: 4 };
/** Two lines nearer than this would have names that touch. */
const LEAST_APART = 9;

interface Scale {
  readonly low: number;
  readonly high: number;
}

/** The four levels; or from 50, 30 or 0 percent, whichever holds the lowest grade. */
function scaleOf({ days, isByLevel }: GradeLine, ahead: number | null): Scale {
  if (isByLevel) return { low: 0.75, high: 4.25 };
  const lowest = Math.min(100, ...days.map(({ value }) => value), ahead ?? 100);
  return { low: [50, 30, 0].find(low => low <= lowest - 2) ?? 0, high: 100 };
}

const downOf = ({ low, high }: Scale, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return 100 - (PAD.bottom + share * (100 - PAD.top - PAD.bottom));
};

function linesOf(line: GradeLine, scale: Scale): YearChart['lines'] {
  const all = line.marks
    .filter(({ value }) => line.isByLevel || (value >= scale.low && value < 100))
    .map(({ value, name }) => ({ name, down: downOf(scale, value) }));
  const kept: ScaleLine[] = [];
  for (const one of all) {
    if (Math.abs(one.down - (kept.at(-1)?.down ?? -100)) >= LEAST_APART) kept.push(one);
  }
  return kept;
}

const FIRST_OF_MONTH = '-01';

/** The first of each month after the line begins, but for those too near an edge to be named. */
function monthsOf(first: number, last: number, acrossOf: (day: number) => number): YearChart['months'] {
  const days = Array.from({ length: last - first }, (_, at) => dayNumbered(first + 1 + at));
  return days
    .filter(day => day.endsWith(FIRST_OF_MONTH))
    .map(day => ({ name: shortMonth(day), across: acrossOf(numberOfDay(day)) }))
    .filter(({ across }) => across >= 2 && across <= 94);
}

function pointOf(at: GradeDay, today: string, pieces: readonly StudentPiece[], hasPercent: boolean) {
  const those = pieces.filter(({ id }) => at.pieces.includes(id));
  const shown = those.map(piece => ({ id: piece.id, title: piece.title, text: scoreOf(piece, hasPercent).main }));
  const name = at.day === today ? LABELS.today : shortDay(at.day);
  const work = shown.map(({ title, text }) => `${title} ${text}`).join(', ');
  return {
    day: at.day,
    name,
    text: at.text,
    word: at.word,
    level: at.level,
    pieces: shown,
    competencyIds: [...new Set(those.flatMap(({ competencyIds }) => competencyIds))],
    said: `${name}: ${[at.text, at.word].filter(Boolean).join(' ')}${work && `. ${work}`}`,
  };
}

/** Null with nothing assessed. */
export function chartOf(line: GradeLine, pieces: readonly StudentPiece[], outlook: StudentOutlook): YearChart | null {
  const start = line.days[0];
  if (!start) return null;
  const last = numberOfDay(line.today);
  const first = Math.min(numberOfDay(start.day), last - 1);
  const acrossOf = (day: number) => ((day - first) / (last - first)) * (100 - PAD.right);
  const { withAll } = outlook;
  const scale = scaleOf(line, withAll?.value ?? null);
  const places = line.days.map(({ day }) => acrossOf(numberOfDay(day)));
  const between = (at: number) => ((places[at] ?? 0) + (places[at + 1] ?? 0)) / 2;
  return {
    points: line.days.map((day, at) => ({
      ...pointOf(day, line.today, pieces, outlook.now !== null),
      across: places[at] ?? 0,
      down: downOf(scale, day.value),
      from: at ? between(at - 1) : 0,
      to: at < places.length - 1 ? between(at) : 100,
    })),
    lines: linesOf(line, scale),
    months: monthsOf(first, last, acrossOf),
    ahead: withAll && {
      down: downOf(scale, withAll.value),
      words: `If missing work is in: ${withAll.letter} ${withAll.percent}`,
    },
  };
}
