/**
 * The Dashboard row's sizing rules (teacher/dash-row-fit.js; board "Dashboard
 * Row, Revised After Review", Nov 28 2026): the same arithmetic the board's
 * renderVals() runs, pinned here.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const F = () => DashRowFit;

describe('the screen and the top bar', () => {
  it('the row is the window less where it starts less 12, never under 420', () => {
    expect(F().screenHeight(640, 185)).toBe(443);
    expect(F().screenHeight(427, 185)).toBe(420);
    expect(F().screenHeight(950, 241)).toBe(697);
  });
  it('a window under 760 px tall makes the top bar one line', () => {
    expect(F().glanceCompact(759)).toBe(true);
    expect(F().glanceCompact(760)).toBe(false);
  });
});

describe('Competencies width follows content', () => {
  it('is 22% clamped 260 to 340 with nothing assessed, a third once something is', () => {
    expect(F().compWidth(1000, false)).toBe(260);
    expect(F().compWidth(1318, false)).toBe(288);
    expect(F().compWidth(1800, false)).toBe(340);
    expect(F().compWidth(1318, true)).toBe(432);
  });
});

describe('question lines follow the height', () => {
  it('two lines while the stacks keep 112 px, then one, then a link', () => {
    expect(F().questionLines(400, 4)).toBe(2);
    expect(F().questionLines(230, 4)).toBe(1);
    expect(F().questionLines(150, 4)).toBe(0);
    expect(F().questionLines(400, 1)).toBe(1);
    expect(F().questionLines(400, 0)).toBe(0);
  });
  it('the words after the lines', () => {
    expect(F().moreQuestionsText(4, 2)).toBe('+ 2 More Questions');
    expect(F().moreQuestionsText(3, 2)).toBe('+ 1 More Question');
    expect(F().moreQuestionsText(2, 2)).toBe('');
    expect(F().moreQuestionsText(4, 0)).toBe('4 Questions From Students →');
    expect(F().moreQuestionsText(1, 0)).toBe('1 Question From Students →');
  });
});

describe('the Inbox stacks fill the row', () => {
  const base = { share: 400, IW: 800, units: 9, upcoming: 0, qn: 0, hasReturn: false };
  it('the page is at most 208 px, the stack between 88 and 200, gaps 16 under 720 and 24 above', () => {
    const p = F().inboxPlan(base);
    expect(p.pageH).toBeLessThanOrEqual(208);
    expect(p.steady).toBeGreaterThanOrEqual(88);
    expect(p.steady).toBeLessThanOrEqual(200);
    expect(p.gap).toBe(24);
    expect(F().inboxPlan({ ...base, IW: 600 }).gap).toBe(16);
  });
  it('enough stacks share the width: columns of cards and gaps add to the row', () => {
    const p = F().inboxPlan(base);
    expect(Math.abs(p.cols * p.cardW + (p.cols - 1) * p.gap - base.IW)).toBeLessThanOrEqual(1.01);
  });
  it('fewer stacks than columns keep the steady size, and Coming Up fills the rest', () => {
    const few = F().inboxPlan({ ...base, units: 2, upcoming: 0 });
    expect(few.cardW).toBe(few.steady);
    const up = F().inboxPlan({ ...base, units: 2, upcoming: 6 });
    expect(up.ghosts).toBe(up.cols - 2);
    expect(Math.abs(up.cols * up.cardW + (up.cols - 1) * up.gap + up.divider - base.IW)).toBeLessThanOrEqual(1.01);
  });
});

describe('the row always fills the window (the Students bar starts below the fold)', () => {
  it('a new class with Send Work off still fills the screen: Recent takes all but the strip', () => {
    const p = F().plan({ screenH: 443, compNat: 300, bul: 'strip', kind: 'recent', recent: 0, coming: 0, hint: true });
    expect(p.rowH).toBe(443);
    expect(p.slotH + 12 + 56).toBe(p.rowH);
  });
  it('a quiet Inbox with notes: the row fills the screen and Bulletins takes the rest', () => {
    const p = F().plan({
      screenH: 900,
      compNat: 300,
      bul: 'notes',
      kind: 'stacks',
      IW: 1100,
      units: 1,
      upcoming: 0,
      qn: 0,
      hasReturn: false,
    });
    expect(p.rowH).toBe(900);
    expect(p.slotH + 12 + p.bulH).toBe(900);
  });
  it('never over the screen while nothing needs it', () => {
    const p = F().plan({ screenH: 420, compNat: 900, bul: 'none', kind: 'recent', recent: 12, coming: 3, hint: true });
    expect(p.rowH).toBe(420);
  });
  it('a short screen: the stacks keep 112 px of page and the row runs past the bottom', () => {
    const p = F().plan({
      screenH: 443,
      compNat: 300,
      bul: 'notes',
      kind: 'stacks',
      IW: 680,
      units: 2,
      upcoming: 0,
      qn: 1,
      hasReturn: true,
    });
    expect(p.inbox && p.inbox.pageH).toBeGreaterThanOrEqual(112);
    expect(p.rowH).toBeGreaterThan(443);
    expect(p.bulH).toBeGreaterThanOrEqual(164);
  });
  it('Recent Assessments shows the rows the tile has room for, at least one', () => {
    expect(F().recentRows(150, 8, 0, true)).toBe(1);
    expect(F().recentRows(500, 8, 3, true)).toBeGreaterThan(1);
  });
});

describe('the stacks the Inbox shows', () => {
  it('a little smaller holds every stack in one row (an iPad: 4, not 3 and "+ 1 More")', () => {
    const p = F().inboxPlan({ share: 300, IW: 560, units: 4, upcoming: 0, qn: 0, hasReturn: false });
    expect(p.cols * p.rows).toBeGreaterThanOrEqual(4);
    expect(p.pageH).toBeGreaterThanOrEqual(112);
  });
  it('a tall screen shows a second row rather than leave stacks hidden', () => {
    const p = F().inboxPlan({ share: 620, IW: 1100, units: 10, upcoming: 0, qn: 0, hasReturn: true });
    expect(p.rows).toBe(2);
    expect(p.cols * p.rows).toBeGreaterThanOrEqual(10);
  });
  it('every stack showing, the stacks grow into the room (never past 420 px)', () => {
    const p = F().inboxPlan({ share: 700, IW: 1900, units: 4, upcoming: 0, qn: 0, hasReturn: false });
    expect(p.pageH).toBeGreaterThan(208);
    expect(p.pageH).toBeLessThanOrEqual(420);
  });
});

describe('Bulletins notes', () => {
  it('a column is at least 240 px wide', () => {
    expect(F().noteColumns(687)).toBe(2);
    expect(F().noteColumns(1100)).toBe(4);
    expect(F().noteColumns(200)).toBe(1);
  });
});
