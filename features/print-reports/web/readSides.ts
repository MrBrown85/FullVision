import type { DrawnBlock, DrawnReport, DrawnStudent, PaperPiece, PaperSize } from '../model/sides.ts';
import { fillSides } from '../model/sides.ts';

const tall = (drawn: Element | null | undefined): number => drawn?.getBoundingClientRect().height ?? 0;

/** A part, or a card. What can go on another side is marked `data-cut` (its rows), and what prints only under the last of
 * them `data-under`. One with neither stays whole. */
function readBlock(block: Element): DrawnBlock {
  const cuts = [...block.querySelectorAll('[data-cut]')];
  const whole = tall(block);
  if (!cuts.length) return { around: 0, rows: [{ tall: whole, isHeading: false }], ...footOf(block) };
  const heading = tall(cuts.find(row => row.hasAttribute('data-heading')));
  const rows = cuts.map(row => ({
    tall: tall(row),
    isHeading: row.hasAttribute('data-heading'),
    ...(row.hasAttribute('data-again') && { again: heading }),
  }));
  const under = tall(block.querySelector('[data-under]'));
  return {
    around: whole - under - rows.reduce((sum, row) => sum + row.tall, 0),
    rows,
    ...(under && { under }),
    ...(block.hasAttribute('data-halves') && { isHalves: true }),
    ...footOf(block),
  };
}

const footOf = (block: Element) => (block.hasAttribute('data-foot') ? { isAtFoot: true } : {});

/** How tall every report drawn to measure came out (Sheets.tsx, `ToMeasure`), in their order. */
export const readTalls = (page: ParentNode): readonly DrawnReport[] =>
  [...page.querySelectorAll('[data-report]')].map(readReport);

const readReport = (report: Element): DrawnReport => ({
  line: tall(report.querySelector('[data-line]')),
  blocks: [...report.querySelectorAll('[data-block]')].map(readBlock),
});

/** What goes on each side of each of them. The Mac runs this in its web view (scripts/teacher-pack/report-page.mjs). */
export const readSides = (page: ParentNode, size: PaperSize): readonly (readonly (readonly PaperPiece[])[])[] =>
  readTalls(page).map(report => fillSides(report, size));

/** A rubric's type, in pixels, from the size it prints at down to the smallest that can be read. */
const RUBRIC_SIZES = [9, 8.5, 8, 7.5];

/** The largest type at which no word of the card is wider than its cell. */
function fitWords(card: HTMLElement): number {
  const boxes = [...card.querySelectorAll('[data-words]')];
  for (const size of RUBRIC_SIZES) {
    card.style.setProperty('--rubric-type', `${size}px`);
    if (!boxes.some(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)) return size;
  }
  return RUBRIC_SIZES.at(-1) ?? 0;
}

export interface ReadStudent {
  readonly drawn: DrawnStudent;
  /** The type of each card's rubric. */
  readonly types: readonly number[];
}

/** One student's report, drawn whole to be measured (ReportSheets.tsx, `ReportToMeasure`). */
export function readStudent(report: HTMLElement): ReadStudent {
  const cards = [...report.querySelectorAll<HTMLElement>('[data-card]')];
  const types = cards.map(fitWords);
  return {
    types,
    drawn: {
      ...readReport(report),
      head: tall(report.querySelector('[data-page-head]')),
      cards: cards.map(readBlock),
    },
  };
}
