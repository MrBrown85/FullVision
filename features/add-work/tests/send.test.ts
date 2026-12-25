import { beforeEach, expect, it, vi } from 'vitest';
import type { Sent } from '../../../data-api/sendWork.ts';
import { sendPages, setOnPaper } from '../../../data-api/sendWork.ts';
import { fileReadFor, NO_FILES, paperPressed } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { NOT_RUN } from '../model/run.ts';
import { countOf, sendAll } from '../model/send.ts';
import { noticed } from '../model/where.ts';
import { writesOf } from '../model/writes.ts';
import { inNow } from './adding.ts';
import { ash, file, maple, PLACES, river } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn(), sendPages: vi.fn(), setOnPaper: vi.fn() }));
beforeEach(() => inNow.clear());

it('stops at a full class with every file still here, and keeps On Paper that wasn’t saved (R2 R5)', async () => {
  const files = [ash, maple].reduce((pile, who, at) => fileReadFor(pile, file(`f${at}`), who), NO_FILES);
  let now: Adding = { pile: noticed(PLACES, paperPressed(files, river)), run: NOT_RUN };
  const refusal: Sent = { state: 'refused', why: 'class_full', room: 0, upload: '' };
  vi.mocked(sendPages).mockResolvedValue(refusal);
  vi.mocked(setOnPaper).mockResolvedValue(false);
  const writes = writesOf(PLACES, now, 'all');
  expect(countOf(writes)).toBe(3);
  const steps: string[] = [];
  await sendAll(writes, new Map(), next => {
    now = next(now);
    if (now.run.step) steps.push(`${now.run.step.now} of ${now.run.step.all}`);
  });
  expect(sendPages).toHaveBeenCalledTimes(1);
  expect(new Set(steps)).toEqual(new Set(['1 of 3', '2 of 3', '3 of 3']));
  expect(now.pile.files.map(({ id }) => id)).toEqual(['f0', 'f1']);
  expect([now.pile.onPaper, now.run.onPaper, now.run.isPaperLost]).toEqual([[river], [], true]);
});
