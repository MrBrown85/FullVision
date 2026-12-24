import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { NOTHING_ASKED, searchFor } from '../model/asked.ts';
import { NOTHING_BULK, orderSorted, pressSort, pressTick, pressTickAll, readBulk } from '../model/bulk.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('a change reaches only the ticked rows that are shown, and a hidden one keeps its tick (Colin, 2026-12-23)', () => {
  const { rows } = readBulk(classId, NOTHING_ASKED, NOTHING_BULK);
  const all = pressTickAll(NOTHING_BULK, rows, true);
  const found = readBulk(classId, searchFor(NOTHING_ASKED, 'quiz'), all);
  expect(found.ticked).toEqual(['points']);
  expect(readBulk(classId, NOTHING_ASKED, all).ticked).toHaveLength(rows.length);
});

it('Shift ticks the run between, and a sort turns round on a second press (I13 I17)', () => {
  const { rows } = readBulk(classId, NOTHING_ASKED, NOTHING_BULK);
  const [first, , , fourth] = rows;
  if (!first || !fourth) throw new Error('No rows.');
  const one = pressTick(NOTHING_BULK, rows, first.id, true, false);
  expect(pressTick(one, rows, fourth.id, true, true).ticked).toHaveLength(4);
  const up = pressSort(NOTHING_BULK, 'title');
  expect(orderSorted(classId, pressSort(up, 'title'))).toEqual([...orderSorted(classId, up)].reverse());
});
