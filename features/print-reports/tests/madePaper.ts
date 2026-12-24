// A made-up class of 27, as plain blocks: one long comment, one rubric taller than half a side, one report of three
// sides (four on Letter), and 24 ordinary ones, no two the same length. No grade is worked out: every mark is a word written here.
import type { DrawnReport, PaperBlock, PaperPiece, PaperReport, PaperRow } from '../model/sides.ts';

const NAMES = `Ada Fenwick, Bram Okafor, Cleo Marchetti, Dev Lindqvist, Esme Tran, Finn Abara, Gia Holloway, Hugo Sato,
  Isla Verma, Jude Castellan, Kira Nystrom, Leo Bamford, Maya Iyer, Nico Strand, Opal Reyes, Pax Delacroix, Quin Harrow,
  Rosa Lund, Seth Mbeki, Tess Yamada, Umar Quill, Vera Joss, Wren Alcott, Xavi Moreau, Yara Penn, Zane Birch, Abe Corso`
  .split(',')
  .map(name => name.trim());

const SAID = [
  'asks good questions and listens to the answers.',
  'explains each step of an investigation in plain words.',
  'would do well to check a graph’s scale before reading it.',
  'works kindly with every partner, and shares the equipment fairly.',
  'is ready to plan a fair test with less help next term.',
];
const TASKS = ['Density Lab', 'Cells Quiz', 'Water Cycle Poster', 'Light and Lenses: What We Saw and Why It Happened'];
const MARKS = ['Emerging', 'Developing', 'Proficient', 'Extending'];
const of = (list: readonly string[], i: number): string => list[i % list.length] ?? '';

const words = (title: string, text: string): PaperBlock => ({ title, text, heads: [], rows: [] });
const row = (...cells: string[]): PaperRow => ({ isHeading: cells.length === 1, cells });

export function comment(first: string, seed: number, sentences: number): PaperBlock {
  const said = Array.from({ length: sentences }, (_, i) => `${first} ${of(SAID, seed + i)}`);
  return words('Comment', said.join(' '));
}

const work = (seed: number, count: number): PaperBlock => ({
  title: 'Assessments',
  text: '',
  heads: ['Assessment', 'Day', 'Mark'],
  rows: Array.from({ length: count }, (_, i) => [
    ...(i % 9 ? [] : [row(`Unit ${i / 9 + 1}`)]),
    row(`${i + 1}. ${of(TASKS, seed + i)}`, `Day ${i * 3 + 1}`, of(MARKS, seed * i)),
  ]).flat(),
});

const RUBRIC: PaperBlock = {
  title: 'Rubric',
  text: '',
  heads: ['Criterion', ...MARKS],
  rows: ['Question', 'Plan', 'Safety', 'Data', 'Graph', 'Reasons', 'Next Test', 'Report'].map(name =>
    row(name, ...MARKS.map(mark => `${mark}: the ${name.toLowerCase()} is there, and a reader can follow most of it.`)),
  ),
};

export const MADE_CLASS: readonly PaperReport[] = NAMES.map((name, i) => {
  const first = of(name.split(' '), 0);
  const about = words(name, 'Science 8, Block A. Report 1, to the end of November.');
  if (i === 4) return { name, blocks: [about, comment(first, i, 22), work(i, 12)] };
  if (i === 11) return { name, blocks: [about, comment(first, i, 4), RUBRIC, work(i, 14)] };
  if (i === 17) return { name, blocks: [about, comment(first, i, 6), work(i, 84), words('Next Steps', of(SAID, i))] };
  return { name, blocks: [about, comment(first, i, 3 + (i % 5)), work(i, 8 + i), words('Next Steps', of(SAID, i))] };
});

/** Everything a side has on it, in order, without its spaces: what a PDF's page has to say. */
export function wordsOn({ name, blocks }: PaperReport, pieces: readonly PaperPiece[], side: number): string {
  const said = pieces.flatMap(({ block, from, to }) => {
    const { title, text, heads, rows } = blocks[block] ?? words('', '');
    return [title, from ? '(continued)' : '', text, ...heads, ...rows.slice(from, to).flatMap(({ cells }) => cells)];
  });
  return [side && pieces.length ? `${name} (continued)` : '', ...said].join('').replace(/\s/g, '');
}

/** A report's sides in short: "0 1 2[0-20] / 2[20-31] 3" is a front and a back. */
export const inShort = (blocks: readonly PaperBlock[], sides: readonly (readonly PaperPiece[])[]): string =>
  sides
    .map(side =>
      side
        .map(({ block, from, to }) => (blocks[block]?.rows.length ? `${block}[${from}-${to}]` : `${block}`))
        .join(' '),
    )
    .join(' / ');

/** Every height in a report, to the hundredth of a pixel: the line that names the student, then for each block what is
 * around its rows, and each row. */
export const tallsOf = ({ line, blocks }: DrawnReport): number[][] =>
  [[line], ...blocks.map(({ around, rows }) => [around, ...rows.map(row => row.tall)])].map(talls =>
    talls.map(tall => Math.round(tall * 100) / 100),
  );

/** Browsers round to different parts of a pixel. A wrapped line is 17. */
const ALLOWED = 0.5;

/** Where two readings of one report differ: "block 2: 22 39, not 22 22". Block 0 is the line that names the student. */
export const tallsApart = (now: readonly number[][], kept: readonly number[][]): string[] =>
  Array.from({ length: Math.max(now.length, kept.length) }, (_, i) => [now[i] ?? [], kept[i] ?? []] as const).flatMap(
    ([a, b], i) =>
      a.length === b.length && a.every((tall, row) => Math.abs(tall - (b[row] ?? 0)) <= ALLOWED)
        ? []
        : [`block ${i}: ${a.join(' ')}, not ${b.join(' ')}`],
  );
