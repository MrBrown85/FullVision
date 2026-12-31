// @ts-check
/* all-my-data-sheets.ts: Download All My Data's workbook, and the making of the file. What goes in a sheet comes from the
   data layer the app is on: `ExSource`, today's in shared/all-my-data.ts and the new one's in data-api/allMyDataRows.ts. */

import { LISTS, SUMMARY } from './all-my-data-lists.ts';
import type { ListKey } from './all-my-data-lists.ts';

/** The app that runs the export does this for it. */
export interface ExportPage {
  teacher(): Promise<string>;
  library(): Promise<ExcelJsLib>;
  /** Shows the words, or takes them away when there are none. */
  say(words: string): void;
  save(file: Blob, name: string): void;
}

/** One class's rows, by sheet, in each sheet's own columns. */
export type ClassRows = Record<ListKey | 'summary', ExValue[][]> & {
  /** Its gradebook. `tab`: the class's name for the sheet. */
  grid: Omit<ExGrid, 'name'> & { tab: string };
};

/** The classes the file is of. */
export interface ExSource {
  /** In the order the app lists them, the archived ones last. */
  classIds(): string[];
  className(cid: string): string;
  /** Brings all of a class. False: some of it is only this device's copy. Throws ClassMissing when there is none. */
  read(cid: string): Promise<boolean>;
  rows(cid: string): ClassRows;
  /** Its students can send work, so there may be photos. */
  takesWork(cid: string): boolean;
  today(cid: string | undefined): string;
}

export class ClassMissing extends Error {
  declare readonly cid: string;
  constructor(cid: string) {
    super('Could not load class ' + cid);
    this.cid = cid;
  }
}

/* An Excel sheet name: 31 characters at most, none of []:*?/\, unique. */
export function sheetName(name: string, taken: Record<string, boolean>) {
  let base = String(name || 'Sheet')
    .replace(/[\[\]\*\?\/\\:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  if (!base) base = 'Sheet';
  let out = base;
  let n = 2;
  while (taken[out.toLowerCase()]) {
    const tail = ' (' + n + ')';
    out = base.slice(0, 31 - tail.length) + tail;
    n++;
  }
  taken[out.toLowerCase()] = true;
  return out;
}

/* Photos of student work never go in this file, and nor do the records of what was sent (Colin, Q22; S8-F2). Where a class
   could hold any, the Contents sheet says so. */
const PHOTOS_NOTE = 'Photos of student work are not in this file.';
const NOTES = [
  'Grades read exactly as FullVision shows them, following each class’s grading style.',
  'Withdrawn students are listed on the Summary sheet. Their records are in Class Settings, under Withdrawn, with Download Records.',
  'Deleted classes are not included.',
];

export interface ExAbout {
  teacher?: string;
  date: string;
  /** A class of it takes work from its students. */
  takesWork: boolean;
  /** The names of the classes that may not be whole. */
  partly: string[];
}

export function sheetsOf(classes: ClassRows[], about: ExAbout): ExSheet[] {
  const taken: Record<string, boolean> = { contents: true, summary: true };
  const grids = classes.map(({ grid: { tab, ...grid } }) => {
    const name = sheetName(tab, taken);
    return {
      name: name,
      grid: Object.assign({ name: name }, grid),
      about: grid.className + ': the gradebook, one row per student and one column per assessment, oldest first.',
    };
  });
  const rowsOf = (key: ListKey | 'summary') => classes.flatMap(each => each[key]);
  const lists = LISTS.map(({ key, ...sheet }) => Object.assign({}, sheet, { rows: rowsOf(key) }));
  const sheets: (ExListSheet | ExGridSheet)[] = [
    Object.assign({}, SUMMARY, { rows: rowsOf('summary') }),
    ...grids,
    ...lists.filter(sheet => sheet.rows.length),
  ];
  const contents = {
    name: 'Contents',
    teacher: about.teacher || 'Teacher',
    date: about.date,
    lines: sheets.map(sheet => [sheet.name, sheet.about]),
    notes: [
      ...NOTES,
      ...(about.takesWork ? [PHOTOS_NOTE] : []),
      // A class that is this device's copy, or had a part that could not be read.
      ...about.partly.map(name => name + ' could not be checked. Its newest changes may be missing.'),
    ],
  };
  return [contents, ...sheets];
}

// The gradebook's soft level colours (teacher/gradebook.css .gb-grid).
const LEVEL_FILL: Record<string, string> = { 1: 'FEE2E2', 2: 'F3ECDA', 3: 'DDE9DE', 4: 'DAEAEE' };
const LEVEL_TEXT: Record<string, string> = { 1: '991B1B', 2: '7A5A1E', 3: '365C3A', 4: '2A5868' };

/* ── The workbook ──────────────────────────────────────────── */

function colLetter(n: number) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function excelDate(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return s || '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fill(hex: string) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } };
}

function headerRow(ws: ExWorksheet, rowNumber: number) {
  const row = ws.getRow(rowNumber);
  row.font = { bold: true };
  row.fill = fill('F1F2F5');
  row.alignment = { vertical: 'middle' };
}

function contentsSheet(wb: ExWorkbook, c: ExContentsSheet) {
  const ws = wb.addWorksheet(c.name);
  ws.columns = [{ width: 24 }, { width: 90 }];
  ws.addRow(['FullVision: All My Data']).font = { bold: true, size: 14 };
  ws.addRow(['Teacher', c.teacher]);
  ws.addRow(['Exported', excelDate(c.date)]).getCell(2).numFmt = 'yyyy-mm-dd';
  ws.addRow([]);
  ws.addRow(['Sheet', 'What It Holds']);
  headerRow(ws, 5);
  c.lines.forEach(function (l) {
    ws.addRow(l).getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });
  ws.addRow([]);
  c.notes.forEach(function (n) {
    ws.addRow(['', n]).getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });
  ws.views = [{ state: 'frozen', ySplit: 5 }];
}

function listSheet(wb: ExWorkbook, s: ExListSheet) {
  const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = s.columns.map(function (c) {
    return { header: c.header, width: c.width };
  });
  headerRow(ws, 1);
  s.rows.forEach(function (r) {
    const row = ws.addRow(
      r.map(function (v, i) {
        return s.columns[i] && s.columns[i].date ? excelDate(v as string) : v;
      }),
    );
    s.columns.forEach(function (c, i) {
      const cell = row.getCell(i + 1);
      if (c.date) cell.numFmt = 'yyyy-mm-dd';
      cell.alignment = { wrapText: !!c.wrap, vertical: 'top' };
    });
  });
  ws.autoFilter = 'A1:' + colLetter(s.columns.length) + '1';
}

function gridSheet(wb: ExWorkbook, s: ExGridSheet) {
  const g = s.grid;
  const n = g.header.length;
  const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 3 }] });
  ws.columns = g.header.map(function (h, i) {
    return { width: i === 0 ? 24 : i === 1 ? 16 : Math.max(12, Math.min(28, String(h).length + 2)) };
  });
  const dates = ws.addRow(
    g.dates.map(function (d, i) {
      return i < 2 ? d : excelDate(d);
    }),
  );
  dates.font = { color: { argb: 'FF5B616B' } };
  for (let i = 3; i <= n; i++) dates.getCell(i).numFmt = 'yyyy-mm-dd';
  ws.addRow(g.categories).font = { color: { argb: 'FF5B616B' } };
  const head = ws.addRow(g.header);
  headerRow(ws, 3);
  head.alignment = { wrapText: true, vertical: 'bottom' };
  g.rows.forEach(function (r) {
    const row = ws.addRow(r.cells);
    r.levels.forEach(function (lv, i) {
      if (!lv || !LEVEL_FILL[lv]) return;
      const cell = row.getCell(i + 1);
      cell.fill = fill(LEVEL_FILL[lv]);
      cell.font = { color: { argb: 'FF' + LEVEL_TEXT[lv] } };
    });
  });
  if (g.average.length) {
    const avg = ws.addRow(g.average);
    avg.font = { bold: true };
    avg.border = { top: { style: 'thin', color: { argb: 'FFC3C7CE' } } };
  }
  ws.autoFilter = 'A3:' + colLetter(n) + '3';
}

export function workbook(sheets: ExSheet[], ExcelJS: { Workbook: new () => ExWorkbook }): ExWorkbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'FullVision';
  wb.created = new Date();
  sheets.forEach(function (s) {
    if (s.lines) contentsSheet(wb, s);
    else if (s.grid) gridSheet(wb, s);
    else listSheet(wb, s);
  });
  return wb;
}

/* ── The button ── */

function fileName(name: string, date: string) {
  const safe = String(name)
    .replace(/[\/\\:*?"<>|]+/g, ' ')
    .trim();
  return 'FullVision – ' + safe + ' – ' + date + '.xlsx';
}

const _state = { isRunning: false };

/** Makes the file. It touches no page: `page` does that part. */
export async function makeExport(page: ExportPage, source: ExSource) {
  if (_state.isRunning) return;
  _state.isRunning = true;
  const cids = source.classIds();
  const partly: string[] = [];
  try {
    page.say('Loading classes…');
    const lib = await page.library();
    for (const [i, cid] of cids.entries()) {
      page.say('Loading class ' + (i + 1) + ' of ' + cids.length + '…');
      if (!(await source.read(cid))) partly.push(source.className(cid));
    }
    const teacher = await page.teacher();
    page.say('Building the file…');
    // The day where the classes are: in the evening in BC it is already tomorrow in UTC.
    const date = source.today(cids[0]);
    const takesWork = cids.some(cid => source.takesWork(cid));
    const sheets = sheetsOf(
      cids.map(cid => source.rows(cid)),
      { teacher, date, takesWork, partly },
    );
    const buf = await workbook(sheets, lib).xlsx.writeBuffer();
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    page.save(new Blob([buf], { type }), fileName(teacher, date));
    page.say('');
  } catch (e) {
    console.warn('Download All My Data failed:', e);
    page.say(
      e instanceof ClassMissing
        ? source.className(e.cid) + ' could not be loaded, so no file was made. Check your connection and try again.'
        : 'The file could not be made. Please try again.',
    );
    setTimeout(() => page.say(''), 4000);
  } finally {
    _state.isRunning = false;
  }
}
