import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';
import { listedWork } from '../model/listed.ts';
import { madeCard, madeWork } from './made.ts';

const { assessments: first } = firstReportChoices();
const work = Array.from({ length: 12 }, (_, i) =>
  madeWork(`w${i + 1}`, {
    isThisTerm: i > 5,
    isAssessed: i !== 11,
    status: i === 0 || i === 10 ? 'missing' : null,
  }),
);
const card = madeCard({ work });
const listed = (choices = {}) => listedWork(card, { ...first, ...choices }).map(({ id }) => String(id));

it('lists all of it, or this term’s, or only what has a mark', () => {
  expect(listed()).toHaveLength(12);
  expect(listed({ range: 'term' })).toEqual(['w7', 'w8', 'w9', 'w10', 'w11', 'w12']);
  expect(listed({ notYetAssessed: false })).not.toContain('w12');
});

it('Last 10 is the ten newest whichever way they are listed, and one left off still takes a place', () => {
  expect(listed({ range: 'last 10' })[0]).toBe('w3');
  expect(listed({ range: 'last 10', order: 'newest' })).toEqual(listed({ range: 'last 10' }).reverse());
  expect(listed({ range: 'last 10', leftOff: [work[5]?.id] })).toHaveLength(9);
});

it('Only Missing Work lists each missing piece, even one left off, and all twelve with Last 10', () => {
  expect(listed({ onlyMissing: true, leftOff: [work[0]?.id] })).toEqual(['w1', 'w11']);
  const missing = Array.from({ length: 12 }, (_, i) => madeWork(`m${i}`, { status: 'missing' }));
  const choices = { ...first, onlyMissing: true, range: 'last 10' } as const;
  expect(listedWork(madeCard({ work: missing }), choices)).toHaveLength(12);
});
