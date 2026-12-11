/**
 * The outbox's store on localStorage (shared/outbox-store.js) and the tab's copy of it (shared/outbox-mirror.js), both
 * loaded by tests/setup.js: today's two values in today's format, small compare-and-set writes, answers given at once,
 * and the list stored always the one the queue asked for, in its order, ids repeated or not
 * (docs/plans/outbox-indexeddb-plan.md, slice 1).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const QUEUE = 'fv-sync-queue-v1';
const DEAD = 'fv-sync-dead-letter-v1';
const entry = (id, more) => ({ id, endpoint: 'upsert_score', payload: { p_value: id }, attempts: 0, ...more });

function open() {
  return window.OutboxStore.open();
}
function load(store, list) {
  let got = null;
  store.load(part => (got = part), list);
  return got;
}
function apply(store, writes) {
  let answer = null;
  store.apply(writes, a => (answer = a));
  return answer; // answered before apply returns
}
const stored = () => JSON.parse(localStorage.getItem(QUEUE)).entries;
const ids = list => list.map(e => e.id);

// A seeded generator, so a failing sequence can be run again.
function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the outbox store on localStorage', () => {
  let realSet;
  beforeEach(() => {
    localStorage.clear();
    realSet = localStorage.setItem;
  });
  afterEach(() => {
    localStorage.setItem = realSet;
  });

  it('an add is saved in fv-sync-queue-v1 as before, and load gives it back', () => {
    const store = open();
    load(store);
    const answer = apply(store, [{ store: 'q', op: 'add', entry: entry('a') }]);
    expect(answer).toEqual({ lost: [], error: null });
    expect(localStorage.getItem(QUEUE)).toBe(JSON.stringify({ entries: [entry('a')], last_flush_at: null }));
    expect(ids(load(open(), 'q').entries)).toEqual(['a']);
  });

  it('a put changes its place and a delete takes the entry out', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a'), entry('b')], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'del', name: 'a', expect: entry('a') },
      { store: 'q', op: 'put', name: 'b', entry: entry('b', { attempts: 1 }), expect: entry('b') },
    ]);
    expect(answer.lost).toEqual([]);
    expect(stored()).toEqual([entry('b', { attempts: 1 })]);
  });

  it('a write whose entry changed since it was read is not applied, and the answer says what is there', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a', { sent_at: 'x' })], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'put', name: 'a', entry: entry('a', { attempts: 1 }), expect: entry('a') },
    ]);
    expect(answer.lost).toEqual([{ name: 'a', id: 'a', stored: entry('a', { sent_at: 'x' }) }]);
    expect(stored()).toEqual([entry('a', { sent_at: 'x' })]);
  });

  it('a write whose entry is gone is not applied', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('b')], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'del', name: 'a', expect: entry('a') },
      { store: 'q', op: 'put', name: 'a', entry: entry('a', { attempts: 2 }), expect: entry('a') },
    ]);
    expect(answer.lost).toEqual([
      { name: 'a', id: 'a', stored: null },
      { name: 'a', id: 'a', stored: null },
    ]);
    expect(stored()).toEqual([entry('b')]);
  });

  it('a second entry with the same id is named by which one it is', () => {
    const before = [entry('a'), entry('b'), entry('a', { payload: { p_value: 'second' } })];
    localStorage.setItem(QUEUE, JSON.stringify({ entries: before, last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'put', name: 'a\u00001', entry: entry('a', { sent_at: 'x' }), expect: entry('a') },
    ]);
    expect(answer.lost).toEqual([{ name: 'a\u00001', id: 'a', stored: before[2] }]);
  });

  it('the failed list is fv-sync-dead-letter-v1, and an unchanged list is still saved', () => {
    const store = open();
    expect(load(store, 'dead').dead).toEqual([]);
    apply(store, window.OutboxStore.diff('dead', [], []));
    expect(localStorage.getItem(DEAD)).toBe('[]');
    expect(localStorage.getItem(QUEUE)).toBe(null);
    apply(store, window.OutboxStore.diff('dead', [], [entry('a')]));
    expect(JSON.parse(localStorage.getItem(DEAD))).toEqual([entry('a')]);
  });

  it('a full storage answers with the error and changes nothing; the store goes on from what it had', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a')], last_flush_at: null }));
    const store = open();
    load(store);
    localStorage.setItem = () => {
      throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    };
    expect(apply(store, [{ store: 'q', op: 'add', entry: entry('b') }]).error.name).toBe('QuotaExceededError');
    expect(apply(store, [{ store: 'dead', op: 'save' }]).error.name).toBe('QuotaExceededError');
    localStorage.setItem = realSet;
    expect(ids(stored())).toEqual(['a']);
    expect(apply(store, [{ store: 'q', op: 'add', entry: entry('b') }]).lost).toEqual([]);
    expect(ids(stored())).toEqual(['a', 'b']);
  });

  it('clear removes both values', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a')], last_flush_at: null }));
    localStorage.setItem(DEAD, JSON.stringify([entry('b')]));
    open().clear();
    expect(localStorage.getItem(QUEUE)).toBe(null);
    expect(localStorage.getItem(DEAD)).toBe(null);
  });

  describe('the list stored is the list asked for, in its order', () => {
    function check(beforeList, afterList, list = 'q') {
      localStorage.setItem(
        list === 'q' ? QUEUE : DEAD,
        JSON.stringify(list === 'q' ? { entries: beforeList, last_flush_at: null } : beforeList),
      );
      const copy = window.OutboxMirror.open(open(), () => {});
      list === 'q' ? copy.queue() : copy.failed();
      const answer = copy.save(list, afterList, null);
      expect(answer.lost).toEqual([]);
      const want =
        list === 'q' ? JSON.stringify({ entries: afterList, last_flush_at: null }) : JSON.stringify(afterList);
      expect(localStorage.getItem(list === 'q' ? QUEUE : DEAD)).toBe(want);
    }

    it('a held entry dropped ahead of a later one with its id', () => {
      check([entry('x', { held: 't' }), entry('s'), entry('x')], [entry('s'), entry('x')]);
    });

    it('a failed write rejected again goes to the end of the failed list', () => {
      check([entry('x'), entry('y')], [entry('y'), entry('x', { attempts: 2 })], 'dead');
    });

    it('a coalesced write keeps the place of the one it replaced', () => {
      check([entry('a'), entry('b'), entry('c')], [entry('a'), entry('b2'), entry('c', { attempts: 1 })]);
    });

    it('any list, from any list: seeded runs with repeated ids', () => {
      for (let seed = 1; seed <= 300; seed++) {
        const rand = prng(seed);
        const pick = n => Math.floor(rand() * n);
        const pool = ['a', 'b', 'c', 'd'];
        const make = () => entry(pool[pick(pool.length)], { attempts: pick(3) });
        const before = Array.from({ length: pick(7) }, make);
        const after = before
          .filter(() => rand() < 0.7)
          .map(e => (rand() < 0.3 ? { ...e, attempts: e.attempts + 1 } : e));
        for (let n = pick(4); n > 0; n--) after.splice(pick(after.length + 1), 0, make());
        if (rand() < 0.3) after.reverse();
        localStorage.clear();
        check(before, after, rand() < 0.5 ? 'q' : 'dead');
      }
    });
  });
});
