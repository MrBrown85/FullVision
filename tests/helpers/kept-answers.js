/**
 * What the new app's pages say of a made-up class, in the shape the old computer app's answers were written down in
 * (tests/fixtures/old-answers/). The classes are in graded-classes.json there, and tests/helpers/kept-class.js opens one.
 */
import { readFileSync } from 'node:fs';

const read = name => JSON.parse(readFileSync(`tests/fixtures/old-answers/${name}.json`, 'utf8'));
export const CLASSES = read('graded-classes');
/** Each class by name, with what the old app said of it. */
export const answersOf = name => Object.entries(read(name)).map(([made, answers]) => [made, CLASSES[made], answers]);

/** Imported as they are asked for, so a test can first put another data layer under them. */
export async function newPages() {
  const all = await Promise.all([
    import('../../data-api/classes.ts'),
    import('../../data-api/overall.ts'),
    import('../../data-api/printGrades.ts'),
    import('../../data-api/studentPage.ts'),
    import('../../data-api/studentRubrics.ts'),
    import('../../data-api/changes.ts'),
    import('../../features/dashboard/model/students.ts'),
    import('../../features/dashboard/model/grid.ts'),
    import('../../features/gradebook/model/exportFile.ts'),
    import('../../features/gradebook/model/nameCard.ts'),
    import('../../features/student/model/tabs.ts'),
  ]);
  return Object.assign({}, ...all);
}

const joined = (...words) => words.filter(Boolean).join(' ');

/** The Dashboard's cards, its grid, and who is first in each order that goes by a grade. */
export function dashboardSays({ readStudentCards, readStudentsGrid }, classId, orders) {
  const cards = readStudentCards(classId, '', 'all', 'last-asc').cards;
  const { headings, rows, averages } = readStudentsGrid(classId, '', 'all', 'last-asc');
  return {
    cards: Object.fromEntries(
      cards.map(({ id, shape, grade, level, trendWords, chips, missing, notAssessed }) => [
        id,
        {
          ...{ grade: joined(shape, grade), level, trend: trendWords },
          chips: chips.map(chip => [chip.level, `${chip.lines[0]}: ${chip.lines.slice(1).join('. ')}`]),
          missing: missing ? String(missing) : '',
          notAssessed: notAssessed ? `${notAssessed} not assessed` : '',
        },
      ]),
    ),
    grid: {
      headings: headings.map(({ name, spokenBars }) => [name, spokenBars]),
      rows: rows.map(({ name, cells }) => [name, ...cells.map(({ shape, text }) => joined(shape, text))]),
      averages,
    },
    orders: Object.fromEntries(
      Object.keys(orders).map(sort => [sort, readStudentCards(classId, '', 'all', sort).cards.map(({ id }) => id)]),
    ),
  };
}

/** The card on a student's name in the Gradebook. A category's bar is to the nearest percent: it is only drawn. */
export function cardSays({ nameCardAt }, classId, studentId) {
  const { said, grade, shares, places, missingHead, gainsHead, gains, more } = nameCardAt(classId, studentId);
  return {
    grade,
    colour: said.grade.text ? said.grade.level : -1,
    move: said.move && [said.move.isUp, said.move.words],
    line: places.map(({ x, y }) => `${x},${y}`).join(' '),
    categories: said.categories.map((each, at) => [
      each.name,
      shares[at],
      each.grade.text || '—',
      Math.round(each.fill),
    ]),
    heads: said.missing.length ? [missingHead, gainsHead].filter(Boolean) : [],
    missing: said.missing.map(({ title, day }, at) => [title, day, gainsHead ? gains[at] : null]),
    more,
    withAll: said.withAll && [said.withAll.words, said.withAll.grade.text, said.withAll.grade.level],
  };
}

/** The grade at the top of a student's page, the work each count beside it is of, and what the Competencies tab says. */
export function headerSays({ readStudentFigures, tabsOf }, classId, studentId) {
  const figures = readStudentFigures(classId, studentId);
  const { level, letter, missing, excused, late } = figures;
  return {
    level: level && [level.text, level.word, level.level],
    letter: letter && [letter.text, letter.percent],
    owed: [missing, excused, late].map(titles => titles.join('\n') || null),
    competencies: tabsOf(figures, true).find(({ figure }) => /Proficient|Scored/.test(figure)).figure,
  };
}

/** A student's rubrics on the Grades tab: each row's level on each assessment, and its average. */
export const rubricsSay = ({ readRubricLevels }, classId, studentId) =>
  readRubricLevels(classId, studentId).map(({ name, pieces, criteria }) => ({
    name,
    work: pieces.map(({ title }) => title),
    rows: criteria.map(row => [row.name, row.cells.map(({ text }) => text || '—'), row.average.text]),
  }));

const byId = rows => Object.fromEntries(rows);
/** The old page drew a level and its percent on two lines. */
const together = text => text.replaceAll(/ · | /g, '');

/** The Gradebook's Export, and what the page and the printed sheet say of the same class. */
export function gradebookSays(
  { exportFile, readClassAverage, readOverall, readPrintedClass },
  classId,
  work,
  students,
) {
  const { name, text } = exportFile(classId);
  const average = id => together(readClassAverage(classId, id).text || '—');
  const overall = id => {
    const { grades, word } = readOverall(classId, id);
    return together(grades.map(({ text: grade }) => grade).join('') || '—') + word;
  };
  const printed = as => byId(readPrintedClass(classId, as, '').work.map(({ id, average: said }) => [id, said || '—']));
  return {
    file: name,
    rows: text.split('\n'),
    shown: byId(work.map(id => [id, average(id)])),
    overall: byId(students.map(id => [id, overall(id)])),
    printed: byId(['proficiency', 'percent', 'points'].map(as => [as, printed(as)])),
  };
}
