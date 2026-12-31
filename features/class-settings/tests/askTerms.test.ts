import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { planTerms, saveTerms } from '../../../data-api/saveTerms.ts';
import { openMadeClasses } from '../../../tests/helpers/made-class.ts';
import { askTerms, termsSavedSays } from '../model/askTerms.ts';

const one = toClassId('c1');
const two = toClassId('c2');

it('says which classes took the terms and which did not, and nothing when all did', () => {
  expect(termsSavedSays({ saved: [one, two], notSaved: [], askAgain: null })).toEqual([]);
  const said = termsSavedSays({ saved: [one], notSaved: [{ classId: two, why: 'not loaded' }], askAgain: null });
  expect(said[0]).toMatch(/^Saved in /);
  expect(said[1]).toMatch(/^Not saved in .*It couldn’t be loaded, so its terms were left as they were\.$/);
  const none = termsSavedSays({
    saved: [],
    notSaved: [one, two].map(classId => ({ classId, why: 'not tried' })),
    askAgain: null,
  });
  expect(none).toHaveLength(2);
  const wrong = { classId: one, why: 'not taken', problem: 'Term 1 and Term 2 overlap.' } as const;
  expect(termsSavedSays({ saved: [], notSaved: [wrong], askAgain: null })).toEqual([
    'Terms not saved: Term 1 and Term 2 overlap.',
  ]);
});

it('saves nothing to a class that isn’t theirs, nor to the others asked for with it', async () => {
  const lent = { fields: { name: 'Lent 8' }, students: [], role: 'view' } as const;
  await openMadeClasses({ ...lent, id: one }, { id: two, fields: { name: 'Own 8' }, students: [] });
  const plan = await planTerms(one, [], [two]);
  const notSaved = [
    { classId: one, why: 'not allowed' },
    { classId: two, why: 'not tried' },
  ];
  expect(saveTerms(plan)).toEqual({ saved: [], notSaved, askAgain: null });
});

it('asks nothing of no classes', () => {
  expect(askTerms({ terms: [], classes: [] })).toBeNull();
});
