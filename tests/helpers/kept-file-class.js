/** Download All My Data's file, read back. */
import { createRequire } from 'node:module';

export const at = day => `${day}T18:00:00.000Z`;

/* ── The file ── */

export const ExcelJS = createRequire(import.meta.url)('../../vendor/exceljs.min.js');

/** Has a file made, and gives its name, its sheets and what was said as it was. */
export async function fileFrom(makeFile) {
  const said = [];
  const saved = [];
  await makeFile({
    teacher: async () => 'Robin Vale',
    library: async () => ExcelJS,
    say: words => said.push(words),
    save: (file, name) => saved.push([file, name]),
  });
  const [[file, name] = []] = saved;
  return { name, said, sheets: file && (await readBook(file)) };
}

const day = date =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
const wordsIn = value => (value instanceof Date ? day(value) : (value ?? ''));

/** Each sheet, in order: its rows, with the colour behind a cell after its words, and what stays in place. */
export async function readBook(file) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  return book.worksheets.map(sheet => {
    const { name, rowCount, columnCount, autoFilter } = sheet;
    const [{ xSplit = 0, ySplit = 0 }] = sheet.views;
    const cellAt = (row, column) => {
      const { value, fill } = sheet.getCell(row + 1, column + 1);
      const colour = fill?.fgColor?.argb;
      return colour && colour !== 'FFF1F2F5' ? `${wordsIn(value)} #${colour.slice(2)}` : wordsIn(value);
    };
    const across = Array.from({ length: columnCount }, (_, column) => column);
    const rows = Array.from({ length: rowCount }, (_, row) => across.map(column => cellAt(row, column)));
    return { name, stays: [xSplit, ySplit], filter: autoFilter ?? null, rows };
  });
}
