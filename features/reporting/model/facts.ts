// What a fact in a box is made of, and the ones that stand for a skill. Every level is worded by the door.
import type { Competency } from '../../../data-api/commentEngine.ts';
import { levelText } from '../../../data-api/commentFacts.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { ClassLineKind } from './classLines.ts';
import type { Desk } from './desk.ts';
import type { HabitSwitch } from './habits.ts';
import type { Line, Sheet } from './lines.ts';
import { factKeysOf } from './parts.ts';
import type { SayThis } from './say.ts';

export interface FactChip {
  readonly text: string;
  readonly look: 'plain' | 'up' | 'said';
}

export interface Fact {
  readonly id: string;
  readonly name: string;
  readonly tip: string;
  /** Words under its name. */
  readonly quote: string;
  readonly chips: readonly FactChip[];
  /** How full its bar is, from 0 to 1. Null for none. */
  readonly bar: number | null;
  readonly value: string;
  readonly say: SayThis | null;
  readonly sayName: 'Say This' | 'Name This One' | 'Quote This';
  /** The bank has no sentence for it, so the teacher may write one. */
  readonly isWanting: boolean;
  readonly lines: readonly Line[];
  readonly habit: { readonly key: string; readonly rating: number; readonly isIn: HabitSwitch } | null;
  readonly classLine: ClassLineKind | null;
}

/** A box's own part of it. */
export interface BoxParts {
  /** Its main fact, said while it is closed too. */
  readonly head: string;
  readonly facts: readonly Fact[];
  /** The piece Open in Grader opens, and whether it has a Note for the Report. */
  readonly piece?: { readonly id: AssessmentId; readonly hasNote: boolean } | null;
  /** How many more there are than show. */
  readonly more?: number;
}

export const PLAIN_FACT: Omit<Fact, 'id' | 'name'> = {
  tip: '',
  quote: '',
  chips: [],
  bar: null,
  value: '',
  say: null,
  sayName: 'Say This',
  isWanting: false,
  lines: [],
  habit: null,
  classLine: null,
};

/** Each line under the fact it names: the first of these it was filled with. */
export function linesFor(
  mine: readonly Line[],
  { desk }: Sheet,
  keys: readonly string[],
): readonly (readonly Line[])[] {
  const placeOf = ({ at }: Line) => {
    const row = desk.rows[at];
    const named = row && factKeysOf(row).find(key => keys.includes(key));
    return named ? keys.indexOf(named) : -1;
  };
  return keys.map((_, i) => mine.filter(line => placeOf(line) === i));
}

const barOf = (level: number): number => Math.max(0, Math.min(1, level / 4));
const pieces = ({ scores: { length } }: Competency): string => `${length} ${length === 1 ? 'piece' : 'pieces'}`;

/** Against the student's level at the end of the last report. Under 0.05 of a level is no change. */
export function sinceReport({ place, facts }: Desk, skill: Competency): string {
  if (!facts.lastReport) return '';
  const was = skill.since && skill.start > 0 ? skill.start : 0;
  if (!was) return 'New Since the Report';
  if (Math.abs(skill.level - was) < 0.05) return '';
  return `${skill.level > was ? 'Up' : 'Down'} From ${levelText(place.classId, was)}`;
}

export function skillFact(sheet: Sheet, skill: Competency, box: 'strength' | 'next', lines: readonly Line[]): Fact {
  const { desk } = sheet;
  const change = box === 'strength' ? sinceReport(desk, skill) : '';
  return {
    ...PLAIN_FACT,
    id: `comp:${skill.id}`,
    name: skill.name,
    chips: [...(change ? [{ text: change, look: 'up' } as const] : []), { text: pieces(skill), look: 'plain' }],
    bar: barOf(skill.level),
    value: levelText(desk.place.classId, skill.level),
    say: lines.length ? null : { box, fact: `comp:${skill.id}` },
    lines,
  };
}

/** "Significance · 3.4" */
export const skillHead = ({ place }: Desk, skill: Competency | undefined): string =>
  skill ? `${skill.name} · ${levelText(place.classId, skill.level)}` : '';

/** The skill the first of these sentences names. One can rest on others beside it: "where his marks are highest". */
export function skillSaid({ rows, facts }: Desk, mine: readonly Line[]): Competency | undefined {
  const named = mine.flatMap(({ at }) => {
    const row = rows[at];
    const key = row && factKeysOf(row).find(each => each.startsWith('comp:'));
    return facts.comps.find(({ id }) => key === `comp:${id}`) ?? [];
  });
  return named[0];
}
