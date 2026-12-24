import { expect, it } from 'vitest';
import { toAssessmentId } from '../../../data-api/ids.ts';
import type { AssessmentDraft } from '../model/draft.ts';
import { draftOf } from '../model/draft.ts';
import { factoredHint, factorStepped, factorTyped } from '../model/factor.ts';

const draft: AssessmentDraft = {
  ...draftOf({
    id: toAssessmentId('lab'),
    title: 'Lab',
    description: '',
    categoryId: null,
    moduleId: null,
    assigned: '',
    due: '',
    scoring: 'points',
    outOf: 6,
    rubricId: null,
    competencyIds: [],
    kind: 'lab',
    core: [],
    factor: 1.25,
    showsFactored: false,
    together: { way: 'individual', leftOut: [], pairs: [], groups: [], groupCount: 4 },
  }),
};
const typed = (text: string) => factorTyped(text, draft).factor;

it('takes 0.1 to 10, to one decimal, and goes back to what it was for anything else (K25)', () => {
  expect(['2.34', '0.01', '50', '3'].map(typed)).toEqual([2.3, 0.1, 10, 3]);
  expect(['', '-1', 'x', '0'].map(typed)).toEqual([1.25, 1.25, 1.25, 1.25]);
  expect(factorStepped({ ...draft, factor: 0.5 }, -1).factor).toBe(0.1);
  expect(factorStepped({ ...draft, factor: 10 }, 1).factor).toBe(10);
});

it('keeps one saved some other way until it is changed (K26)', () => {
  expect(typed('1.25')).toBe(1.25);
  expect(typed('1.26')).toBe(1.3);
});

it('says what students see out of (K30)', () => {
  expect(factoredHint({ ...draft, factor: 4 })).toBe('Students see it out of 24. You still grade it out of 6.');
});
