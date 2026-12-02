/**
 * The teacher's Maximum Length on Record Here (s/rec-limit.js): a warning only (Colin, Dec 2: "Yes, warn only").
 * The words, and what counts toward the limit: the length card's rule (s/rec-home.js), plus parts still going up,
 * less the part being recorded again. The screen and its clock are e2e/student-recording-limit.spec.js.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const { ctx } = openStudentPage({ store: { 'fv-build-recordings': '1' } });
const L = ctx.RecLimit;
const MIN = 60000;

const part = (id, by, ms) => ({ id, name: '', by, speakers: [by], ms, keep: [[0, ms]], peaks: [], state: 'ready' });

describe('RecLimit.words', () => {
  it('before the last 20 seconds: the limit, or what is left when earlier parts count', () => {
    expect(L.words(5 * MIN, 0, 0)).toEqual({ kind: 'under', text: 'Up to 5 min', say: '' });
    expect(L.words(5 * MIN, 0, 4 * MIN + 39999).text).toBe('Up to 5 min');
    expect(L.words(8 * MIN, 4 * MIN + 52000, 0).text).toBe('3 min 8 sec left');
    expect(L.words(8 * MIN, 5 * MIN, 0).text).toBe('3 min left');
    expect(L.words(8 * MIN, 7 * MIN + 15000, 0).text).toBe('45 sec left');
  });

  it('the last 20 seconds count down, said once by the page', () => {
    expect(L.words(5 * MIN, 0, 4 * MIN + 40000)).toEqual({
      kind: 'soon',
      text: '20 seconds left',
      say: '20 seconds left',
    });
    expect(L.words(5 * MIN, 0, 4 * MIN + 50000).text).toBe('10 seconds left');
    expect(L.words(5 * MIN, 0, 5 * MIN - 1).text).toBe('1 second left');
  });

  it('at the limit and past it: the limit reached, how far past, and that the student can keep going', () => {
    const at = L.words(5 * MIN, 0, 5 * MIN);
    expect(at).toEqual({
      kind: 'over',
      text: 'You reached 5 min. You can keep going.',
      say: 'You reached 5 min. You can keep going.',
    });
    expect(L.words(5 * MIN, 0, 5 * MIN + 59999).text).toBe('You reached 5 min. You can keep going.');
    expect(L.words(5 * MIN, 0, 6 * MIN).text).toBe('1 min past 5 min. You can keep going.');
    expect(L.words(5 * MIN, 0, 7 * MIN + 30000).text).toBe('2 min past 5 min. You can keep going.');
    // Earlier parts past the limit already: over from the start.
    expect(L.words(5 * MIN, 6 * MIN, 0).text).toBe('1 min past 5 min. You can keep going.');
  });
});

describe('RecLimit.of', () => {
  const rec = (per, parts) => ({ targetMs: 5 * MIN, targetPer: per, me: 'me', parts });
  const parts = [part('a', 'me', MIN), part('b', 'jk', 2 * MIN), part('c', 'me', 30000)];

  it('no limit: null', () => {
    expect(L.of({ rec: { targetMs: null, targetPer: 'all', me: 'me', parts } })).toBe(null);
  });

  it('In All counts everyone; Each Student counts the student’s own parts', () => {
    expect(L.of({ rec: rec('all', parts) })).toEqual({ limit: 5 * MIN, before: 3 * MIN + 30000 });
    expect(L.of({ rec: rec('each', parts) })).toEqual({ limit: 5 * MIN, before: MIN + 30000 });
  });

  it('a part still going up counts once: by its take, then by its saved part once the list has it', () => {
    // Going up: the take counts.
    expect(L.of({ rec: rec('all', parts), uploads: [{ take: { ms: 45000 } }] }).before).toBe(3 * MIN + 30000 + 45000);
    // Saved, its trim not finished, the upload still listed: the part in the list counts, the take does not.
    const saved = parts.concat([part('n', 'me', 45000)]);
    expect(L.of({ rec: rec('all', saved), uploads: [{ take: { ms: 45000 }, partId: 'n' }] }).before).toBe(
      3 * MIN + 30000 + 45000,
    );
  });

  it('a part recorded again counts once between its move and its delete', () => {
    // The new part saved and moved into 'b's place; 'b' not yet deleted, the upload still listed.
    const both = parts.concat([part('n', 'jk', 50000)]);
    const uploads = [{ take: { ms: 50000 }, replaces: 'b', partId: 'n' }];
    expect(L.of({ rec: rec('all', both), uploads }).before).toBe(MIN + 30000 + 50000);
  });

  it('a part recorded again does not count; parts still going up do', () => {
    expect(L.of({ rec: rec('all', parts), replacing: 'b' }).before).toBe(MIN + 30000);
    const uploads = [{ take: { ms: 45000 }, replaces: 'a' }];
    expect(L.of({ rec: rec('all', parts), uploads }).before).toBe(2 * MIN + 30000 + 45000);
  });
});
