// How the class did, in figures: each a name and what it comes to.
import type { Benchmark } from '../../../data-api/benchmark.ts';
import type { ClassFigure, Span, Standing } from '../../../data-api/results.ts';
import { LABELS } from './labels.ts';

export interface Figure {
  readonly name: string;
  readonly text: string;
  /** After it, and smaller: " · 73%". */
  readonly more: string;
  readonly level: number;
}

const plain = (name: string, text?: string): Figure => ({ name, text: text || '—', more: '', level: 0 });

export const levelFigures = (
  { text, level }: ClassFigure,
  span: Span | null,
  { scored, total }: Standing,
): readonly Figure[] => [
  { ...plain(LABELS.classAverage, text), level },
  plain('Median', span?.median),
  plain('Range', span?.range),
  plain(LABELS.scored, `${scored} of ${total}`),
];

/** "7.3/10 · 73%", or the percent alone where students' totals differ. */
export function pointsFigures({ text, level }: ClassFigure, span: Span | null): readonly Figure[] {
  const [points, percent] = text.split(' · ');
  return [
    { ...plain(LABELS.classAverage, points), more: percent ? ` · ${percent}` : '', level },
    plain('Median', span?.median),
    plain('Lowest', span?.lowest),
    plain('Highest', span?.highest),
  ];
}

/** A reading benchmark's latest window. Accuracy is only there if errors were entered. */
export const readingFigures = ({ latest, total }: Pick<Benchmark, 'latest' | 'total'>): readonly Figure[] => [
  plain('Median Words Correct', latest?.words),
  ...(latest?.accuracy ? [plain('Median Accuracy', latest.accuracy)] : []),
  plain('Tested', `${latest?.tested ?? 0} of ${total}`),
];
