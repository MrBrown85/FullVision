/**
 * A grade: what the printed Grades sheet says of a class, in every grading style: each score as a proficiency, a percent or
 * as marked, the final grade as of today or a term's end, each piece's class average, and which work a term, two dates or a
 * filter leaves on it. The answers in tests/fixtures/old-answers/printed-grades.json were recorded from the old computer
 * app's Print Grades before it was deleted (Dec 29, 2026), on the dozen made-up classes in reported-classes.json.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { readKeptPrinting, readPrintedClass } from '../data-api/printGrades.ts';
import { readPrintedClass as readLiveClass } from '../data-api/printGrades.ts';
import { firstChoices } from '../features/grades-print/model/choices.ts';
import { printSheet } from '../features/grades-print/model/sheet.ts';
import { gradesSaid } from './helpers/grades-sheet-said.js';
import { openReported } from './helpers/reported-class.js';
import { openOnNewLayer } from './helpers/reported-on-new-layer.js';

const kept = name => JSON.parse(readFileSync(new URL(`fixtures/old-answers/${name}.json`, import.meta.url), 'utf8'));
const { rubrics, classes } = kept('reported-classes');
const { answers } = kept('printed-grades');

afterEach(() => vi.useRealTimers());

function openDay(name) {
  vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] });
  return classes.find(({ id }) => id === name);
}

/** A sheet as it is first offered, with what was asked of the old one. `read`: today's own, or the live site's. */
function sheetFor({ asked, shown }, classId, read) {
  const given = read(classId, asked.scoresAs, asked.term ?? 'all');
  const choices = { ...firstChoices(readKeptPrinting(classId), given), ...asked };
  return gradesSaid(printSheet(given, choices, shown, Date.now()));
}

it.each(answers)(
  '$class: every sheet has the scores, finals and averages the old one had',
  ({ class: name, shown, sheets }) => {
    const about = openDay(name);
    const classId = openReported(about, rubrics);
    const inView = about.config.reportingTerms.length ? 3 : null;
    setActiveTerm(classId, inView); // the gradebook's own term changes nothing, and is still there after
    for (const { asked, ...said } of sheets)
      expect(sheetFor({ asked, shown }, classId, readPrintedClass), JSON.stringify(asked)).toEqual(said);
    expect(getActiveTerm(classId)?.ordinal ?? null).toBe(inView);
  },
);

it.each(answers)('$class: every sheet has the same on the live site', async ({ class: name, shown, sheets }) => {
  const classId = await openOnNewLayer(openDay(name), rubrics);
  for (const { asked, ...said } of sheets)
    expect(sheetFor({ asked, shown }, classId, readLiveClass), JSON.stringify(asked)).toEqual(said);
});
