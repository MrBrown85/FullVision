/**
 * The made-up classes of tests/fixtures/old-answers/all-my-data.json in the data layer of today, and Download All My Data's
 * file read back. Each class is told as kept-quiz-class.js has one, with what else is kept about its students.
 */
import { createRequire } from 'node:module';
import { idOf, putToday } from './kept-quiz-class.js';

const byKey = rows => Object.fromEntries(rows);
export const at = day => `${day}T18:00:00.000Z`;

/* ── The classes ── */

function writeNotes(told) {
  const scores = _cache.scores[told.id];
  for (const { student, work, comment, note, lines = {}, beyond = {} } of told.marks) {
    const mine = scores[student].filter(({ assessmentId }) => assessmentId === work);
    if (comment || note) Object.assign(mine[0], { note: comment, reportNote: note });
    for (const entry of mine)
      Object.assign(entry, { critNote: lines[entry.tagId] ?? '', critBeyond: beyond[entry.tagId] ?? '' });
  }
}

function writeWork(told) {
  const pieces = _cache.assessments[told.id];
  for (const { id, category = null, rubric = null } of told.work)
    Object.assign(
      pieces.find(piece => piece.id === id),
      { categoryId: category, rubricId: rubric },
    );
  _cache.categories[told.id] = (told.categories ?? []).map(([id, name, weight]) => ({ id, name, weight }));
  _cache.rubrics[told.id] = (told.rubrics ?? []).map(({ id, name, rows }) => ({
    ...{ id, name },
    criteria: rows.map(([row, title, tagIds], displayOrder) => ({ id: row, name: title, tagIds, displayOrder })),
  }));
}

const observationOf = ({ words, type, day, work, competency, context }, index) => ({
  ...{ id: `o${index}`, text: words, sentiment: type, date: day, created: at(day), context: context ?? null },
  ...(competency && { competencyId: competency }),
  ...(work && { assignmentContext: { assessmentId: work } }),
});

function writePeople(told) {
  const { observations = [], reports = [], progress = [], withdrawn = [] } = told;
  const grouped = (rows, make) =>
    byKey(
      told.students
        .map(([student]) => [student, make(rows.filter(row => row.student === student))])
        .filter(([, r]) => r),
    );
  const bySection = (rows, make) =>
    grouped(rows, mine => byKey(mine.map(row => [`in-${row.competency}`, make(row)]).filter(([, put]) => put)));
  const put = {
    observations: grouped(observations, mine => mine.map(observationOf)),
    withdrawn: withdrawn.map(([id, firstName, lastName]) => ({
      student: { id, firstName, lastName },
      withdrawnAt: at('2026-10-01'),
    })),
    termRatings: grouped(reports, mine =>
      byKey(
        mine.map(({ report, words, habits, absences, lates, approved }) => [
          `term-${report}`,
          { narrative: words, habits, absences, lates, ...(approved && { approvedAt: at(approved) }) },
        ]),
      ),
    ),
    goals: bySection(progress, ({ goal }) => goal?.[0]),
    goalDates: bySection(progress, ({ goal }) => goal && at(goal[1])),
    reflections: bySection(progress, ({ said }) => said && { text: said[0], confidence: said[1], date: at(said[2]) }),
    overrides: bySection(
      progress,
      ({ level }) => level && { level: level[0], reason: level[1], date: at(level[2]), calculated: level[3] },
    ),
  };
  for (const [part, held] of Object.entries(put)) _cache[part][told.id] = held;
}

function writeForms({ id: cid, forms = [], bulletins = [], links = [] }) {
  const put = (name, value) => localStorage.setItem(`gb-${name}-${cid}`, JSON.stringify(value));
  const question = ([id, prompt, kind = 'text']) => ({ id, prompt, kind, options: {}, core_ids: [] });
  put(
    'questionnaires',
    forms.map(({ id, title, asks }) => ({ id, title, kind: 'custom', is_on: true, questions: asks.map(question) })),
  );
  const repliesTo = ({ id, replies }) => [
    id,
    byKey(replies.map(([student, day, answers]) => [student, [{ submitted_at: at(day), answers }]])),
  ];
  put('responses', byKey(forms.map(repliesTo)));
  put('bulletins', {
    bulletins: bulletins.map(({ id, kind, words, link = [], isPinned, day }) => ({
      ...{ id, kind, body: words, link_url: link[0], link_title: link[1], pinned: !!isPinned, posted_at: at(day) },
      ...{ reactions_on: true, visible: true, files: [] },
    })),
    seen: byKey(bulletins.map(({ id, seen }) => [id, seen.map(([student]) => student)])),
    reactions: byKey(
      bulletins.map(({ id, seen }) => [
        id,
        byKey(seen.filter(([, word]) => word).map(([student, word]) => [word, [student]])),
      ]),
    ),
  });
  put('assessment-resources', {
    rows: links.map(({ work, title, url }, position) => ({
      ...{ id: `link-${position}`, assessment_id: work, kind: 'link', title, url, position },
    })),
  });
}

/** Opens them in Demo Mode. */
export function openFileClasses(classes) {
  for (const id of Object.keys(COURSES)) delete COURSES[id];
  localStorage.clear();
  for (const told of classes) {
    putToday(told);
    const id = idOf(told);
    Object.assign(COURSES[id], { name: told.name, block: told.block, archived: Boolean(told.isArchived) });
    Object.assign(_cache.courseConfigs[id], {
      reportingTerms: (told.terms ?? []).map(([ordinal, label, starts_on, ends_on]) => ({
        ...{ ordinal, label, starts_on, ends_on },
      })),
    });
    if (told.sendWork) setCourseSendWork(id, { send_work: true });
    writeWork(told);
    writeNotes(told);
    writePeople(told);
    writeForms(told);
  }
  clearProfCache();
}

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
