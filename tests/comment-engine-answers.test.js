/**
 * What the comment engine writes for three made-up classes (tests/helpers/comment-engine-classes.js), kept as text, so
 * a change to the engine that isn't meant to change a sentence can be seen not to. Made from the engine as it was
 * before it could run without a page. A sentence of the bank reworded on purpose shows here as a plain difference:
 * read it, then run this file again with --update after its name.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { draftClass, dropClasses, seedClasses } from './helpers/comment-engine-classes.js';

const was = globalThis.courseToday;
let cids;
beforeAll(() => {
  localStorage.clear();
  cids = seedClasses();
});
afterAll(() => {
  dropClasses();
  globalThis.courseToday = was;
});

it('writes the same sentences for every student, on a first report and a second', async () => {
  // Empty of what classmates were given, as a page just opened is.
  const { CommentBank: engine } = await import('../shared/comment-bank-engine.ts?answers');
  const lines = [];
  for (const cid of cids)
    for (const report of [1, 2])
      for (const { who, presses } of draftClass(engine, cid, report)) {
        lines.push(`${cid} · Report ${report} · ${who}`);
        // Report 1's first press, and Report 2's fourth: Generate Again three times over.
        lines.push(presses[report === 1 ? 0 : 3].text, '');
      }
  await expect(lines.join('\n')).toMatchFileSnapshot('./fixtures/comment-engine-answers.txt');
});
