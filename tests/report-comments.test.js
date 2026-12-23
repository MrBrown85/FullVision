/**
 * What the door says of a class's saved comments (data-api/reportComments.ts) beside the words themselves, which
 * reporting-read-same-as-today.test.js holds to today's page: that one which didn't load is not called unwritten, and
 * which report and which classes the new Write Comments is for.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { onChange } from '../data-api/changes.ts';
import { readComments, readHasCourses, readReportShown, showReport } from '../data-api/reportComments.ts';
import { readTermShown } from '../data-api/classes.ts';

const cid = 'commented';
const other = 'commented-too';

beforeEach(() => {
  localStorage.clear();
  for (const id of [cid, other]) {
    COURSES[id] = { id, name: 'Commented', timezone: 'America/Vancouver' };
    saveStudents(id, [
      { id: 'ana', firstName: 'Ana', lastName: 'Ruiz' },
      { id: 'ben', firstName: 'Ben', lastName: 'Singh' },
    ]);
    saveTermRatings(id, { ana: { 'term-1': { narrative: `Ana in ${id}.` } } });
  }
});
afterEach(() => {
  showReport(cid, null);
  for (const id of [cid, other]) {
    delete _loadError[id];
    delete COURSES[id];
  }
});

const textsIn = (classId, report) => readComments(classId, report).map(({ text }) => text);

it('never says a comment was not written when the class did not load', () => {
  expect(textsIn(cid, 1)).toEqual([`Ana in ${cid}.`, '']);
  _loadError[cid] = { at: 0, message: 'offline' };
  expect(textsIn(cid, 1)).toEqual([`Ana in ${cid}.`, null]);
  expect(textsIn(cid, 2)).toEqual([null, null]);
  delete _loadError[cid];
  expect(textsIn(cid, 2)).toEqual(['', '']);
});

it('keeps each class’s comments and each report’s apart', () => {
  expect(textsIn(other, 1)[0]).toBe(`Ana in ${other}.`);
  expect(textsIn(cid, 1)[0]).toBe(`Ana in ${cid}.`);
  expect(textsIn(cid, 2)[0]).toBe('');
});

it('stays on the report picked in that class alone, tells every screen, and leaves the grades’ term as it is (B5)', async () => {
  const terms = [
    { ordinal: 1, label: 'Fall', starts_on: '2020-09-08', ends_on: '2020-11-27' },
    { ordinal: 2, label: 'Winter', starts_on: '2020-11-28', ends_on: '2021-02-26' },
    { ordinal: 3, label: 'Spring', starts_on: '2099-03-01', ends_on: '2099-06-24' },
  ];
  for (const id of [cid, other]) _cache.courseConfigs[id] = { reportingTerms: terms };
  // Between two terms, the last to have started.
  expect(readReportShown(cid)).toBe(2);
  let told = 0;
  const stop = onChange(() => told++);
  showReport(cid, 1);
  await Promise.resolve();
  stop();
  expect(told).toBe(1);
  expect([readReportShown(cid), readReportShown(other)]).toEqual([1, 2]);
  expect(readTermShown(cid)).toBe(readTermShown(other));

  saveCourseConfig(cid, { reportingTerms: terms.slice(1) }); // report 1 is taken out of the class
  expect(readReportShown(cid)).toBe(2);
  showReport(cid, 3);
  expect(readReportShown(cid)).toBe(3);
  showReport(cid, null);
  expect(readReportShown(cid)).toBe(2);
});

it('says which classes are two or more courses', () => {
  const taught = count => {
    saveLearningMap(cid, {
      subjects: Array.from({ length: count }, (_, i) => ({ id: `c${i}`, name: `Course ${i}` })),
      sections: [],
    });
    return readHasCourses(cid);
  };
  expect([0, 1, 2, 3].map(taught)).toEqual([false, false, true, true]);
});
