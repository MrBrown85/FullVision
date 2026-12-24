import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { readDatesFrom } from '../model/datesFrom.ts';
import { pickDatesFrom, startTerms, useDates } from '../model/termsDraft.ts';

const today = '2026-10-20';
const none = startTerms({ saved: [], today });
const picked = pickDatesFrom(none, 'grandviewheights');
const from = (draft: typeof none, day = today) => readDatesFrom(toClassId('c1'), draft, day);

it('chooses no school for the teacher, and shows a picked one’s dates before they are used (X3-X5)', () => {
  expect(from(none)).toMatchObject({ chosen: '', placeholder: 'Choose a School', use: '', preview: '' });
  expect(from(picked).use).toBe('Use This School’s Dates');
  expect(from(picked).preview).toMatch(/^Grandview Heights Secondary: Term 1 Sep \d+ – /);
  const used = from(useDates(picked, today));
  expect(used).toMatchObject({ use: 'Replace With This School’s Dates', preview: '' });
});

it('says when a school’s dates are for another year', () => {
  expect(from(picked, '2027-10-20')).toMatchObject({ use: '', preview: '' });
  expect(from(picked, '2027-10-20').hint).toMatch(/^School dates are loaded for 2026-2027 only\./);
});
