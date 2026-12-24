// A value from the server in the wrong shape shows as a blank, as it did, and the error reports hear of it once: the
// field's name and the kind of thing it was, never the thing (data-api/check.ts, malformed.ts).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CID, useDemoClass } from './helpers/demo-class.js';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { readMark } from '../data-api/marks.ts';
import { readComments } from '../data-api/reportComments.ts';
import { readStudents } from '../data-api/students.ts';
import { noteChoice } from '../data-api/changes.ts';

useDemoClass();
const SECRET = 'Maya Okafor cried on Tuesday';
let told;
beforeEach(() => {
  told = [];
  vi.stubGlobal('reportError', failure => told.push(failure.message));
});
afterEach(() => {
  expect(told.join()).not.toMatch(/Maya|cried/);
  vi.unstubAllGlobals();
});
const first = () => getStudents(CID)[0];
const student = () => readStudents(CID, 'lastName').find(({ id }) => id === first().id);

it('tells nothing of a class that is as it should be', () => {
  for (const { id } of readStudents(CID, 'lastName'))
    for (const piece of getAssessments(CID)) readMark({ classId: CID, studentId: id, assessmentId: piece.id });
  readComments(CID, 1);
  expect(told).toEqual([]);
});

it('tells of a student whose pronouns and designations came wrong', () => {
  Object.assign(first(), { pronouns: { was: SECRET }, designations: SECRET });
  noteChoice();
  expect(student()).toMatchObject({ pronouns: '', designations: [] });
  noteChoice();
  student();
  expect(told).toEqual([
    'The field "pronouns" came as a set of fields, not words.',
    'The field "designations" came as words, not a list.',
  ]);
});

it('tells of a mark that came as words, and shows no mark', () => {
  const [studentId, entries] = Object.entries(getScores(CID)).find(([, list]) => list.some(({ tagId }) => tagId));
  const entry = entries.find(({ tagId, score }) => tagId && score);
  const cell = { classId: CID, studentId, assessmentId: entry.assessmentId };
  expect(readMark(cell).levels[entry.tagId]).toBeDefined();
  entry.score = SECRET;
  noteChoice();
  expect(readMark(cell).levels[entry.tagId]).toBeUndefined();
  expect(told).toEqual(['The field "score" came as words, not a number.']);
});

it('tells of a comment that came as a list, and shows it blank', () => {
  getTermRatings(CID)[first().id] = { 'term-1': { narrative: [SECRET] } };
  noteChoice();
  expect(readComments(CID, 1).find(({ studentId }) => studentId === first().id).text).toBeFalsy();
  expect(told).toEqual(['The field "narrative" came as a list, not words.']);
});

it('names an item of a list, never a key somebody typed, and says so when the name can’t be told', () => {
  const answer = fieldsOf({ codes: ['A', { was: SECRET }], [SECRET]: true });
  expect(listOf(answer['codes']).map(textOf)).toEqual(['A', '']);
  expect(textOf(answer[SECRET])).toBe('');
  expect(listOf(`${SECRET} too`)).toEqual([]);
  expect(told).toEqual([
    'An item of "codes" came as a set of fields, not words.',
    'A field came as a yes or no, not words.',
    'A field came as words, not a list.',
  ]);
});

it('tells nothing of a value that isn’t there', () => {
  for (const absent of [null, undefined, ''])
    expect([fieldsOf(absent), listOf(absent), textOf(absent), numberOf(absent)]).toEqual([{}, [], '', null]);
  expect([textOf(4), numberOf('4'), numberOf(NaN)]).toEqual(['4', 4, null]);
  expect(told).toEqual([]);
});

it('stops at twenty fields', () => {
  for (let at = 0; at < 40; at++) textOf(fieldsOf({ [`field${at}`]: true })[`field${at}`]);
  expect(told.length).toBeGreaterThan(0);
  expect(told.length).toBeLessThan(20);
});
