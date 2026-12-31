/**
 * A grade: what a printed report says of each student, in all three grading styles and as of the report's last day: the
 * course grade, each category's grade, where each competency stood before, stands now and how it changed, the best and lowest
 * work, and each piece's score, percent and status. The answers in tests/fixtures/old-answers/report-cards.json were
 * recorded from the old computer app's report before it was deleted (Dec 29, 2026), on the dozen made-up classes in
 * reported-classes.json. A few of the old
 * report's answers aren't kept, as the new one differs on purpose: its Start of Term with a 0% category, and who its
 * Strongest now and Next focus name when two are nearly tied. tests/report-by-hand.test.js has those. One answer was
 * changed by hand (Colin, Dec 31, 2026): the old report gave Ben Number 1 "Best work: Quiz 2, 83%" and "Lowest work:
 * Essay 0, 100%", and the new one names no lowest work that didn't score below the best.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { readReportCard } from '../data-api/reportCard.ts';
import { partsOf } from '../features/print-reports/model/parts.ts';
import { openOnNewLayer, studentOn } from './helpers/reported-on-new-layer.js';
import { printed } from './helpers/report-printed.js';

const kept = name => JSON.parse(readFileSync(new URL(`fixtures/old-answers/${name}.json`, import.meta.url), 'utf8'));
const { rubrics, classes } = kept('reported-classes');
const { asked: ASKED, answers } = kept('report-cards');

afterEach(() => vi.useRealTimers());

/** The day it is where each report is read, and the class it is of. */
function openDay({ day, class: name }) {
  vi.useFakeTimers({ now: new Date(`${day}T19:00:00Z`), toFake: ['Date'] });
  return classes.find(({ id }) => id === name);
}

it.each(answers)('$class, Report $report, listed $asked, says what the old report did', async answer => {
  const classId = await openOnNewLayer(openDay(answer), rubrics);
  for (const [id, said] of Object.entries(answer.students)) {
    const { card } = readReportCard(classId, studentOn(id), answer.report);
    expect(printed(partsOf(card, `Term ${answer.report}`, ASKED[answer.asked])), id).toMatchObject(said);
  }
});
