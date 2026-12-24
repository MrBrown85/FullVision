import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { saveTerms } from '../../../data-api/saveTerms.ts';
import { askTerms, termsSavedSays } from '../model/askTerms.ts';

const one = toClassId('c1');
const two = toClassId('c2');

it('says which classes took the terms and which did not, and nothing when all did', () => {
  expect(termsSavedSays({ saved: [one, two], notSaved: [] })).toEqual([]);
  const said = termsSavedSays({ saved: [one], notSaved: [{ classId: two, why: 'not loaded' }] });
  expect(said[0]).toMatch(/^Saved in /);
  expect(said[1]).toMatch(/^Not saved in .*It couldn’t be loaded, so its terms were left as they were\.$/);
  expect(termsSavedSays({ saved: [], notSaved: [{ classId: one, why: 'not taken' }] })).toHaveLength(1);
});

it('saves nothing to a class that isn’t theirs, nor to the others asked for with it', async () => {
  const why = 'not allowed';
  expect(await saveTerms(one, [], [two])).toEqual({ saved: [], notSaved: [{ classId: one, why }] });
});

it('asks nothing of no classes', () => {
  expect(askTerms([], [])).toBeNull();
});
