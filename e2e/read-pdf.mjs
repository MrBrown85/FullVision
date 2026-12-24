// Reads a PDF for a browser test: node e2e/read-pdf.mjs < file.pdf, as JSON. For each page: its paper in points, its words
// with their places, and the colours it is filled with. In a process of its own: Playwright can't load pdf.js.
import { readFileSync } from 'node:fs';
// The worker first: outside a browser, pdf.js looks for it already loaded.
import '../vendor/pdfjs/pdf.worker.min.js';
import { getDocument, OPS } from '../vendor/pdfjs/pdf.min.js';

const pdf = await getDocument({ data: new Uint8Array(readFileSync(0)), verbosity: 0 }).promise;
const pages = [];
for (let at = 1; at <= pdf.numPages; at++) {
  const page = await pdf.getPage(at);
  const { items } = await page.getTextContent();
  const { fnArray, argsArray } = await page.getOperatorList();
  pages.push({
    paper: page.view.slice(2),
    words: items
      .filter(({ str }) => str.trim())
      .map(({ str, width, transform: [, , , , x, y] }) => ({ str, x, y, right: x + width })),
    fills: fnArray.flatMap((op, i) => (op === OPS.setFillRGBColor ? [String(argsArray[i][0])] : [])),
  });
}
// Leaving before a pipe has taken it all would cut it at 64 KB.
process.stdout.write(JSON.stringify(pages), () => process.exit());
