/**
 * The iPhone teacher app's grade math (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/
 * 2026-12-19-teacher-app-grade-math.md): the phone page's data layer and shared/calc.ts, packed by
 * scripts/build-teacher-math.mjs and run with only what the phone's JavaScript engine has, give every grade in
 * tests/fixtures/golden-grades.json, for Demo Mode's class made by the pack's own seed and for a class loaded as the
 * server sends it (get_class_bundle).
 */
import { describe, expect, it } from 'vitest';
import { FROZEN_AT } from './helpers/golden-grades.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { syntheticClass } from './eval-fixture.js';
import { addGoldenReaders, golden, runPack } from './helpers/teacher-math-pack.js';

const SLOW = 180_000;
// Demo Mode's two sample recordings (shared/seed-recordings.ts, DEMO_REC_SOLO and DEMO_REC_GROUP).
const RECORDINGS = ['sci8a22', 'sci8a23'];

describe('the teacher app pack', () => {
  it(
    "gives Demo Mode's golden grades from its own seed",
    async () => {
      const { ctx } = await runPack({ now: FROZEN_AT });
      ctx.FullVisionTeacher.startDemo(JSON.stringify(newBankIndex(['SCI8'])));
      addGoldenReaders(ctx);
      // As the golden file is made (tests/helpers/golden-grades.js, loadDemoClass): the two sample quizzes and the two
      // sample recordings hold no score and are not part of the class these grades pin.
      const pinned = ctx.getAssessments('sci8').filter(a => !/^sci8-quiz-/.test(a.id) && !RECORDINGS.includes(a.id));
      ctx.saveAssessments('sci8', pinned);
      const now = ctx.canonical(ctx.recordClass('sci8').record, '');
      expect(ctx.differences(golden('demo-science-8'), JSON.parse(JSON.stringify(now)))).toEqual([]);
    },
    SLOW,
  );

  it(
    'gives the golden grades for a class loaded as the server sends it',
    async () => {
      const { ctx } = await runPack({ now: FROZEN_AT });
      const bundle = syntheticClass();
      const cid = ctx.FullVisionTeacher.loadClass(JSON.stringify(bundle.gradebook.course), JSON.stringify(bundle));
      addGoldenReaders(ctx);
      const now = ctx.canonical(ctx.recordClass(cid).record, '');
      expect(ctx.differences(golden('eval-history-12'), JSON.parse(JSON.stringify(now)))).toEqual([]);
    },
    SLOW,
  );
});
