/** Tests of the old computer app (teacher/), from tests/one-rule-best-strongest.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RQ = ReportQuestionnaire;

describe('the best piece, Strongest and Growing agree everywhere', () => {
  let cid, saved;
  beforeAll(() => {
    saved = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
    seedIfNeeded();
    cid = 'sci8';
    setActiveTerm(cid, 2);
  });
  afterAll(() => {
    setActiveTerm(cid, null);
    window.isDemoMode = saved;
    localStorage.clear();
  });

  it('At a Glance names the best piece, and tags Strongest and Next step, as the comment has them', () => {
    const students = getStudents(cid);
    expect(students.length).toBeGreaterThan(3);
    let named = 0;
    students.forEach(st => {
      const f = CommentBank.facts(cid, st, ReportBlocks.getTermId());
      expect(RQ.bestPiece(f)).toBe(CommentBank.bestPieceOf(f));
      const strong = CommentBank.strongestOf(f.comps)[0];
      const next = CommentBank.nextStepOf(f.comps);
      const tags = RQ.skillTags(f.comps);
      if (strong) expect(tags[strong.id]).toBe('Strongest');
      if (next) expect(tags[next.id]).toBe('Next step');
      if (strong || next) named++;
    });
    expect(named).toBeGreaterThan(0);
  });
});
