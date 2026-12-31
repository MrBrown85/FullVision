/**
 * The built form a class saved with the old Page Studio (shared/report-sheets.ts):
 * sides of rows, each row one block at Row width or one or two at Side by
 * Side width, migration from every earlier shape, and the block registry.
 * One Report reads a saved form through these (ReportOne.fromForm).
 * docs/DECISIONS.md "Report forms" 13.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

const S = ReportSheets;
const cellOf = (f, id) => {
  for (const sd of f.sides) for (const row of sd.rows) for (const c of row.cells) if (c.block === id) return c;
  return null;
};
const rowsOf = (f, side) =>
  f.sides[side].rows.map(r => r.cells.map(c => c.block + (c.size === 'half' ? '/half' : '')).join('+'));

describe('normalizeForm', () => {
  it('is the Report Card when nothing is saved', () => {
    const f = S.normalizeForm(undefined);
    expect(f.v).toBe(6);
    expect(Object.keys(f)).toEqual(['v', 'id', 'name', 'type', 'sides', 'pinned', 'perStudent']);
    expect(f.sides).toHaveLength(2);
    expect(rowsOf(f, 0)).toEqual([
      'header',
      'proficiency',
      'legend',
      'teacher-narrative',
      'term-attendance/half+missing-work/half',
    ]);
    expect(rowsOf(f, 1)).toEqual(['self-assessment', 'grade-table', 'parent-response']);
    expect(cellOf(f, 'teacher-narrative')).toEqual({ block: 'teacher-narrative', size: 'row', lines: 10 });
    expect(cellOf(f, 'parent-response')).toEqual({ block: 'parent-response', size: 'row', lines: 3 });
    expect(f.pinned).toBe('parent-response');
    expect(f.type).toBe('standard');
    expect(f).not.toHaveProperty('pagesPerStudent');
    expect(f).not.toHaveProperty('pages');
  });

  it('migrates a v5 grid form: blocks in (row, column) order become rows, two half-wide blocks on one grid row a pair, a fill block’s rows its lines', () => {
    const f = S.normalizeForm({
      v: 5,
      id: 'mine',
      name: 'Mine',
      pages: [
        {
          blocks: [
            { block: 'header', x: 0, y: 0, w: 12 },
            { block: 'teacher-narrative', x: 0, y: 5, w: 12, h: 13, options: { x: 1 } },
            { block: 'legend', x: 6, y: 18, w: 6, h: 6 },
            { block: 'missing-work', x: 0, y: 18, w: 6, h: 6 },
            { block: 'proficiency', x: 0, y: 24, w: 8, h: 13 },
            { block: 'observations', x: 8, y: 24, w: 4, h: 13 },
            { block: 'growth', x: 0, y: 37, w: 5, h: 8 },
          ],
        },
        { blocks: [{ block: 'parent-response', x: 0, y: 30, w: 12, h: 10 }] },
      ],
      pinned: 'parent-response',
      perStudent: { st1: { hide: ['legend'] } },
    });
    expect(f.v).toBe(6);
    expect(f.id).toBe('mine');
    expect(rowsOf(f, 0)).toEqual([
      'header',
      'teacher-narrative',
      'missing-work/half+legend/half',
      'proficiency',
      'observations/half',
      'growth/half',
    ]);
    // 13 rows × 20px less the box's 40px, in 22px lines: 10.
    expect(cellOf(f, 'teacher-narrative')).toEqual({
      block: 'teacher-narrative',
      size: 'row',
      lines: 10,
      options: { x: 1 },
    });
    expect(cellOf(f, 'parent-response').lines).toBe(7);
    expect(f.pinned).toBe('parent-response');
    expect(f.perStudent).toEqual({ st1: { hide: ['legend'] } });
  });

  it('migrates a v4 form through v5: spans become widths, lines stay lines', () => {
    const f = S.normalizeForm({
      v: 4,
      pages: [
        {
          rows: [
            { cells: [{ block: 'header', span: 12 }] },
            { cells: [{ block: 'teacher-narrative', span: 12, height: 'fixed', lines: 6 }] },
            {
              cells: [
                { block: 'proficiency', span: 6 },
                { block: 'legend', span: 6 },
              ],
            },
          ],
        },
        { rows: [{ cells: [{ block: 'parent-response', span: 12 }] }] },
      ],
      pinned: 'parent-response',
    });
    expect(rowsOf(f, 0)).toEqual(['header', 'teacher-narrative', 'proficiency/half+legend/half']);
    expect(cellOf(f, 'teacher-narrative').lines).toBe(6);
    expect(rowsOf(f, 1)).toEqual(['parent-response']);
  });

  it('migrates a v3 form through v4: a pair is two halves, the pin is the form’s', () => {
    const f = S.normalizeForm({
      v: 3,
      front: [{ block: 'header' }, { pair: [{ block: 'proficiency' }, { block: 'legend' }] }],
      back: [{ block: 'learner-dimensions' }, { block: 'parent-response', pinned: true }],
    });
    expect(rowsOf(f, 0)).toEqual(['header', 'proficiency/half+legend/half']);
    expect(rowsOf(f, 1)).toEqual(['learner-dimensions', 'parent-response']);
    expect(f.pinned).toBe('parent-response');
  });
});

describe('the block registry', () => {
  it('every option in the registry has a key, a Title Case label and a default; every block a label and a group', () => {
    Object.keys(S.BLOCKS).forEach(id => {
      const def = S.BLOCKS[id];
      expect(def.label).toMatch(/^[A-Z]/);
      if (id !== 'header')
        expect(['Grades', 'Comments and Evidence', 'Student Voice', 'Learner Profile', 'Family']).toContain(def.group);
      expect(def).not.toHaveProperty('rows');
      (def.options || []).forEach(o => {
        expect(o.key).toMatch(/^[a-z][A-Za-z]*$/);
        expect(o.label).toMatch(/^[A-Z]/);
        expect(o).toHaveProperty('def');
      });
      if (def.fill && def.lines) {
        expect(def.minLines).toBeLessThanOrEqual(def.lines);
        expect(def.maxLines).toBeGreaterThanOrEqual(def.lines);
      }
    });
  });
});
