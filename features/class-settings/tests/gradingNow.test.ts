// What the Mac's ruler is given: the web's own scale rules, by the name of each marker.
import { expect, it } from 'vitest';
import { defaultScale } from '../../../data-api/percentSetup.ts';
import { putGripBack, readRuler, takePreset, typeGrip } from '../model/gradingNow.ts';
import type { PercentDraft } from '../model/percentDraft.ts';

const scale = defaultScale();
const saved = { categories: [], isWhole: true, scale };
const draft: PercentDraft = { ...saved, saved, moves: [] };

it('moves a marker or a start by its name, and puts it back where it was saved', () => {
  const step = typeGrip(draft, '3', '80').draft;
  const both = typeGrip(step, 'from-3', '72').draft;
  const { grips, ghosts } = readRuler(both.scale, scale);
  expect(grips.find(({ key }) => key === '3')).toMatchObject({ percent: 80, text: '3', isStart: false });
  expect(grips.find(({ key }) => key === 'from-3')).toMatchObject({ percent: 72, text: '72%', isStart: true });
  expect(ghosts.map(({ key }) => key)).toEqual(expect.arrayContaining(['3', 'from-3']));
  const back = putGripBack(putGripBack(both, '3').draft, 'from-3').draft;
  expect(readRuler(back.scale, scale).ghosts).toEqual([]);
});

it('keeps a drag between its neighbours, and says why a typed one isn’t taken', () => {
  const grip = readRuler(scale, scale).grips.find(({ key }) => key === '3');
  expect(typeGrip(draft, '3', String(grip?.high)).problem).toBe('');
  const over = typeGrip(draft, '3', '100');
  expect(over.problem).not.toBe('');
  expect(over.draft.scale).toEqual(scale);
});

it('takes a preset into the draft', () => {
  expect(readRuler(takePreset(draft, 'bc').scale, scale).ghosts.length).toBeGreaterThan(0);
});
