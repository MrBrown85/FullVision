/**
 * A copy of an Advanced rubric carries its checkboxes, with ids of their own: Duplicate in the class, a copy in another
 * class, and a later edit carried over to that copy.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyRubricTo, duplicateRubric, makeRubricChange, readRubricChanges } from '../data-api/linkedRubrics.ts';
import { newBoxId, readWholeRubric } from '../data-api/wholeRubric.ts';

const CID = 'c0000000-0000-4000-8000-000000000001';
const R1 = 'c0000000-0000-4000-8000-000000000071';
const C1 = 'c0000000-0000-4000-8000-000000000072';
const K1 = 'c0000000-0000-4000-8000-000000000081';
const K2 = 'c0000000-0000-4000-8000-000000000082';

describe('copies carry the checks', () => {
  const OTHER = 'c0000000-0000-4000-8000-000000000002';
  let wasDemo;
  beforeEach(() => {
    localStorage.clear();
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    COURSES[CID] = { id: CID, name: 'Science 8' };
    COURSES[OTHER] = { id: OTHER, name: 'Science 9' };
  });
  afterEach(() => {
    window.isDemoMode = wasDemo;
    for (const cid of [CID, OTHER]) {
      delete COURSES[cid];
      delete _cache.rubrics[cid];
    }
  });

  const seed = (style, checks) => {
    _cache.rubrics[CID] = [
      { id: R1, name: 'Lab Skills', style, criteria: [{ id: C1, name: 'Safety', tagIds: [], levels: {}, checks }] },
    ];
    _cache.rubrics[OTHER] = [];
  };
  const goggles = { id: K1, level: 3, label: 'Goggles on' };
  const inOther = async () => getRubricById(OTHER, (await copyRubricTo(CID, R1, [OTHER]))[OTHER]);
  // The rubric as it was, and with its one criterion changed.
  const edited = change => {
    const was = readWholeRubric(CID, R1);
    return [was, { ...was, ...change(was.rows[0]) }];
  };

  it('Duplicate in the Rubric Bank copies style and checkboxes with new ids', () => {
    seed('advanced', [goggles]);
    var copy = getRubricById(CID, duplicateRubric(CID, R1));
    expect(copy.style).toBe('advanced');
    expect(copy.criteria[0].checks.map(k => k.label)).toEqual(['Goggles on']);
    expect(copy.criteria[0].checks[0].id).not.toBe(K1);
    // The source keeps its own ids.
    expect(getRubricById(CID, R1).criteria[0].checks[0].id).toBe(K1);
  });

  it('gives a copied rubric new check ids and keeps the labels, levels and style', async () => {
    seed('advanced', [goggles, { id: K2, level: 3, label: 'Cleans the station', displayOrder: 1 }]);
    var clone = await inOther();
    expect(clone.style).toBe('advanced');
    var checks = clone.criteria[0].checks;
    expect(checks.map(k => k.label)).toEqual(['Goggles on', 'Cleans the station']);
    expect(checks.map(k => k.level)).toEqual([3, 3]);
    expect(checks.map(k => k.id)).not.toContain(K1);
    expect(checks.map(k => k.id)).not.toContain(K2);
    expect(new Set(checks.map(k => k.id)).size).toBe(2);
  });

  it('carries a checkbox edit onto a linked copy that still matched, with new ids', async () => {
    seed('advanced', [goggles]);
    const copy = await inOther();
    const added = { id: newBoxId(), level: 3, label: 'Cleans the station' };
    const [was, now] = edited(row => ({ rows: [{ ...row, boxes: [...row.boxes, added] }] }));
    const [plan] = await readRubricChanges(CID, was, now);
    expect(plan.says).toContain('Checkboxes of “Safety” updated');
    makeRubricChange(plan, []);
    var next = getRubricById(OTHER, copy.id).criteria[0].checks;
    expect(next.map(k => k.label)).toEqual(['Goggles on', 'Cleans the station']);
    expect(next.map(k => k.id)).not.toContain(K1);
    expect(next.map(k => k.id)).not.toContain(added.id);
  });

  it('leaves a copy’s own checkbox wording alone and follows a style change', async () => {
    seed('standard', [goggles]);
    const copy = await inOther();
    copy.criteria[0].checks[0].label = 'Own wording';
    const [was, now] = edited(row => ({
      style: 'advanced',
      rows: [{ ...row, boxes: [{ ...row.boxes[0], label: 'Goggles on all lab' }] }],
    }));
    const [plan] = await readRubricChanges(CID, was, now);
    expect(plan.says).toEqual(['Style → Advanced']);
    expect(plan.keeps).toEqual(['the checkboxes of “Safety”']);
    makeRubricChange(plan, []);
    const next = getRubricById(OTHER, copy.id);
    expect(next.style).toBe('advanced');
    expect(next.criteria[0].checks[0].label).toBe('Own wording');
  });
});
