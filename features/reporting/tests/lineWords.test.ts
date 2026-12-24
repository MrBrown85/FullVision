import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { menuTip } from '../model/lineWords.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);
const line = (isOn: boolean, isUsed = false) => ({ id: 'a', text: 'A.', isOn, isUsed, fits: '' });

it('says why a comment has no support line: nothing ticked, none fits, or left out (J12)', () => {
  const tip = (choices: ReturnType<typeof line>[], isLeftOut = false) =>
    menuTip(madeDesk(), 'support', { choices, isLeftOut });
  expect(tip([line(false)])).toMatch(/^Tick the support lines/);
  expect(tip([line(true)])).toMatch(/^None of the ticked lines fits Noor/);
  expect(tip([line(true)], true)).toMatch(/^Left out of this comment/);
  expect(tip([line(true, true)])).toMatch(/^Pick the support line for Noor/);
});
