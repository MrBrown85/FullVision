import { expect, it } from 'vitest';
import { defaultScale } from '../../../data-api/percentSetup.ts';
import { editScale, markersOf, movedOf, presetLines, presetScale, putBack } from '../model/scale.ts';

it('refuses a step or a start that reaches its neighbour, and says why (V10)', () => {
  const scale = defaultScale();
  expect(editScale(scale, { step: '3' }, '40')).toEqual({
    scale,
    problem: 'Each step must count for more than the one below it.',
  });
  expect(editScale(scale, { level: 3 }, '40').problem).toBe(
    'Each proficiency must start higher than the one below it.',
  );
});

it('says what moved and puts it back, and flags a level that reads as another (V12, V14)', () => {
  const saved = defaultScale();
  const { scale } = editScale(saved, { step: '3' }, '70');
  expect(markersOf(scale).find(({ step }) => step === '3')?.says).toBe('3 counts as 70%, which shows as Developing');
  const first = movedOf(saved, scale).find(({ name }) => name === '3');
  expect(first?.line).toBe('3: 75% → 70%.');
  expect(putBack(saved, scale, { step: '3' }).scale).toEqual(saved);
});

it('says what each preset would save (V16-V18)', () => {
  const scale = defaultScale();
  expect(presetScale('match', scale).percents).toEqual({ 1: 25, 2: 50, 3: 73, 4: 93 });
  expect(presetLines(scale)[0]?.about).toContain(
    'Extending counts as 100% (A), Proficient 80% (B), Proficient + 86% (A), Developing 63% (C) and Emerging 45% (F)',
  );
});
