// Strongest Now and Next Focus: the competencies that stand highest and lowest, and the best and lowest work in them.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportWork } from '../../../data-api/reportCard.ts';
import type { CompetencyChoices } from './choices.ts';
import type { StandingOf } from './competencies.ts';
import { standingsShown, workUnder } from './competencies.ts';
import { monthDay } from './dates.ts';

export interface Fact {
  /** "Strongest now:" */
  readonly title: string;
  readonly words: string;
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

/** The one at the end and those that print the same as it, three at most, so what is said of one is true of them all. */
function tied(card: ReportCard, rows: readonly StandingOf[], end: 'highest' | 'lowest'): readonly StandingOf[] {
  const ranked = [...rows].sort((a, b) => (b.ranksBy ?? 0) - (a.ranksBy ?? 0));
  if (end === 'lowest') ranked.reverse();
  return (card.gradingStyle === 'letter' ? ranked : rows).filter(({ now }) => now === ranked[0]?.now).slice(0, 3);
}

const inWords = (names: readonly string[]): string =>
  names.length > 2 ? `${names.slice(0, -1).join(', ')}, and ${names.at(-1) ?? ''}` : names.join(' and ');

/** Two pieces at most, that print the one mark. */
function namedWork(card: ReportCard, ids: readonly AssessmentId[], end: 'best' | 'lowest') {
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
  const reads = (row?: StandingOf) => (card.gradingStyle === 'letter' ? row?.now : row?.word);
  const differ = reads(highest[0]) !== reads(lowest[0]);
  const isOff = ({ id }: StandingOf) => [...choices.leftOff, ...choices.foldersLeftOff].some(off => off === id);
  /** None when any competency it names is left off. */
  const lineOf = (title: string, named: readonly StandingOf[], work: string): readonly Fact[] =>
    named.some(isOff)
      ? []
      : [{ title, words: `${inWords(named.map(({ name }) => name))} ${named[0]?.now ?? ''}.${work}` }];
  const best = workWords(card, workUnder(highest), 'best');
  // Lowest work is only what ranks and prints below the best work named. The two lines are of different competencies, so
  // all that is left under the lowest can be better work.
  const figureOf = (piece?: ReportWork) => piece && (piece.percent || markText(card, piece));
  const last = Math.max(...best.pieces.map(({ id }) => card.bestFirst.indexOf(id)));
  const others = workUnder(lowest).filter(id => {
    const piece = card.work.find(each => each.id === id);
    return (
      !best.pieces.length ||
      (piece && card.bestFirst.indexOf(id) > last && figureOf(piece) !== figureOf(best.pieces[0]))
    );
  });
  return [
    ...(differ || card.gradingStyle === 'letter' ? lineOf('Strongest now:', highest, best.words) : []),
    ...(differ ? lineOf('Next focus:', lowest, workWords(card, others, 'lowest').words) : []),
  ];
}
