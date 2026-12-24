// Strongest Now and Next Focus: the competencies that stand highest and lowest, and the best and lowest work in them.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportWork } from '../../../data-api/reportCard.ts';
import type { CompetencyChoices } from './choices.ts';
import type { Standing } from './competencies.ts';
import { standingsShown, workUnder } from './competencies.ts';
import { monthDay } from './dates.ts';

export interface Fact {
  /** "Strongest now:" */
  readonly title: string;
  readonly words: string;
  /** Whose line it is. It goes when any of them is left off. */
  readonly rows: readonly Standing[];
}

/** One piece's whole mark in a line of words: "Proficient +", "Proficient + · 83%", "17 / 20" or, in a Letter class, "83%". */
export function markText(
  { gradingStyle }: ReportCard,
  { score, outOf, percent }: Omit<ReportWork, 'id'> | Mark,
): string {
  if (gradingStyle === 'letter') return percent;
  return [[score, outOf].filter(Boolean).join(' / '), percent].filter(Boolean).join(' · ');
}
type Mark = Pick<ReportWork, 'score' | 'outOf' | 'percent'>;

/** Those that print the same as the one at the end, three at most: by the figure in a Letter class, else as they print. */
function tied(card: ReportCard, rows: readonly Standing[], end: 'highest' | 'lowest'): readonly Standing[] {
  const ranked = [...rows].sort((a, b) => (b.sortsBy ?? 0) - (a.sortsBy ?? 0));
  if (end === 'lowest') ranked.reverse();
  const isLetter = card.gradingStyle === 'letter';
  const isSame = (row: Standing) => (isLetter ? row.now === ranked[0]?.now : row.sortsBy === ranked[0]?.sortsBy);
  return (isLetter ? ranked : rows).filter(isSame).slice(0, 3);
}

const inWords = (names: readonly string[]): string =>
  names.length > 2 ? `${names.slice(0, -1).join(', ')}, and ${names.at(-1) ?? ''}` : names.join(' and ');

/** Two pieces at most, that print the one mark. */
export function namedWork(card: ReportCard, ids: readonly AssessmentId[], end: 'best' | 'lowest') {
  const ordered = (end === 'best' ? card.bestFirst : card.lowestFirst).flatMap(id =>
    ids.includes(id) ? (card.work.find(piece => piece.id === id) ?? []) : [],
  );
  const mark = ordered[0] ? markText(card, ordered[0]) : '';
  return { mark, pieces: ordered.filter(piece => markText(card, piece) === mark).slice(0, 2) };
}

function workWords(card: ReportCard, ids: readonly AssessmentId[], end: 'best' | 'lowest') {
  const { mark, pieces } = namedWork(card, ids, end);
  if (!pieces.length) return { words: '', pieces };
  const named = pieces.map(({ title, day }) => (day ? `${title} (${monthDay(day)})` : title)).join(' and ');
  return { words: ` ${end === 'best' ? 'Best' : 'Lowest'} work: ${named}, ${mark}.`, pieces };
}

/** Both lines, only when the two print as different words. A Letter class always has the first. */
export function facts(card: ReportCard, choices: CompetencyChoices): readonly Fact[] {
  const rows = standingsShown(card, choices).filter(({ sortsBy }) => sortsBy !== null);
  if (!choices.lines || !rows.length) return [];
  const [highest, lowest] = [tied(card, rows, 'highest'), tied(card, rows, 'lowest')];
  const differ = rows.length > 1 && !lowest.some(row => highest.includes(row));
  const lineOf = (title: string, named: readonly Standing[], work: string): Fact => ({
    title,
    words: `${inWords(named.map(({ name }) => name))} ${named[0]?.now ?? ''}.${work}`,
    rows: named,
  });
  const best = workWords(card, workUnder(highest), 'best');
  // A piece named as best is not named again as lowest: a rubric can put one at both ends.
  const others = workUnder(lowest).filter(id => !best.pieces.some(piece => piece.id === id));
  const isOff = ({ rows: named }: Fact) =>
    named.some(({ id }) => [...choices.leftOff, ...choices.foldersLeftOff].some(off => off === id));
  return [
    ...(differ || card.gradingStyle === 'letter' ? [lineOf('Strongest now:', highest, best.words)] : []),
    ...(differ ? [lineOf('Next focus:', lowest, workWords(card, others, 'lowest').words)] : []),
  ].filter(fact => !isOff(fact));
}
