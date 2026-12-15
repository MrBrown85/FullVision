/**
 * Edit a Part's Done with a split (s/rec-edit-split.js, RecEditSplit.save), when the split lands but its answer is
 * lost and the student presses Done again: the retry asks only for the same split, so the stretch the split took off
 * is never put back on the first half and no second of sound plays twice. Through the live half and the real
 * student-submit handler (tests/helpers/fake-rec-database.js answers as rec_part_update and rec_part_split do; the
 * same sequence against the real functions on PostgreSQL 17 is split_part.py's `retry` scenario), and in Demo Mode.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import { fakeRecWorld } from './helpers/fake-rec-database.js';

const load = file => runInThisContext(appSource(file), { filename: file });
const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);

/** Every kept millisecond of the recording, in play order: each part's kept ranges laid end to end. */
const played = rec => rec.parts.flatMap(p => p.keep.map(r => [r[0], r[1]]));
const total = ranges => ranges.reduce((n, r) => n + r[1] - r[0], 0);
const overlaps = ranges =>
  ranges.some((a, i) => ranges.some((b, j) => i < j && Math.max(a[0], b[0]) < Math.min(a[1], b[1])));

/** A page whose answers can be lost: `lose(route)` drops the next answer to that route after the server acted. */
function livePage(world) {
  const handle = makeHandler({ region: 'ca-central-1', ipKey: 'k', store: world.store, db: world.db, log: () => {} });
  const lost = new Set();
  const asked = [];
  window.StudentPage = {
    askClass: async (route, body) => {
      asked.push(route);
      const res = await handle(
        new Request(URL_, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://fullvision.ca',
            'cf-connecting-ip': '203.0.113.7',
          },
          body: JSON.stringify(Object.assign({ route, session: PHONE, enrollment_id: world.me }, body)),
        }),
      );
      const out = await res.json();
      if (lost.delete(route)) return { ok: false, error: 'network' };
      return out;
    },
  };
  return { lose: route => lost.add(route), asked };
}

describe('Done again after a split whose answer was lost', () => {
  beforeAll(() => {
    ['s/rec-data-files.js', 's/rec-data-split.js', 's/rec-data.js', 's/rec-shape.js', 's/rec-words.js'].forEach(load);
    ['s/rec-data-live.js', 's/rec-edit-split.js'].forEach(load);
  });

  it('live: the retry asks only for the split; each stretch of sound plays once', async () => {
    location.hash = '';
    const world = fakeRecWorld();
    const page = livePage(world);
    const part = world.stored(world.me);
    const R = { aid: world.piece };
    const E = { id: part, keep: [[0, 60000]], split: 25000 };
    page.lose('rec-part-split');
    await expect(RecEditSplit.save(R, E)).rejects.toThrow('network');
    expect(page.asked).toEqual(['rec-part-update', 'rec-part-split']);
    await RecEditSplit.save(R, E);
    expect(page.asked).toEqual(['rec-part-update', 'rec-part-split', 'rec-part-split']);
    const rec = await RecData.load(world.piece);
    expect(rec.parts.map(p => p.keep)).toEqual([[[0, 25000]], [[25000, 60000]]]);
    expect(overlaps(played(rec))).toBe(false);
    expect(total(played(rec))).toBe(60000);
  });

  it('live: a lost answer to the kept ranges (before any split) sends both again, and the split is made once', async () => {
    const world = fakeRecWorld();
    const page = livePage(world);
    const part = world.stored(world.me);
    const E = { id: part, keep: [[2000, 60000]], split: 30000 };
    page.lose('rec-part-update');
    await expect(RecEditSplit.save({ aid: world.piece }, E)).rejects.toThrow('network');
    await RecEditSplit.save({ aid: world.piece }, E);
    const rec = await RecData.load(world.piece);
    expect(rec.parts.map(p => p.keep)).toEqual([[[2000, 30000]], [[30000, 60000]]]);
  });

  it('Demo Mode: the same', async () => {
    location.hash = '#demo-card-rec';
    const D = window.RecData;
    const aid = D.demo('draft');
    const split = D.splitPart;
    let drop = true;
    D.splitPart = vi.fn(async (...a) => {
      const r = await split(...a);
      if (drop) {
        drop = false;
        throw new Error('network');
      }
      return r;
    });
    try {
      const E = { id: 'dp-1', keep: [[0, 160000]], split: 60000 };
      await expect(RecEditSplit.save({ aid }, E)).rejects.toThrow('network');
      await RecEditSplit.save({ aid }, E);
      const rec = await D.load(aid);
      expect(rec.parts.length).toBe(3);
      expect(overlaps(played(rec).slice(0, 2))).toBe(false);
      expect(rec.parts.slice(0, 2).map(p => p.keep)).toEqual([[[0, 60000]], [[60000, 160000]]]);
    } finally {
      D.splitPart = split;
      location.hash = '';
    }
  });
});
