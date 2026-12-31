/**
 * The golden grades: every grade of every student in two classes, as layer/grades/ works them out, against
 * tests/fixtures/golden-grades.json. The old grade math, which graded every class before layer/grades/, wrote that file, and
 * the two agreed on all of it the day calc.ts was deleted. The classes are in golden-classes.json: Demo Mode's Science 8
 * as it was then (demo-science-8), and a History 12 graded in letters (eval-history-12).
 *
 * For the year so far and as of each report, in each grading style: every competency's, folder's and category's level and
 * percent, the overall, the course's percent and letter, and the grade as the class shows it. For the year so far, each
 * piece of work, and the overall under each Calculation Method and with the settings that move a number each way.
 *
 * This file must pass unchanged in every pull request that does not say math in its title. To write it again, only in one
 * that does and that Colin reviews (CLAUDE.md, rule 2), and then read its diff line by line:
 *   UPDATE_GOLDEN=1 npx vitest run tests/golden-grades.test.js
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { overallShown } from '../layer/grades/overall.ts';
import { openGrades } from '../layer/grades/grades.ts';
import { scaleFrom } from '../layer/grades/scale.ts';
import { levelText } from '../layer/grades/words.ts';

const GOLDEN = 'tests/fixtures/golden-grades.json';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const CLASSES = read('tests/fixtures/golden-classes.json');
const STYLES = ['proficiency', 'letter', 'both'];
const METHODS = ['average', 'mostRecent', 'highest', 'median', 'mode', 'decayingAvg'];

const each = (list, keyOf, valueOf) => Object.fromEntries(list.map(one => [keyOf(one), valueOf(one)]));
const byId = (list, valueOf) => each(list, ({ id }) => id, valueOf);

/** What no grading style changes. */
function levels(grades, student, isYear) {
  const { competencies, folders, work } = grades.of;
  return {
    overall: grades.overall(student),
    competencies: byId(competencies, ({ id }) => grades.competency(student, id)),
    sections: each(competencies, ({ section }) => section, ({ id }) => grades.competency(student, id)), // prettier-ignore
    folders: byId(folders, ({ id }) => grades.folder(student, id)),
    ...(isYear && {
      workLevel: byId(work, piece => grades.levelOn(student, piece)),
      workPercent: byId(work, piece => grades.percentOf(student, [piece])),
    }),
  };
}

function shown(grades, student) {
  const { of, work } = grades;
  const { level, percent, letter } = grades.course(student);
  const summary = overallShown(grades, student);
  return {
    ...{ courseLevel: level, percent, letter },
    overallText: levelText(of, grades.overall(student)),
    summaryText: summary.text,
    summaryLevel: summary.level,
    competencyText: byId(of.competencies, ({ id }) => levelText(of, grades.competency(student, id))),
    folderText: byId(of.folders, ({ id }) => levelText(of, grades.folder(student, id))),
    categories: byId(of.categories, ({ id, counting }) => {
      const own = work.filter(({ category }) => category === id);
      return { level: grades.levelOf(student, own), percent: grades.percentOf(student, own, counting) };
    }),
  };
}

function settings(of) {
  const { style, method, decay, recentLimit, foldersAsOne, coursesEqual, isWholePercent, today, categories, terms } =
    of;
  return {
    ...{ gradingStyle: style, calcMethod: method, decayWeight: decay, recentScoreLimit: recentLimit, today },
    ...{ foldersCountAsOne: foldersAsOne, coursesCountEqually: coursesEqual, roundWholePercent: isWholePercent },
    categories: byId(categories, ({ weight, counting }) => ({ weight, calc: counting })),
    terms: each(terms, ({ number }) => `term-${number}`, ({ starts, ends }) => ({ startsOn: starts, endsOn: ends })), // prettier-ignore
  };
}

function switches(grades, students) {
  const { categories } = grades.of;
  const overalls = change => each(students, one => one, grades.as({}, change).overall);
  const counted = counting => {
    const other = grades.as({}, { categories: categories.map(category => ({ ...category, counting })) });
    return each(students, one => one, student => { const { percent, letter } = other.course(student); return { percent, letter }; }); // prettier-ignore
  };
  return {
    foldersCountAsOne: { on: overalls({ foldersAsOne: true }), off: overalls({ foldersAsOne: false }) },
    categoryCalculation: { points: counted('points'), percent: counted('percent') },
    calcMethod: each(METHODS, method => method, method => overalls({ method })), // prettier-ignore
  };
}

function everyGradeOf({ students, of, marks }) {
  const kept = { mark: (student, work) => marks[`${student}/${work}`] ?? { parts: {} }, setLevel: () => null };
  const grades = openGrades({ ...of, scale: scaleFrom(null) }, kept, { which: 'all', until: null });
  const views = [['year', null], ...of.terms.map(({ number, ends }) => [`term-${number}`, ends])];
  const viewed = until => {
    const [first, ...rest] = STYLES.map(style => {
      const now = grades.as({ until }, { style });
      return {
        levels: each(students, one => one, student => levels(now, student, until === null)), // prettier-ignore
        shown: each(students, one => one, student => shown(now, student)), // prettier-ignore
      };
    });
    for (const other of rest) expect(other.levels).toEqual(first.levels);
    return { levels: first.levels, styles: each(STYLES, style => style, style => [first, ...rest][STYLES.indexOf(style)].shown) }; // prettier-ignore
  };
  return {
    settings: settings(of),
    switches: switches(grades, students),
    views: Object.fromEntries(views.map(([name, until]) => [name, viewed(until)])),
  };
}

/** Every number and word, by where it is, so that one line of the diff is one grade. */
const lines = (value, path = '') =>
  value !== null && typeof value === 'object'
    ? Object.keys(value).sort().flatMap(key => lines(value[key], path ? `${path} › ${key}` : key)) // prettier-ignore
    : [`${path}: ${JSON.stringify(value)}`];

it.each(Object.keys(CLASSES))('every grade in %s is the golden one', name => {
  const now = JSON.parse(JSON.stringify(everyGradeOf(CLASSES[name])));
  const golden = read(GOLDEN);
  if (process.env.UPDATE_GOLDEN === '1') {
    golden.classes[name] = now;
    writeFileSync(GOLDEN, `${JSON.stringify(golden, null, 2)}\n`);
    return;
  }
  expect(lines(golden.classes[name]).length).toBeGreaterThan(500);
  expect(lines(now)).toEqual(lines(golden.classes[name]));
});
