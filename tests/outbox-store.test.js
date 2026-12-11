/**
 * The outbox's store on localStorage (shared/outbox-store.js, loaded by tests/setup.js): today's two values in today's
 * format, small compare-and-set writes, and answers given at once (docs/plans/outbox-indexeddb-plan.md, slice 1).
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
const ids = list => list.map(e => e.id);

describe('the outbox store on localStorage', () => {
  let realSet;
  beforeEach(() => {
    localStorage.clear();
    realSet = localStorage.setItem;
  });
  afterEach(() => {
    localStorage.setItem = realSet;
  });

  it('a put is saved in fv-sync-queue-v1 as before, and load gives it back', () => {
    const store = open();
    load(store);
    const answer = apply(store, [{ store: 'q', op: 'put', id: 'a', entry: entry('a'), expect: null }]);
    expect(answer).toEqual({ lost: [], error: null });
    expect(localStorage.getItem(QUEUE)).toBe(JSON.stringify({ entries: [entry('a')], last_flush_at: null }));
    expect(ids(load(open(), 'q').entries)).toEqual(['a']);
  });

  it('a delete takes the entry out', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a'), entry('b')], last_flush_at: null }));
    const store = open();
    load(store);
    expect(apply(store, [{ store: 'q', op: 'del', id: 'a', expect: entry('a') }]).lost).toEqual([]);
    expect(ids(JSON.parse(localStorage.getItem(QUEUE)).entries)).toEqual(['b']);
  });

  it('a write whose entry changed since it was read is not applied, and the answer says what is there', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a', { sent_at: 'x' })], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'put', id: 'a', entry: entry('a', { attempts: 1 }), expect: entry('a') },
    ]);
    expect(answer.lost).toEqual([{ id: 'a', stored: entry('a', { sent_at: 'x' }) }]);
    expect(JSON.parse(localStorage.getItem(QUEUE)).entries).toEqual([entry('a', { sent_at: 'x' })]);
  });

  it('a write whose entry is gone is not applied, and neither is a new one whose id is already there', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('b')], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'del', id: 'a', expect: entry('a') },
      { store: 'q', op: 'put', id: 'a', entry: entry('a', { attempts: 2 }), expect: entry('a') },
      { store: 'q', op: 'put', id: 'b', entry: entry('b', { attempts: 3 }), expect: null },
      { store: 'q', op: 'put', id: 'c', entry: entry('c'), expect: null },
    ]);
    expect(answer.lost).toEqual([
      { id: 'a', stored: null },
      { id: 'a', stored: null },
      { id: 'b', stored: entry('b') },
    ]);
    expect(JSON.parse(localStorage.getItem(QUEUE)).entries).toEqual([entry('b'), entry('c')]);
  });

  it('keeps the order: a replacement takes the place of the entry it replaces, a new one goes last', () => {
    const before = [entry('a'), entry('b'), entry('c')];
    localStorage.setItem(QUEUE, JSON.stringify({ entries: before, last_flush_at: null }));
    const store = open();
    const loaded = load(store).entries;
    const after = [entry('a'), entry('b2'), entry('c', { attempts: 1 }), entry('d')];
    expect(apply(store, window.OutboxStore.diff('q', loaded, after)).lost).toEqual([]);
    expect(JSON.parse(localStorage.getItem(QUEUE)).entries).toEqual(after);
  });

  it('a replacement is not applied when the entry it replaces changed first', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a', { sent_at: 'x' })], last_flush_at: null }));
    const store = open();
    load(store);
    const answer = apply(store, [
      { store: 'q', op: 'put', id: 'a2', entry: entry('a2'), expect: entry('a'), replaces: 'a' },
    ]);
    expect(answer.lost).toEqual([{ id: 'a2', stored: entry('a', { sent_at: 'x' }) }]);
    expect(ids(JSON.parse(localStorage.getItem(QUEUE)).entries)).toEqual(['a']);
  });

  it('two entries with one id stay two, in order', () => {
    const before = [entry('a'), entry('a', { payload: { p_value: 'second' } })];
    localStorage.setItem(QUEUE, JSON.stringify({ entries: before, last_flush_at: null }));
    const store = open();
    const loaded = load(store).entries;
    const after = [entry('a', { sent_at: 'x' }), entry('a', { payload: { p_value: 'second' } }), entry('b')];
    apply(store, window.OutboxStore.diff('q', loaded, after));
    expect(JSON.parse(localStorage.getItem(QUEUE)).entries).toEqual(after);
  });

  it('the failed list is fv-sync-dead-letter-v1, and an unchanged list is still saved', () => {
    const store = open();
    expect(load(store, 'dead')).toEqual({ dead: [] });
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
    const full = apply(store, [{ store: 'q', op: 'put', id: 'b', entry: entry('b'), expect: null }]);
    expect(full.error.name).toBe('QuotaExceededError');
    expect(apply(store, [{ store: 'dead', op: 'save' }]).error.name).toBe('QuotaExceededError');
    localStorage.setItem = realSet;
    expect(ids(JSON.parse(localStorage.getItem(QUEUE)).entries)).toEqual(['a']);
    // Not taken as stored: a put of 'b' again is a new entry, not one that is already there.
    expect(apply(store, [{ store: 'q', op: 'put', id: 'b', entry: entry('b'), expect: null }]).lost).toEqual([]);
    expect(ids(JSON.parse(localStorage.getItem(QUEUE)).entries)).toEqual(['a', 'b']);
  });

  it('clear removes both values', () => {
    localStorage.setItem(QUEUE, JSON.stringify({ entries: [entry('a')], last_flush_at: null }));
    localStorage.setItem(DEAD, JSON.stringify([entry('b')]));
    open().clear();
    expect(localStorage.getItem(QUEUE)).toBe(null);
    expect(localStorage.getItem(DEAD)).toBe(null);
  });
});
