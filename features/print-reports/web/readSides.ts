import type { DrawnReport, PaperPiece, PaperSize } from '../model/sides.ts';
import { fillSides } from '../model/sides.ts';

const tall = (drawn: Element | null): number => drawn?.getBoundingClientRect().height ?? 0;

function measure(report: Element): DrawnReport {
  const blocks = [...report.querySelectorAll('[data-block]')].map(block => {
    const rows = [...block.querySelectorAll('tbody tr')].map(row => ({
      tall: tall(row),
      isHeading: row.hasAttribute('data-heading'),
    }));
    if (!rows.length) return { around: 0, rows: [{ tall: tall(block), isHeading: false }] };
    return { around: tall(block) - rows.reduce((sum, row) => sum + row.tall, 0), rows };
  });
  return { line: tall(report.querySelector('[data-line]')), blocks };
}

/** What goes on each side, for every report drawn to measure (Sheets.tsx, `ToMeasure`), in their order. The web page runs
 * this, and the Mac runs it in its web view (scripts/teacher-pack/report-page.mjs). */
export const readSides = (page: ParentNode, size: PaperSize): readonly (readonly (readonly PaperPiece[])[])[] =>
  [...page.querySelectorAll('[data-report]')].map(report => fillSides(measure(report), size));
