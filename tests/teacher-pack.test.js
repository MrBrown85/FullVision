/**
 * The iPhone teacher app's engine (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/
 * 2026-12-19-teacher-app-web-data-layer.md): the phone page's data layer and shared/calc.ts, packed by
 * scripts/build-teacher-pack.mjs and run with only what the app gives Apple's JavaScript engine.
 * - Its grades are the golden grades (tests/fixtures/golden-grades.json), for Demo Mode's class made by the web's own
 *   Demo Mode and for a class loaded from the server as the web page loads it.
 * - A mark saved offline is kept through a restart and sent once when the phone is back online; in Demo Mode it is
 *   kept and nothing is sent.
 */
import { describe, expect, it } from 'vitest';
import { FROZEN_AT } from './helpers/golden-grades.js';
import { syntheticClass } from './eval-fixture.js';
import { addGoldenReaders, fakeHost, golden, openApp, runPack, serverWith, settle } from './helpers/teacher-pack.js';

// Demo Mode's two sample recordings (shared/seed-recordings.ts, DEMO_REC_SOLO and DEMO_REC_GROUP).
const RECORDINGS = ['sci8a22', 'sci8a23'];
const MARK = ['2026-12-19', 'summative', ''];
// Demo Mode: no one signed in, and any request is a fault.
function demoHost() {
  const host = fakeHost();
  host.signedIn = false;
  return host;
}

function gradesDiffer(ctx, cid, name) {
  addGoldenReaders(ctx);
  const now = ctx.canonical(ctx.recordClass(cid).record, '');
  return ctx.differences(golden(name), JSON.parse(JSON.stringify(now)));
}

// A cell scored by competency: the first piece of work with no rubric (a rubric piece is scored by its criteria).
const firstCell = (ctx, cid) => {
  const a = ctx.getAssessments(cid).find(x => !x.rubricId && !ctx.isPointsScored(x));
  return { sid: ctx.getStudents(cid)[0].id, aid: a.id, tid: a.tagIds[0] };
};
const scoreOf = (ctx, cid, { sid, aid, tid }) =>
  (ctx.getScores(cid)[sid] || []).find(e => e.assessmentId === aid && e.tagId === tid);

describe('the teacher app engine', () => {
  it("gives Demo Mode's golden grades from the web's own seed", async () => {
    const { ctx } = await runPack({ now: FROZEN_AT, host: demoHost() });
    // Seeded as the golden file seeds it (tests/helpers/golden-grades.js, loadDemoClass), straight into the cache, so
    // its readers can turn the class's switches; the app's own start is the next test's.
    ctx.startDemoMode();
    ctx.CURRICULUM_INDEX = ctx._CURRICULUM_DATA;
    ctx.seedIfNeeded();
    // As the golden file is made (tests/helpers/golden-grades.js, loadDemoClass): the sample quizzes and recordings
    // hold no score and are not part of the class these grades pin.
    ctx.saveAssessments(
      'sci8',
      ctx.getAssessments('sci8').filter(a => !/^sci8-quiz-/.test(a.id) && !RECORDINGS.includes(a.id)),
    );
    expect(gradesDiffer(ctx, 'sci8', 'demo-science-8')).toEqual([]);
  });

  it('gives the golden grades for a class loaded from the server', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const { ctx } = await runPack({ now: FROZEN_AT, host: serverWith(bundle) });
    await openApp(ctx, cid);
    expect(gradesDiffer(ctx, cid, 'eval-history-12')).toEqual([]);
  });

  it('keeps a mark saved offline through a restart and sends it once, back online', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const storage = new Map();
    const first = (await runPack({ storage, host })).ctx;
    await openApp(first, cid);
    host.online = false;
    first.FullVisionTeacher.setOnline(false);
    const cell = firstCell(first, cid);
    first.upsertScore(cid, cell.sid, cell.aid, cell.tid, 3, ...MARK);
    await settle(50);

    const again = (await runPack({ storage, host })).ctx;
    again.FullVisionTeacher.setOnline(false);
    await openApp(again, cid);
    expect(scoreOf(again, cid, cell).score).toBe(3);
    expect(again.v2Queue.stats().queued).toBeGreaterThan(0);

    const sent = host.requests.length;
    host.online = true;
    again.FullVisionTeacher.setOnline(true);
    for (let i = 0; i < 60 && again.v2Queue.stats().queued > 0; i++) await settle(50);
    expect(again.v2Queue.stats().queued).toBe(0);
    const marks = host.requests.slice(sent).filter(r => r.path === '/rest/v1/rpc/upsert_tag_score');
    expect(marks.map(r => r.body)).toEqual([
      expect.objectContaining({ p_enrollment_id: cell.sid, p_assessment_id: cell.aid, p_tag_id: cell.tid, p_value: 3 }),
    ]);
  });

  it('keeps a mark in Demo Mode through a restart and sends nothing', async () => {
    const storage = new Map();
    const host = demoHost();
    const first = (await runPack({ storage, host })).ctx;
    await first.FullVisionTeacher.startDemo();
    const cell = firstCell(first, 'sci8');
    const before = scoreOf(first, 'sci8', cell);
    const level = before && before.score === 2 ? 3 : 2;
    const ok = first.upsertScore('sci8', cell.sid, cell.aid, cell.tid, level, ...MARK);

    const again = (await runPack({ storage, host })).ctx;
    await openApp(again, 'sci8');
    expect(again.isDemoMode()).toBe(true);
    expect(scoreOf(again, 'sci8', cell).score).toBe(level);
    expect(again.v2Queue.stats().queued).toBe(0);
    expect(host.requests).toEqual([]);
  });
});
