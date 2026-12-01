/**
 * The contract of window.TakeSync, the seam through which a take is saved to the server as it is recorded
 * (docs/plans/audio-submissions-plan.md, "A take is saved to the server as it is recorded"; s/take-sync.js). One list
 * of every method, argument, result field, unit and refusal code, and one suite that any half must pass: the Demo half
 * now (tests/take-contract.test.js), the live half against the real handler when it lands. Both halves are held to
 * the same behaviour, so a screen written against the Demo half works live.
 *
 * Units: `ms` is whole milliseconds, sizes are bytes, times are ISO strings ("2026-12-01T18:30:00.000Z"), piece
 * numbers (`seq`) count from 0.
 *
 * A harness (what describeTakeContract's `make()` returns) wraps one half:
 *   sync                 a TakeSync signed in as student STUDENT
 *   reopen(student?)     a new TakeSync on the SAME device (its store and its device id), as a new session or reload
 *                        (memory empty)
 *   other(student?)      a new TakeSync on ANOTHER device: its own empty store and its own device id
 *   otherDevice()        a new TakeSync for STUDENT with its OWN empty device store (the server's copy is shared)
 *   network(on)          every call to the server fails when off ('network')
 *   expireLinks()        every upload link handed out so far has run out
 *   server               { pieces(aid, student) -> number[], blob(aid, seq, student), takes(student) -> count,
 *                          puts() -> [{ seq, keepalive }], linkCalls() -> count }
 *   deviceKeys()         Promise<string[]>: the take pieces this device still holds
 *   advance(ms)          Promise: lets time pass and every waiting retry run (vi.advanceTimersByTimeAsync)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
export const STUDENT = 'stu-1';
export const AID = 'work-1';
const MIME = 'audio/webm';

/** Every method of TakeSync, its arguments and what it gives back. */
export const METHODS = {
  as: { args: ['studentId'], returns: 'nothing' },
  begin: { args: ['aid', '{ mime }'], returns: 'Take' },
  push: { args: ['take', 'seq', 'blob', 'ms'], returns: 'nothing (never throws)' },
  flush: { args: ['take'], returns: 'Promise<number>: pieces still unsent' },
  closing: { args: ['take'], returns: 'nothing (keepalive send)' },
  kept: { args: ['take'], returns: 'nothing: deletes the server copy and the unsent pieces' },
  dropped: { args: ['take'], returns: 'nothing: the same as kept' },
  unfinished: { args: ['aid'], returns: 'Promise<Unfinished | null>' },
  recover: { args: ['aid'], returns: 'Promise<{ blob, mime, ms } | null>' },
  carry: { args: ['(none)'], returns: 'Promise<{ queued, wiped }>' },
  status: { args: ['take'], returns: '{ queued, sent, refused, started, waiting }' },
  signedOut: { args: ['(none)'], returns: 'nothing' },
  kick: { args: ['(none)'], returns: 'nothing' },
  useDemo: { args: ['true | false | null'], returns: 'nothing' },
  lose: { args: ['(none)'], returns: 'Promise' },
};

export const LIMITS = {
  intervalMs: 10000,
  pieceMaxBytes: 262144,
  maxPieces: 1100,
  elsewhereMs: 60000,
  keepUnsentMs: 24 * 60 * 60 * 1000,
  linkBatch: 60,
  linkLifeMs: 900000,
};

/** What unfinished() rejects with (a code in Error.message) and what status().refused carries. */
export const REJECTIONS = ['network', 'session_ended'];
export const PIECE_REFUSALS = ['piece_too_big', 'piece_conflict', 'too_many_pieces'];

export function checkTake(t, where = 'take') {
  const f = (k, ok) => expect(ok ? '' : where + '.' + k).toBe('');
  f('id', typeof t.id === 'string' && t.id.length > 0);
  f('aid', typeof t.aid === 'string');
  f('mime', typeof t.mime === 'string');
  f('student', typeof t.student === 'string');
  f('startedAt', Number.isFinite(t.startedAt));
}

export function checkUnfinished(u, where = 'unfinished') {
  const f = (k, ok) => expect(ok ? '' : where + '.' + k).toBe('');
  expect(Object.keys(u).sort()).toEqual(['elsewhere', 'lastAt', 'mime', 'ms', 'pieces', 'takeId']);
  f('takeId', typeof u.takeId === 'string' && u.takeId.length > 0);
  f('pieces', Number.isInteger(u.pieces) && u.pieces > 0);
  f('ms', Number.isInteger(u.ms) && u.ms >= 0);
  f('mime', typeof u.mime === 'string');
  f('lastAt', typeof u.lastAt === 'string' && ISO.test(u.lastAt));
  f('elsewhere', typeof u.elsewhere === 'boolean');
}

export function checkStatus(s, where = 'status') {
  const f = (k, ok) => expect(ok ? '' : where + '.' + k).toBe('');
  expect(Object.keys(s).sort()).toEqual(['queued', 'refused', 'sent', 'started', 'waiting']);
  f('queued', Number.isInteger(s.queued) && s.queued >= 0);
  f('sent', Number.isInteger(s.sent) && s.sent >= 0);
  f(
    'refused',
    Array.isArray(s.refused) && s.refused.every(r => Number.isInteger(r.seq) && PIECE_REFUSALS.includes(r.code)),
  );
  f('started', typeof s.started === 'boolean');
  f('waiting', typeof s.waiting === 'boolean');
}

/** A blob of `n` bytes, each `fill`, so a joined run can be read back byte for byte. */
const bytes = (n, fill) => new Blob([new Uint8Array(n).fill(fill)], { type: MIME });
const read = async blob => Array.from(new Uint8Array(await blob.arrayBuffer()));

/** The suite. `make()` gives a fresh harness for each test. */
export function describeTakeContract(name, make) {
  describe(name + ': the TakeSync contract', () => {
    let h;
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date('2026-12-01T18:00:00.000Z') });
      h = make();
    });
    afterEach(() => vi.useRealTimers());

    const begin = (sync = h.sync, aid = AID) => sync.begin(aid, { mime: MIME });
    const pushAll = (sync, take, seqs, ms = 10000) => seqs.forEach(s => sync.push(take, s, bytes(4, s + 1), ms));

    it('has every method of the list, and begin gives a Take', () => {
      Object.keys(METHODS).forEach(m => expect(typeof h.sync[m], m).toBe('function'));
      expect(h.sync.limits).toEqual(LIMITS);
      const take = begin();
      checkTake(take);
      expect(take).toMatchObject({ aid: AID, mime: MIME, student: STUDENT });
      checkStatus(h.sync.status(take));
    });

    it('pieces sent in order land in order, and the take is found with its run, time and type', async () => {
      const take = begin();
      pushAll(h.sync, take, [0, 1, 2], 10000);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1, 2]);
      const u = await h.sync.unfinished(AID);
      checkUnfinished(u);
      // The device that recorded it: never elsewhere (Colin, Dec 1 2026: elsewhere means ANOTHER device).
      expect(u).toMatchObject({ pieces: 3, ms: 30000, mime: MIME, elsewhere: false });
      const rec = await h.sync.recover(AID);
      expect(rec).toMatchObject({ mime: MIME, ms: 30000 });
      expect(await read(rec.blob)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
      expect(rec.blob.type).toBe(MIME);
      expect(h.sync.status(take)).toMatchObject({ queued: 0, sent: 3, refused: [] });
    });

    it('a piece sent twice lands once and is not a refusal', async () => {
      const take = begin();
      pushAll(h.sync, take, [0, 0, 1]);
      await h.advance(0);
      h.sync.push(take, 0, bytes(4, 1), 10000); // again, after it landed
      await h.advance(60000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1]);
      expect(h.sync.status(take).refused).toEqual([]);
      expect((await h.sync.unfinished(AID)).pieces).toBe(2);
    });

    it('a missing middle piece: only the unbroken run is recovered, and the time is that run’s', async () => {
      const take = begin();
      pushAll(h.sync, take, [0, 1, 3, 4], 10000);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1, 3, 4]);
      const u = await h.sync.unfinished(AID);
      expect(u).toMatchObject({ pieces: 2, ms: 20000 });
      const rec = await h.sync.recover(AID);
      expect(rec.ms).toBe(20000);
      expect(await read(rec.blob)).toEqual([1, 1, 1, 1, 2, 2, 2, 2]);
    });

    it('pieces arriving out of order are joined in order', async () => {
      const take = begin();
      pushAll(h.sync, take, [2, 0, 1]);
      await h.advance(0);
      const rec = await h.other().recover(AID);
      expect(await read(rec.blob)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
      expect(rec.ms).toBe(30000);
    });

    it('links running out are asked for again, by the batch and when they expire', async () => {
      const take = begin();
      pushAll(
        h.sync,
        take,
        Array.from({ length: 130 }, (_, i) => i),
        1000,
      );
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toHaveLength(130);
      expect(h.server.linkCalls()).toBeGreaterThanOrEqual(3);
      const before = h.server.linkCalls();
      h.expireLinks();
      pushAll(h.sync, take, [130, 131], 1000);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toHaveLength(132);
      expect(h.server.linkCalls()).toBeGreaterThan(before);
      expect(h.sync.status(take).refused).toEqual([]);
    });

    it('offline then back: nothing is lost, nothing throws, and it all lands in order', async () => {
      const take = begin();
      h.network(false);
      expect(() => pushAll(h.sync, take, [0, 1, 2])).not.toThrow();
      await h.advance(90000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([]);
      expect(h.sync.status(take)).toMatchObject({ queued: 3, waiting: true });
      h.network(true);
      await h.advance(60000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1, 2]);
      expect(h.sync.status(take)).toMatchObject({ queued: 0, sent: 3 });
      expect(await h.deviceKeys()).toEqual([]);
    });

    it('closing sends what is queued with keepalive', async () => {
      const take = begin();
      h.sync.push(take, 0, bytes(4, 1), 10000);
      await h.advance(0); // started, links held, piece 0 landed
      h.network(false);
      pushAll(h.sync, take, [1, 2]);
      await h.advance(0);
      h.network(true);
      h.sync.closing(take);
      await h.advance(0);
      const last = h.server.puts().filter(p => p.keepalive);
      expect(last.map(p => p.seq)).toEqual([1, 2]);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1, 2]);
    });

    it('kept and dropped delete the server copy and the device’s copy, and wait for the network to do it', async () => {
      for (const done of ['kept', 'dropped']) {
        const take = begin(h.sync, 'w-' + done);
        pushAll(h.sync, take, [0, 1]);
        await h.advance(0);
        expect(h.server.pieces('w-' + done, STUDENT)).toEqual([0, 1]);
        h.network(false);
        pushAll(h.sync, take, [2]);
        h.sync[done](take);
        await h.advance(5000);
        expect(h.server.pieces('w-' + done, STUDENT)).toEqual([0, 1]); // not yet: no network
        h.network(true);
        await h.advance(60000);
        expect(h.server.pieces('w-' + done, STUDENT)).toEqual([]);
        expect(await h.sync.unfinished('w-' + done)).toBe(null);
        expect(await h.deviceKeys()).toEqual([]);
      }
    });

    it('one unfinished take per student per piece', async () => {
      const first = begin();
      pushAll(h.sync, first, [0, 1]);
      await h.advance(0);
      const second = begin();
      pushAll(h.sync, second, [0]);
      await h.advance(0);
      expect(h.server.takes(STUDENT)).toBe(1);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0]);
      expect((await h.sync.unfinished(AID)).takeId).toBe(second.id);
      // another piece, and another student, are their own
      const other = begin(h.sync, 'work-2');
      pushAll(h.sync, other, [0]);
      const two = h.other('stu-2');
      pushAll(two, begin(two), [0]);
      await h.advance(0);
      expect(h.server.takes(STUDENT)).toBe(2);
      expect(h.server.takes('stu-2')).toBe(1);
      // the older take, still sending from a device that did not know, is told it is gone and gives up quietly
      pushAll(h.sync, first, [2]);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0]);
    });

    it('a piece over 256 KB is refused for that piece only, and nothing is thrown', async () => {
      const take = begin();
      h.sync.push(take, 0, bytes(10, 1), 10000);
      expect(() => h.sync.push(take, 1, bytes(LIMITS.pieceMaxBytes + 1, 2), 10000)).not.toThrow();
      h.sync.push(take, 2, bytes(10, 3), 10000);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 2]);
      expect(h.sync.status(take).refused).toEqual([{ seq: 1, code: 'piece_too_big' }]);
      expect(h.sync.status(take).queued).toBe(0);
      h.sync.push(take, 3, bytes(LIMITS.pieceMaxBytes, 4), 10000); // exactly the limit is fine
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 2, 3]);
    });

    it('a take past 1,100 pieces is refused from piece 1,100 on', async () => {
      const take = begin();
      for (let s = 0; s < LIMITS.maxPieces + 2; s++) h.sync.push(take, s, bytes(1, 1), 1000);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toHaveLength(LIMITS.maxPieces);
      expect(h.sync.status(take).refused.map(r => r.seq)).toEqual([1100, 1101]);
      expect(new Set(h.sync.status(take).refused.map(r => r.code))).toEqual(new Set(['too_many_pieces']));
      expect((await h.sync.unfinished(AID)).pieces).toBe(LIMITS.maxPieces);
    });

    it('elsewhere is true when a piece landed in the last 60 seconds, and false after', async () => {
      pushAll(h.sync, begin(), [0, 1]);
      await h.advance(0);
      const device = h.other();
      expect((await device.unfinished(AID)).elsewhere).toBe(true);
      await h.advance(LIMITS.elsewhereMs - 1000);
      expect((await device.unfinished(AID)).elsewhere).toBe(true);
      await h.advance(2000);
      const u = await device.unfinished(AID);
      checkUnfinished(u);
      expect(u.elsewhere).toBe(false);
      expect(u.lastAt).toBe('2026-12-01T18:00:00.000Z');
    });

    it('the same device reopening within 60 seconds gets its take back; another device then sees it is elsewhere', async () => {
      const take = begin();
      pushAll(h.sync, take, [0, 1, 2]);
      await h.advance(0);
      h.sync.signedOut(); // the app dropped
      await h.advance(5000);
      const again = h.reopen();
      expect(again.deviceId).toBe(h.sync.deviceId);
      const mine = await again.unfinished(AID);
      checkUnfinished(mine);
      expect(mine).toMatchObject({ pieces: 3, elsewhere: false });
      expect((await again.recover(AID)).ms).toBe(30000);
      const other = h.other();
      expect(other.deviceId).not.toBe(h.sync.deviceId);
      expect((await other.unfinished(AID)).elsewhere).toBe(true);
      await h.advance(LIMITS.elsewhereMs);
      expect((await other.unfinished(AID)).elsewhere).toBe(false);
    });

    it('a take carried after sign-in never replaces a newer take begun on another device', async () => {
      // The review's sequence (Dec 1 2026): T1 on this device, its last piece unsent at sign-out; another device begins
      // T2, which replaces T1; this device signs in again and carries T1. T2 stays whole, T1 is given up on the
      // server, and T1's unsent piece stays on this device (the 24-hour rule wipes it).
      const first = begin();
      pushAll(h.sync, first, [0, 1]);
      await h.advance(0);
      h.network(false);
      pushAll(h.sync, first, [2]);
      await h.advance(0);
      h.sync.signedOut();
      await h.advance(LIMITS.elsewhereMs + 1000);
      h.network(true);
      const other = h.other();
      const second = begin(other);
      pushAll(other, second, [0]);
      await h.advance(0);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0]);
      const next = h.reopen();
      expect(await next.carry()).toEqual({ queued: 1, wiped: 0 });
      await h.advance(60000);
      expect(h.server.takes(STUDENT)).toBe(1);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0]);
      expect((await other.unfinished(AID)).takeId).toBe(second.id);
      expect(await h.deviceKeys()).toHaveLength(1);
    });

    for (const [done, name] of [
      ['kept', 'Keep'],
      ['dropped', 'Start Over'],
    ]) {
      it(`a take recovered after a reload, then ${name}: gone from the server and never offered again`, async () => {
        const take = begin();
        pushAll(h.sync, take, [0, 1]);
        await h.advance(0);
        h.network(false);
        pushAll(h.sync, take, [2]); // left on the device
        await h.advance(0);
        h.sync.signedOut();
        h.network(true);
        const next = h.reopen(); // a reload: this page load never held the take
        const u = await next.unfinished(AID);
        expect(u.takeId).toBe(take.id);
        expect((await next.recover(AID)).ms).toBe(20000);
        // Another student naming the take changes nothing: only the student's own take is deleted.
        h.other('stu-2')[done]({ id: u.takeId, aid: AID, student: 'stu-2', mime: '' });
        await h.advance(5000);
        expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1]);
        next[done]({ id: u.takeId, aid: AID, student: STUDENT, mime: '' });
        await h.advance(60000);
        expect(h.server.pieces(AID, STUDENT)).toEqual([]);
        expect(await next.unfinished(AID)).toBe(null);
        expect(await h.reopen().unfinished(AID)).toBe(null);
        expect(await h.deviceKeys()).toEqual([]);
        next[done]({ id: u.takeId, aid: AID, student: STUDENT, mime: '' }); // again: safe
        await h.advance(60000);
        expect(h.server.takes(STUDENT)).toBe(0);
      });
    }

    it('nothing unfinished is null, from any device, and a lost device loses nothing the server holds', async () => {
      expect(await h.sync.unfinished(AID)).toBe(null);
      expect(await h.sync.recover(AID)).toBe(null);
      pushAll(h.sync, begin(), [0]);
      await h.advance(0);
      await h.sync.lose();
      expect((await h.other().unfinished(AID)).pieces).toBe(1);
    });

    it('carry sends a previous session’s unsent pieces for the same student', async () => {
      const take = begin();
      h.network(false);
      pushAll(h.sync, take, [0, 1, 2]);
      await h.advance(0);
      expect((await h.deviceKeys()).length).toBe(3);
      h.sync.signedOut();
      const next = h.reopen();
      h.network(true);
      expect(await next.carry()).toEqual({ queued: 3, wiped: 0 });
      await h.advance(60000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([0, 1, 2]);
      expect(await h.deviceKeys()).toEqual([]);
      expect((await next.recover(AID)).ms).toBe(30000);
    });

    it('carry wipes another student’s pieces, sending nothing', async () => {
      h.network(false);
      pushAll(h.sync, begin(), [0, 1]);
      await h.advance(0);
      h.sync.signedOut();
      h.network(true);
      const next = h.reopen('stu-2');
      expect(await next.carry()).toEqual({ queued: 0, wiped: 2 });
      await h.advance(60000);
      expect(await h.deviceKeys()).toEqual([]);
      expect(h.server.pieces(AID, STUDENT)).toEqual([]);
      expect(h.server.pieces(AID, 'stu-2')).toEqual([]);
    });

    it('carry wipes pieces older than 24 hours and keeps newer ones', async () => {
      h.network(false);
      pushAll(h.sync, begin(), [0]);
      await h.advance(0);
      await h.advance(LIMITS.keepUnsentMs - 3600000); // 23 hours on
      pushAll(h.sync, h.sync.begin('work-2', { mime: MIME }), [0]);
      await h.advance(0);
      h.sync.signedOut();
      await h.advance(2 * 3600000); // the first is now 25 hours old, the second 2
      h.network(true);
      const next = h.reopen();
      expect(await next.carry()).toEqual({ queued: 1, wiped: 1 });
      await h.advance(60000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([]);
      expect(h.server.pieces('work-2', STUDENT)).toEqual([0]);
    });

    it('push never throws, whatever it is given or whatever the server does', async () => {
      const take = begin();
      const bad = [
        [undefined, 0, bytes(1, 1)],
        [take, -1, bytes(1, 1)],
        [take, 1.5, bytes(1, 1)],
        [take, NaN, bytes(1, 1)],
        [take, 0, null],
        [take, 0, 'text'],
        [{}, 0, bytes(1, 1)],
      ];
      bad.forEach(a => expect(() => h.sync.push(...a)).not.toThrow());
      expect(h.sync.push(take, 0, bytes(1, 1), 1000)).toBeUndefined();
      h.network(false);
      expect(() => h.sync.push(take, 1, bytes(1, 1), 1000)).not.toThrow();
      await expect(h.sync.flush(take)).resolves.toEqual(expect.any(Number));
      await h.advance(120000);
      expect(h.server.pieces(AID, STUDENT)).toEqual([]);
    });

    it('unfinished and recover reject only with a code of the list', async () => {
      pushAll(h.sync, begin(), [0]);
      await h.advance(0);
      h.network(false);
      for (const call of [() => h.sync.unfinished(AID), () => h.sync.recover(AID)]) {
        const e = await call().then(
          () => null,
          err => err,
        );
        expect(REJECTIONS).toContain(e && e.message);
      }
    });
  });
}
