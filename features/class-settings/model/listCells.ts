// The rows of a class list saved as CSV, or as text with tabs. Nothing here keeps or sends what is in the file.

export interface FileRow {
  /** Its row number in the spreadsheet, 1 for the first. */
  readonly line: number;
  readonly cells: readonly string[];
}

/** A spreadsheet's own file, by its name or by what is in it. It has to be saved as CSV first. */
export const isSpreadsheet = (fileName: string, text = ''): boolean =>
  /\.(xlsx|xlsm|xls|ods|numbers)$/i.test(fileName) || text.startsWith('PK\u0003\u0004') || text.includes('\u0000');

/** Commas or tabs, whichever the first line has more of; "quoted, cells", with "" for a quote inside one. A blank row is
    left out, and still counts in the row numbers. */
export function rowsIn(file: string): readonly FileRow[] {
  const text = file.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] ?? '';
  const between = first.split('\t').length > first.split(',').length ? '\t' : ',';
  const rows: string[][] = [];
  let [row, cell, isQuoted]: [string[], string, boolean] = [[], '', false];
  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let at = 0; at < text.length; at++) {
    const [mark = '', next = ''] = text.slice(at, at + 2);
    if (isQuoted && mark === '"' && next === '"') {
      cell += mark;
      at++;
    } else if (isQuoted) {
      if (mark === '"') isQuoted = false;
      else cell += mark;
    } else if (mark === '"' && !cell.trim()) [cell, isQuoted] = ['', true];
    else if (mark === between) endCell();
    else if (mark === '\n' || (mark === '\r' && next !== '\n')) endRow();
    else if (mark !== '\r') cell += mark;
  }
  if (cell || row.length) endRow();
  return rows.map((cells, index) => ({ line: index + 1, cells })).filter(({ cells }) => cells.some(Boolean));
}
