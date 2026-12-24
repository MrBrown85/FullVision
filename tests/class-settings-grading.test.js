/**
 * Class Settings' Grading tab: what it asks before Save names each grade the save then moves, on classes fast-check makes
 * up, and its ruler keeps today's rules (teacher/cm-pts-model.ts, until the old page goes).
 */
import './setup.js';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { movesOfPercent, readPercentSetup, savePercent, undoScale } from '../data-api/percentSetup.ts';
import {
  addCategory,
  canSavePercent,
  changeCategory,
  changeOf,
  editPercent,
  moveWork,
  rebasePercent,
  setScale,
  setWhole,
  splitWeights,
  workIn,
} from '../features/class-settings/model/percentDraft.ts';
import { askPercent } from '../features/class-settings/model/percentWords.ts';
import { editScale, presetScale, STEPS } from '../features/class-settings/model/scale.ts';
import { askThenSave, madeUpClass, seedClass } from './helpers/class-with-grades.js';

const RUNS = Number(process.env.FC_RUNS) || 80;
const LONG = { timeout: 60000 + RUNS * 200 };

const handle = fc.oneof(
  fc.constantFrom(...STEPS).map(step => ({ step })),
  fc.constantFrom(2, 3, 4).map(level => ({ level })),
);
const typed = fc.oneof(
  fc.double({ min: -5, max: 110, noNaN: true }).map(value => value.toFixed(2)),
  fc.constantFrom('', 'x', '73', '91.7'),
);
const presses = fc.array(fc.oneof(fc.record({ handle, typed }), fc.constantFrom('bc', 'match', 'reset')), {
  maxLength: 6,
});
const pressed = (scale, press) =>
  typeof press === 'string' ? presetScale(press, scale) : editScale(scale, press.handle, press.typed).scale;

it(`asks about each grade Save then moves, on ${RUNS} made-up classes (V20, U28, U29)`, LONG, async () => {
  let moved = 0;
  const same = fc.asyncProperty(madeUpClass, presses, fc.boolean(), fc.nat(100), async (made, list, isWhole, split) => {
    let change;
    const { moves } = await askThenSave(
      made,
      cid => {
        let draft = setWhole(editPercent(cid), isWhole);
        for (const press of list) draft = setScale(draft, pressed(draft.scale, press));
        // The two seeded categories total 60, so the first save has to bring them to 100.
        const [one, two] = draft.categories;
        draft = changeCategory(changeCategory(draft, one.id, { weight: 40, mode: 'percent' }), two.id, { weight: 60 });
        draft = moveWork(cid, splitWeights(draft, 0, split), null, one.id);
        expect(canSavePercent(draft)).toBe(true);
        change = changeOf(draft);
        return movesOfPercent(cid, change);
      },
      cid => savePercent(cid, change),
    );
    moved += moves.length ? 1 : 0;
  });
  await fc.assert(same, { numRuns: RUNS });
  expect(moved).toBeGreaterThan(0);
});

it('the ruler takes and refuses what today’s does (V4, V10, V11, V16-V18)', async () => {
  const { CmPtsModel: today } = window;
  const old = ({ starts, percents }) =>
    today.build({ 1: 0, 2: starts[0], 3: starts[1], 4: starts[2] }, { ...percents });
  await fc.assert(
    fc.asyncProperty(presses, async list => {
      let scale = presetScale('reset', { starts: [50, 73, 86], percents: {} });
      for (const press of list) {
        const next = pressed(scale, press);
        const was = old(scale);
        const then =
          typeof press === 'string'
            ? today.preset(press, was)
            : (today.edit(
                was,
                press.handle.step
                  ? { kind: 'step', key: press.handle.step }
                  : { kind: 'edge', level: press.handle.level },
                press.typed,
              ).scale ?? was);
        // calc.js reads what is stored the same way whichever page wrote it.
        expect(today.values(old(next))).toEqual(today.values(then));
        expect(today.starts(old(next))).toEqual(today.starts(then));
        scale = next;
      }
    }),
    { numRuns: 300 },
  );
});

const [plain] = await fc.sample(madeUpClass, { numRuns: 1, seed: 3 });

it('saves the moved work and the whole list, and asks nothing when no grade moves', async () => {
  seedClass('list', { ...plain, size: 0 });
  let draft = editPercent('list');
  expect(canSavePercent(draft)).toBe(false);
  draft = addCategory(draft);
  const { id } = draft.categories.at(-1);
  draft = changeCategory(draft, id, { name: ' Labs ', weight: 40 });
  expect(canSavePercent(draft)).toBe(true);
  expect(askPercent('list', draft)).toBeNull();
  await savePercent('list', changeOf(draft));
  expect(readPercentSetup('list').categories.map(({ name, weight }) => [name, weight])).toEqual([
    ['Cat 0', 0],
    ['Cat 1', 60],
    ['Labs', 40],
  ]);
  expect(workIn('list', editPercent('list'), null).length).toBe(
    getAssessments('list').filter(({ categoryId }) => !categoryId).length,
  );
});

it('never writes over another device’s scale: what was typed is said, and Undo leaves a newer one (V22, V23)', async () => {
  seedClass('two', { ...plain, scale: undefined });
  const draft = setScale(editPercent('two'), presetScale('bc', editPercent('two').scale));
  const before = draft.saved.scale;
  saveCourseConfig('two', {
    ...getCourseConfig('two'),
    gradingScale: {
      boundaries: DEFAULT_GRADING_SCALE.boundaries,
      percents: { 1: 30, 2: 50, 3: 75, 4: 100 },
      labels: null,
    },
  });
  const now = rebasePercent(draft, readPercentSetup('two'));
  expect(now.lost.scale[0]).toBe('1: 25% → 45%.');
  expect(now.draft.scale.percents['1']).toBe(30);
  expect(undoScale('two', draft.scale, before)).toBe(false);
  await savePercent('two', { categories: null, moves: [], isWhole: null, scale: draft.scale });
  expect(undoScale('two', draft.scale, before)).toBe(true);
  expect(readPercentSetup('two').scale).toEqual(before);
});
