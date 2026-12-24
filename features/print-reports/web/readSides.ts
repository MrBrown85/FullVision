import type { DrawnReport, PaperPiece, PaperSize } from '../model/sides.ts';
import { fillSides } from '../model/sides.ts';

const tall = (drawn: Element | null): number => drawn?.getBoundingClientRect().height ?? 0;

/** How tall every report drawn to measure came out (Sheets.tsx, `ToMeasure`), in their order. */
export const readTalls = (page: ParentNode): readonly DrawnReport[] =>
  [...page.querySelectorAll('[data-report]')].map(report => ({
    line: tall(report.querySelector('[data-line]')),
    blocks: [...report.querySelectorAll('[data-block]')].map(block => {
      const rows = [...block.querySelectorAll('tbody tr')].map(row => ({
        tall: tall(row),
        isHeading: row.hasAttribute('data-heading'),
      }));
      if (!rows.length) return { around: 0, rows: [{ tall: tall(block), isHeading: false }] };
      return { around: tall(block) - rows.reduce((sum, row) => sum + row.tall, 0), rows };
    }),
  }));

/** What goes on each side of each of them. The Mac runs this in its web view (scripts/teacher-pack/report-page.mjs), and a
 * web page can run it as it is. None does yet: the sheets have no screen. */
export const readSides = (page: ParentNode, size: PaperSize): readonly (readonly (readonly PaperPiece[])[])[] =>
  readTalls(page).map(report => fillSides(report, size));
