/**
 * A grade: what the feedback cards after a printed report say of each piece: which pieces have a card and in what order, the
 * grade in the class's grading style, each rubric row's level with its + or −, the boxes ticked, points and percent, Complete
 * or Incomplete, Late, Missing and Excused, and the comments. The answers in tests/fixtures/old-answers/report-feedback.json
 * were recorded from the old computer app's cards before it was deleted (Dec 29, 2026), on the dozen made-up classes in
 * reported-classes.json.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { readReportFeedback as readLiveFeedback } from '../data-api/reportFeedback.ts';
import { cardSaid } from './helpers/feedback-said.js';
import { openReported } from './helpers/reported-class.js';
import { openOnNewLayer, studentOn } from './helpers/reported-on-new-layer.js';

const kept = name => JSON.parse(readFileSync(new URL(`fixtures/old-answers/${name}.json`, import.meta.url), 'utf8'));
const { rubrics, classes } = kept('reported-classes');
const { answers } = kept('report-feedback');

afterEach(() => vi.useRealTimers());

function openDay({ class: name }) {
  vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] });
  return classes.find(({ id }) => id === name);
}

it.each(answers)('$class, Report $report: each student’s cards say what the old ones did', answer => {
  const classId = openReported(openDay(answer), rubrics);
  for (const [student, cards] of Object.entries(answer.students)) {
    const { pieces } = readReportFeedback(classId, student, answer.report);
    expect(pieces.map(cardSaid), student).toEqual(cards);
  }
});

it.each(answers)('$class, Report $report: each student’s cards say the same on the live site', async answer => {
  const classId = await openOnNewLayer(openDay(answer), rubrics);
  for (const [student, cards] of Object.entries(answer.students)) {
    const { pieces } = readLiveFeedback(classId, studentOn(student), answer.report);
    expect(pieces.map(cardSaid), student).toEqual(cards);
  }
});
