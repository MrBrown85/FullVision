/**
 * An observation made from what a student wrote in a reflection stays out of every report, whatever it is changed to
 * (Colin's ruling 110, "Keep private"). Its context is what keeps it out.
 */
import { expect, it } from 'vitest';
import { layer } from '../data-api/parts.ts';
import { changeObservation } from '../data-api/observations.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { openOnDoor, studentNamed } from './helpers/class-on-door.js';

const CLASS = 'english';
const TERM = { number: 1, name: 'Term 1', starts: '2026-09-01', ends: '2027-06-30' };
const WORDS = 'Next time I’ll find all three reasons first.';
const note = (id, fields) => ['observation', id, { student: 'cy', day: '2026-10-10', tags: [], ...fields }];
const reported = () => readReportFeedback(CLASS, 'cy', 1).observations.map(({ text }) => text);

it('is in no report once it is called a strength, with new words and another context', async () => {
  await openOnDoor({
    id: CLASS,
    fields: { name: 'English 10', timeZone: 'America/Vancouver', terms: [TERM] },
    things: [
      ...studentNamed('cy', 'Cy', 'Young'),
      note('from-reflection', { words: WORDS, type: 'note', context: 'reflection' }),
      note('other', { words: 'Led the lab.', type: 'note', context: 'whole-class' }),
    ],
  });
  expect(reported()).toEqual([]);
  for (const context of ['discussion', null]) {
    const now = { type: 'strength', context, tagIds: [] };
    expect(changeObservation(CLASS, 'cy', 'from-reflection', { ...now, text: `Plan: ${WORDS}` })).toBe('changed');
    expect(changeObservation(CLASS, 'cy', 'other', { ...now, text: 'Led the lab group.' })).toBe('changed');
    expect(layer().things.read(CLASS, 'observation', 'from-reflection')).toMatchObject({
      ...{ words: `Plan: ${WORDS}`, type: 'strength', context: 'reflection' },
    });
    expect(reported()).toEqual(['Led the lab group.']);
  }
});
