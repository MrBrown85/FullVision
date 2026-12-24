// The Competencies tab: how many are assessed, the strongest and the next to work on, and a row for each competency. The
// levels and the class's method are shared/calc.ts's; this puts them in order and in words.
import { kept } from '../../../data-api/changes.ts';
import type { CompetencyLevel, CompetencyStanding } from '../../../data-api/competencyLevels.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';
import { ranked } from './strongest.ts';
import { counted } from './words.ts';

export type CompetencySort = 'map' | 'lowest';

export const SORTS: readonly { readonly id: CompetencySort; readonly name: string }[] = [
  { id: 'map', name: 'Curriculum Order' },
  { id: 'lowest', name: 'Lowest First' },
];

/** "2.8 Proficient", on a tint of its level, 0 for none. '' while it isn't known. */
export interface LevelShown {
  readonly text: string;
  readonly level: number;
}

interface CompetencyFact {
  readonly name: string;
  readonly value: string;
  /** Under it, '' for none. */
  readonly note: string;
}

/** Where the first scores started: how far along, 0 to 1, and how many gaps between cells come before it. */
interface ScaleStart {
  readonly across: number;
  readonly gaps: number;
}

/** The 1 to 4 scale: how full each of its four cells is, in percent, in the colour of `level`. */
export interface LevelScale {
  readonly level: number;
  readonly cells: readonly number[];
  readonly start: ScaleStart | null;
}

export interface CompetencyRow {
  readonly id: CompetencyId;
  readonly name: string;
  readonly wording: string;
  /** One with no wording has nothing in it to open. */
  readonly canOpen: boolean;
  readonly isOverridden: boolean;
  readonly badge: LevelShown;
  /** "Proficient". '' in a Letter class, and for none. */
  readonly word: string;
  readonly scale: LevelScale;
  readonly way: 'up' | 'down' | 'steady' | 'unknown';
  /** "↑ Up from 2.5", and both figures with the weeks they cover, '' for none. */
  readonly moved: string;
  readonly movedTip: string;
  /** "3 scores · 2 observations". */
  readonly evidence: string;
  /** What it shows once open. */
  readonly facts: readonly CompetencyFact[];
}

interface RowGroup {
  /** The folder's, '' for a list with no headings. */
  readonly name: string;
  readonly note: string;
  /** Null for the competencies in no folder. */
  readonly badge: LevelShown | null;
  readonly rows: readonly CompetencyRow[];
}

/** "Strongest", and the one that is. */
interface CompetencyPick {
  readonly label: string;
  readonly name: string;
  readonly badge: LevelShown;
}

export interface CompetenciesTab {
  /** "19 of 27", and "Competencies Assessed" after it. '' while it isn't known. */
  readonly assessed: string;
  readonly assessedWords: string;
  /** The strongest and the next to work on, those there are. */
  readonly picks: readonly CompetencyPick[];
  readonly method: string;
  readonly groups: readonly RowGroup[];
  /** The class has none. */
  readonly isEmpty: boolean;
}

export const badgeOf = ({ text, word, level }: CompetencyLevel): LevelShown => ({
  text: word ? `${text} ${word}` : text,
  level,
});

const CELLS = [0, 1, 2, 3];
const within = (value: number, most: number) => Math.max(0, Math.min(most, value));

function scaleOf({ now, moved }: CompetencyStanding): LevelScale {
  const from = within(moved?.from.value ?? 0, 4);
  return {
    level: Math.min(4, now.level),
    cells: CELLS.map(cell => within(now.value - cell, 1) * 100),
    start: from ? { across: from / 4, gaps: within(Math.ceil(from) - 1, 3) } : null,
  };
}

/** By the level as the class shows it: 2.96 and 3.04 both read 3.0, so that is no change. */
export function movedOf({ moved }: Pick<CompetencyStanding, 'moved'>, none: (words: string) => string) {
  if (!moved) return { way: 'unknown' as const, moved: none(LABELS.tooFew), movedTip: '' };
  const { from, to } = moved;
  const movedTip = `First four weeks ${from.text}, last four weeks ${to.text}`;
  if (from.text === to.text) return { way: 'steady' as const, moved: `Steady at ${to.text}`, movedTip };
  return to.value > from.value
    ? { way: 'up' as const, moved: `↑ Up from ${from.text}`, movedTip }
    : { way: 'down' as const, moved: `↓ Down from ${from.text}`, movedTip };
}

function evidenceOf({ scores, observations }: CompetencyStanding): string {
  const counts = [scores && counted(scores, 'score'), observations && counted(observations, 'observation')];
  return counts.filter(Boolean).join(' · ');
}

function latestOf({ latest }: CompetencyStanding): string {
  if (!latest) return '';
  return `${latest.score}${latest.title && ` on ${latest.title}`}${latest.day && `, ${latest.day}`}`;
}

function factsOf(one: CompetencyStanding, method: string, none: (words: string) => string): readonly CompetencyFact[] {
  const { now, moved, isOverridden } = one;
  const level = now.word ? `${now.text} · ${now.word}` : now.text;
  const facts = [
    {
      name: LABELS.level,
      value: now.value > 0 ? level : none('Not yet assessed'),
      note: `${method} · ${counted(one.scores, 'score')}`,
    },
    { name: LABELS.latest, value: latestOf(one) || none('No scores yet'), note: '' },
    moved
      ? {
          name: LABELS.sinceStart,
          value: `${moved.from.text} → ${moved.to.text}`,
          note: 'The first four weeks to the last four',
        }
      : { name: LABELS.sinceStart, value: none(LABELS.tooFew), note: 'Needs scores at least two weeks apart' },
    isOverridden
      ? { name: LABELS.override, value: 'Set by you', note: 'The calculated level is set aside' }
      : { name: LABELS.override, value: none('None'), note: 'The level is calculated' },
  ];
  return facts.filter(({ value }) => value);
}

function rowOf(one: CompetencyStanding, method: string, none: (words: string) => string): CompetencyRow {
  const { id, name, wording, hasWording, isOverridden, now } = one;
  return {
    id,
    name,
    wording,
    canOpen: hasWording,
    isOverridden,
    badge: now.value > 0 ? badgeOf(now) : { text: none(LABELS.notYet), level: 0 },
    word: now.word,
    scale: scaleOf(one),
    ...movedOf(one, none),
    evidence: evidenceOf(one) || none('No evidence yet'),
    facts: factsOf(one, method, none),
  };
}

/** The first of each, as the Overview ranks them. */
function picksOf(all: readonly CompetencyStanding[]): CompetenciesTab['picks'] {
  const { strongest, next } = ranked(all);
  const pick = (label: string, [one]: readonly CompetencyStanding[]) =>
    one ? [{ label, name: one.name, badge: badgeOf(one.now) }] : [];
  return [...pick(LABELS.strongest, strongest), ...pick(LABELS.focusOnNext, next)];
}

/** Lowest first, those not assessed yet last; in the class's order on a tie. */
const lowestFirst = (all: readonly CompetencyStanding[]) =>
  [...all].sort((a, b) => (a.now.value || Infinity) - (b.now.value || Infinity) || 0);

const UNNAMED = { name: '', note: '', badge: null };

/** `whole`: '' unless the class is known to be whole. Until then nothing says there is none: it may only not have come. */
export const readCompetenciesTab = kept(
  (classId: ClassId, studentId: StudentId, sort: CompetencySort, whole: 'whole' | ''): CompetenciesTab => {
    const { method, competencies, folders, loose } = readCompetencyStandings(classId, studentId);
    const none = (words: string) => (whole ? words : '');
    const row = (one: CompetencyStanding) => rowOf(one, method, none);
    const rows = competencies.map(row);
    const those = (ids: readonly CompetencyId[]) => rows.filter(({ id }) => ids.includes(id));
    const folded = [
      ...folders.map(({ name, note, now, competencies: ids }) => ({
        name,
        note,
        badge: badgeOf(now),
        rows: those(ids),
      })),
      ...(loose.length ? [{ ...UNNAMED, name: LABELS.otherCompetencies, rows: those(loose) }] : []),
    ];
    const listed = sort === 'lowest' ? lowestFirst(competencies).map(row) : rows;
    const assessed = competencies.filter(({ now }) => now.value > 0).length;
    return {
      assessed: assessed || whole ? `${assessed} of ${competencies.length}` : '',
      assessedWords: `${competencies.length === 1 ? 'Competency' : 'Competencies'} Assessed`,
      picks: picksOf(competencies),
      method,
      groups: sort === 'map' && folders.length ? folded : [{ ...UNNAMED, rows: listed }],
      isEmpty: Boolean(whole) && !competencies.length,
    };
  },
);
