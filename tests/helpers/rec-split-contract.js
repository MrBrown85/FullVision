/**
 * Split Here's contract (RecData.splitPart), one suite run against both halves of the seam: Demo Mode
 * (tests/rec-split-contract.test.js) and the live half through the real student-submit handler with a database that
 * answers as migrations/2026120203_split_recording_part.sql does (tests/rec-split-contract-live.test.js). The SQL
 * itself is rehearsed on PostgreSQL 17 (migrations/local-test/split_part.py).
 *
 * A world gives:
 *   D               RecData, in that half
 *   aid             the piece
 *   start()         a fresh recording in a group of two (me and a partner), as on a later visit: one part of mine
 *                   recorded earlier (60 s, its file stored), and one of the partner's. Resolves { mine, partners }.
 *   record()        a new part of mine, its file stored (a "commercial"). Resolves its id.
 *   fileOf(id)      the stored file a part plays (an opaque key); a Promise
 *   kept(key)       true while that file is kept (not queued for deletion, not let go); a Promise
 *   send()          the recording sent (and held)
 */
import { expect, it } from 'vitest';

const ids = rec => rec.parts.map(p => p.id);
const keepOf = (rec, id) => rec.parts.find(p => p.id === id).keep;
const key = () => crypto.randomUUID();
const codeOf = p =>
  p.then(
    () => 'resolved',
    e => e.message,
  );

export function describeSplitContract(makeWorld) {
  it('a part recorded on an earlier visit splits: the second half right after the first, the rest of the sound kept', async () => {
    const w = await makeWorld();
    const { mine, partners } = await w.start();
    const r = await w.D.splitPart(w.aid, mine, 25000, key());
    expect(r.first.id).toBe(mine);
    expect(r.first.keep).toEqual([[0, 25000]]);
    expect(r.second.keep).toEqual([[25000, 60000]]);
    expect(r.second.id).not.toBe(mine);
    expect(r.second.name).toBe('');
    const rec = await w.D.load(w.aid);
    expect(ids(rec)).toEqual([mine, r.second.id, partners]);
    expect(keepOf(rec, mine)).toEqual([[0, 25000]]);
    expect(keepOf(rec, r.second.id)).toEqual([[25000, 60000]]);
    // One file, never copied or uploaded again.
    expect(await w.fileOf(r.second.id)).toBe(await w.fileOf(mine));
    const urls = await w.D.urls(w.aid);
    expect(urls[mine]).toBeTruthy();
    expect(urls[r.second.id]).toBeTruthy();
  });

  it('a new part moves between the halves, and the recording plays in that order', async () => {
    const w = await makeWorld();
    const { mine, partners } = await w.start();
    const r = await w.D.splitPart(w.aid, mine, 30000, key());
    const ad = await w.record();
    await w.D.movePart(w.aid, ad, r.second.id);
    const rec = await w.D.load(w.aid);
    expect(ids(rec)).toEqual([mine, ad, r.second.id, partners]);
    const segs = RecordingModel.segments(rec.parts);
    expect(segs.map(s => s.part.id)).toEqual([mine, ad, r.second.id, partners]);
    expect(segs[0].to - segs[0].from).toBe(30000);
    expect(segs[2].to - segs[2].from).toBe(30000);
  });

  it("a partner's part is not split (only who recorded it changes its sound); my own part in the group is", async () => {
    const w = await makeWorld();
    const { mine, partners } = await w.start();
    expect(await codeOf(w.D.splitPart(w.aid, partners, 20000, key()))).toBe('not_yours');
    expect((await w.D.load(w.aid)).parts.length).toBe(2);
    expect(await codeOf(w.D.splitPart(w.aid, mine, 20000, key()))).toBe('resolved');
  });

  it('delete one half and the other still plays; delete both and the file goes', async () => {
    const w = await makeWorld();
    const { mine } = await w.start();
    const file = await w.fileOf(mine);
    const r = await w.D.splitPart(w.aid, mine, 20000, key());
    await w.D.deletePart(w.aid, mine);
    expect(await w.kept(file)).toBe(true);
    const urls = await w.D.urls(w.aid);
    expect(urls[r.second.id]).toBeTruthy();
    expect(Object.keys(urls)).not.toContain(mine);
    expect(ids(await w.D.load(w.aid))).toContain(r.second.id);
    await w.D.deletePart(w.aid, r.second.id);
    expect(await w.kept(file)).toBe(false);
  });

  it('the same request again answers the same two parts, and makes no third', async () => {
    const w = await makeWorld();
    const { mine } = await w.start();
    const k = key();
    const a = await w.D.splitPart(w.aid, mine, 25000, k);
    const b = await w.D.splitPart(w.aid, mine, 25000, k);
    expect(b.second.id).toBe(a.second.id);
    expect(b.replayed).toBe(true);
    expect((await w.D.load(w.aid)).parts.length).toBe(3);
  });

  it('a split less than a second from either end of what is kept is refused, and changes nothing', async () => {
    const w = await makeWorld();
    const { mine } = await w.start();
    for (const at of [500, 59500, 60000]) expect(await codeOf(w.D.splitPart(w.aid, mine, at, key()))).toBe('bad_split');
    const rec = await w.D.load(w.aid);
    expect(rec.parts.length).toBe(2);
    expect(keepOf(rec, mine)).toEqual([[0, 60000]]);
  });

  it('a sent recording is not split', async () => {
    const w = await makeWorld();
    const { mine } = await w.start();
    await w.send();
    expect(await codeOf(w.D.splitPart(w.aid, mine, 20000, key()))).toBe('locked');
  });
}
