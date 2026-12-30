/** Tests of the old computer app (teacher/), from tests/fill-undo-cells.test.js. They go with it. */
import { assignAll } from './helpers/assign-sources.js';

describe('the fills undo through restoreScoreCells', () => {
  const src = assignAll();

  // Through Grader.undo since S1-T3; tests/grader.test.js holds that undo
  // calls restoreScoreCells with the same arguments.
  it('no Undo puts back a whole copy of the class', () => {
    expect(src).not.toContain('saveScores(cid, prevScores)');
    expect(src.split('Grader.undo(cid, prevScores, filled)').length - 1).toBe(4);
  });
});
