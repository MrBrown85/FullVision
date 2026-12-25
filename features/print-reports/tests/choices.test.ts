import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';

it('starts with everything listed, from the first piece to the last, and no Student Page Code', () => {
  const { letterhead, competencies, assessments } = firstReportChoices();
  expect(letterhead).toMatchObject({ school: true, name: 'preferred', studentPageCode: false });
  expect(competencies).toMatchObject({ rows: 'as graded', order: 'curriculum', leftOff: [] });
  expect(assessments).toMatchObject({ organize: 'list', order: 'oldest', range: 'year', numbers: false, leftOff: [] });
});
