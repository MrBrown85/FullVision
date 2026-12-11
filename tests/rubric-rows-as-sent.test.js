/**
 * shared/rubric-rows-as-sent.js: the server row each new criterion and checkbox of a rubric save became, matched
 * against what the save sent and never by its place in the rubric as it is now. The teacher's steps that need it
 * are in tests/rubric-score-lands-on-its-criterion.test.js; these are the rules, row by row.
 */
import { describe, expect, it } from 'vitest';
import { newRowAsSent, rubricRowStillThere, rubricRowsAsSent } from '../shared/rubric-rows-as-sent.js';

const METHOD = 'ffffffff-6666-4666-8666-66666666c001';
const NEW1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const NEW2 = 'aaaaaaaa-0000-4000-8000-000000000002';

const sent = (id, name, order, checks) =>
  Object.assign({ name: name, display_order: order, checks: checks || [] }, id ? { id } : {});
const read = (id, name, order, checks) => ({ id: id, name: name, displayOrder: order, checks: checks || [] });
const criterion = index => ({ kind: 'criterion', index: index });

describe('a new criterion', () => {
  it('is the new row read with the name and place it was sent with', () => {
    var s = [sent(METHOD, 'Method', 0), sent(null, 'Plan', 1)];
    var pairs = rubricRowsAsSent(s, [read(NEW1, 'Plan', 1), read(METHOD, 'Method', 0)]);
    expect(newRowAsSent(s, pairs, criterion(1)).id).toBe(NEW1);
  });

  it('is not the row in its place when a later save put another one there', () => {
    var s = [sent(METHOD, 'Method', 0), sent(null, 'Plan', 1)];
    var pairs = rubricRowsAsSent(s, [read(METHOD, 'Method', 0), read(NEW2, 'Evidence', 1)]);
    expect(pairs).toBeNull();
    expect(newRowAsSent(s, pairs, criterion(1))).toBeNull();
  });

  it('is not found when the rubric holds a row the save did not send, or lacks one it did', () => {
    var s = [sent(null, 'Plan', 0), sent(METHOD, 'Method', 1)];
    expect(rubricRowsAsSent(s, [read(METHOD, 'Method', 0)])).toBeNull();
    expect(rubricRowsAsSent(s, [read(NEW1, 'Plan', 0), read(NEW2, 'Plan', 0)])).toBeNull();
    expect(rubricRowsAsSent(s, [read(NEW1, 'Plan', 0), read(METHOD, 'Method', 1), read(NEW2, 'X', 2)])).toBeNull();
  });

  it('is not guessed between two new rows sent alike', () => {
    var s = [sent(null, 'Plan', 0), sent(null, 'Plan', 0)];
    expect(rubricRowsAsSent(s, [read(NEW1, 'Plan', 0), read(NEW2, 'Plan', 0)])).toBeNull();
  });

  it('is only a place the save sent as new', () => {
    var s = [sent(METHOD, 'Method', 0)];
    var pairs = rubricRowsAsSent(s, [read(METHOD, 'Method', 0)]);
    expect(newRowAsSent(s, pairs, criterion(0))).toBeNull();
    expect(newRowAsSent(s, pairs, criterion(3))).toBeNull();
    expect(newRowAsSent(undefined, pairs, criterion(0))).toBeNull();
  });
});

describe('a new checkbox', () => {
  const check = (level, index) => ({ kind: 'check', critIndex: 0, level: level, index: index });

  it('is the new row read with the level, label and place it was sent with', () => {
    var s = [sent(METHOD, 'Method', 0, [{ level: 3, label: 'Goggles on', display_order: 0 }])];
    var pairs = rubricRowsAsSent(s, [
      read(METHOD, 'Method', 0, [{ id: NEW1, level: 3, label: 'Goggles on', displayOrder: 0 }]),
    ]);
    expect(newRowAsSent(s, pairs, check(3, 0)).id).toBe(NEW1);
  });

  it('is not the row a later save put in its place', () => {
    var s = [sent(METHOD, 'Method', 0, [{ level: 3, label: 'Goggles on', display_order: 0 }])];
    var pairs = rubricRowsAsSent(s, [
      read(METHOD, 'Method', 0, [{ id: NEW2, level: 3, label: 'Handles glassware', displayOrder: 0 }]),
    ]);
    expect(pairs[0].row.id).toBe(METHOD);
    expect(newRowAsSent(s, pairs, check(3, 0))).toBeNull();
  });
});

describe('a row the teacher removed', () => {
  const lists = [[{ criteria: [{ id: 'critPLAN', checks: [{ id: 'chkGOGGLES' }] }] }], null];

  it('is still there while a list holds it', () => {
    expect(rubricRowStillThere(lists, 'criterion', 'critPLAN')).toBe(true);
    expect(rubricRowStillThere(lists, 'check', 'chkGOGGLES')).toBe(true);
  });

  it('is gone once no list holds it', () => {
    expect(rubricRowStillThere(lists, 'criterion', 'critEVID')).toBe(false);
    expect(rubricRowStillThere(lists, 'check', 'critPLAN')).toBe(false);
    expect(rubricRowStillThere([[], undefined], 'criterion', 'critPLAN')).toBe(false);
  });
});
