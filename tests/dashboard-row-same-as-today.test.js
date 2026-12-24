/** The new Dashboard's row (features/dashboard/model/rowFit.ts) against today's (teacher/dash-row-fit.ts), at many sizes. It goes when the old page does. */
import './setup.js';
import { expect, it } from 'vitest';
import { fitRow, recentRows } from '../features/dashboard/model/rowFit.ts';
import { DashRowFit } from '../teacher/dash-row-fit.ts';

it('gives the row and its tiles the sizes today’s page does (D1 D3 D4)', () => {
  for (const windowHeight of [620, 800, 900, 1200, 1600])
    for (const across of [480, 760, 1100])
      for (const bulletins of ['none', 'strip', 'rows', 'notes'])
        for (const inbox of ['stacks', 'fill', 'quiet'])
          for (const [units, upcoming, questions, hasReturn] of [
            [1, 5, 0, false],
            [5, 0, 1, true],
            [14, 3, 4, true],
          ]) {
            const stacks = { across, units, upcoming, questions, hasReturn };
            const now = fitRow({ windowHeight, top: 250, bulletins, inbox, stacks });
            const before = DashRowFit.plan({
              screenH: DashRowFit.screenHeight(windowHeight, 250),
              compNat: 0,
              bul: bulletins,
              kind: inbox,
              IW: across,
              units,
              upcoming,
              qn: questions,
              hasReturn,
            });
            expect([now.height, now.inboxHeight]).toEqual([before.rowH, before.slotH]);
            expect(now.stacks && [now.stacks.pageHeight, now.stacks.cardWidth, now.stacks.lines]).toEqual(
              before.inbox && [before.inbox.pageH, before.inbox.cardW, before.inbox.lines],
            );
            expect(now.stacks?.upcoming).toBe(before.inbox?.ghosts);
          }
  expect(recentRows(420, 2, true)).toBe(DashRowFit.recentRows(420, 12, 2, true));
});
