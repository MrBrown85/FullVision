/**
 * A grade: what a printed rubric or score sheet says of each student: the level on each row with its + or −, the boxes
 * ticked, the mark in the class's grading style, points with their percent, Complete or Incomplete, the status and the
 * comments, and never a draft. The answers in tests/fixtures/old-answers/rubric-sheets.json were recorded from the old
 * computer app's sheets before it was deleted (Dec 29, 2026), on the dozen made-up classes in reported-classes.json. A points
 * score out of a student's own total is left out: the sheet prints it out of the piece's, and the report out of theirs.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPrints } from '../data-api/rubricPrints.ts';
import { readSheets } from '../data-api/rubricSheets.ts';
import { readSheets as readLiveSheets } from '../data-api/rubricSheets.ts';
import { setRubricPrints } from '../shared/data-rubrics.ts';
import { openReported } from './helpers/reported-class.js';
import { openOnNewLayer, studentOn } from './helpers/reported-on-new-layer.js';
import { sheetSaid } from './helpers/sheet-said.js';

const kept = name => JSON.parse(readFileSync(new URL(`fixtures/old-answers/${name}.json`, import.meta.url), 'utf8'));
const { rubrics, classes } = kept('reported-classes');
const { answers } = kept('rubric-sheets');

afterEach(() => vi.useRealTimers());

function openDay(name) {
  vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] });
  return classes.find(({ id }) => id === name);
}

/** What each student's sheet should say. */
const sheetsOf = students =>
  Object.fromEntries(Object.entries(students).map(([id, sheet]) => [id, { ...sheet, print: undefined }]));

describe.each(answers)('$class', ({ class: name, sheets }) => {
  it('every sheet says what the old one did', () => {
    const classId = openReported(openDay(name), rubrics);
    for (const [piece, students] of Object.entries(sheets)) {
      const said = readSheets(classId, piece, Object.keys(students), 'preferred');
      const byStudent = Object.fromEntries(said.map(sheet => [sheet.key, sheetSaid(sheet)]));
      expect(byStudent, piece).toEqual(sheetsOf(students));
    }
  });

  it('every sheet says the same on the live site', async () => {
    const classId = await openOnNewLayer(openDay(name), rubrics);
    for (const [piece, students] of Object.entries(sheets)) {
      const ids = Object.keys(students);
      const said = readLiveSheets(classId, piece, ids.map(studentOn), 'preferred');
      const byStudent = Object.fromEntries(
        ids.map(id => [id, sheetSaid(said.find(({ key }) => key === studentOn(id)))]),
      );
      expect(byStudent, piece).toEqual(sheetsOf(students));
    }
  });

  it('a sheet the old app marked as printed still counts as printed, and one with no level is not scored', () => {
    const classId = openReported(openDay(name), rubrics);
    for (const [piece, students] of Object.entries(sheets)) {
      const prints = Object.entries(students).flatMap(([sid, { print }]) =>
        print ? [{ sid, hash: print, at: '2027-01-08T19:00:00Z' }] : [],
      );
      setRubricPrints(classId, piece, prints);
      const stands = Object.fromEntries(readPrints(classId, piece).map(({ id, stands: now }) => [id, now]));
      const wanted = Object.entries(students).map(([sid, { print }]) => [sid, print ? 'printed' : 'unscored']);
      expect(stands, piece).toMatchObject(Object.fromEntries(wanted));
    }
  });
});
