import { expect, it } from 'vitest';
import { aboutSaid, canCreate, halfMade, makeOwn, NEW_CLASS, pickGrade, styleOf, typeName } from '../model/newClass.ts';

it('follows the grade until the teacher chooses how grades show (K10, K17)', () => {
  expect(styleOf({ ...NEW_CLASS, grade: '8' })).toBe('proficiency');
  expect(styleOf({ ...makeOwn(NEW_CLASS), typedGrade: '11' })).toBe('letter');
  expect(styleOf({ ...NEW_CLASS, grade: '12', style: 'both' })).toBe('both');
  expect(pickGrade({ ...NEW_CLASS, courses: ['SCI8'], name: 'Mine' }, '9')).toMatchObject({ courses: [], name: null });
});

it('waits for a name and for terms with no problem (K14, K22)', () => {
  const named = typeName(makeOwn(NEW_CLASS), 'Chess');
  expect([canCreate(NEW_CLASS), canCreate(named)]).toEqual([false, true]);
  const bad = [{ number: null, name: 'Term 1', starts: '2026-09-08', ends: '2026-09-01' }];
  expect(canCreate({ ...named, terms: { ...named.terms, terms: bad } })).toBe(false);
});

it('comes back as it was kept, and starts again from anything else (decision 4)', () => {
  const half = { ...makeOwn(NEW_CLASS), block: 'a', part: 's1' as const };
  expect(halfMade(JSON.stringify(half))).toMatchObject({ step: 2, block: 'a', part: 's1' });
  expect(aboutSaid(half)).toBe('Block A · Semester 1');
  expect(halfMade('not one')).toEqual(NEW_CLASS);
});
