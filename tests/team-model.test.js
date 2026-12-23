/**
 * Work Together on the student's page: the pure parts (s/team-model.ts) and the HTML (s/team-view.ts; artboards
 * 59, 60, 69, 70). The page runs as a browser loads it.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
const M = ctx.TeamModel;
const V = ctx.TeamView;

const member = (id, name, extra = {}) => ({
  id,
  name,
  initials: ctx.TeamData.initials(name),
  joinedAt: '2026-12-01T17:41:00.000Z',
  isMe: false,
  startedIt: false,
  ...extra,
});
const state = (over = {}) => ({
  state: 'ok',
  code: 'KTVM',
  members: [member('me', 'Cece Adeyemi', { isMe: true, startedIt: true }), member('j', 'Jordan Kim')],
  canStart: false,
  needsOk: false,
  max: null,
  byTeacher: false,
  last: null,
  ...over,
});

describe('the code boxes', () => {
  it('takes letters only, in capitals, four at most', () => {
    expect(M.clean('ab1k-3tv')).toBe('BKTV');
    expect(M.clean('k t v m z')).toBe('KTVM');
    expect(M.clean('aeio')).toBe('');
  });
  it('shows four boxes and the one the next letter goes in', () => {
    expect(M.boxes('KT').map(b => b.ch)).toEqual(['K', 'T', '', '']);
    expect(M.boxes('KT').map(b => b.active)).toEqual([false, false, true, false]);
    expect(M.boxes('KTVM').map(b => b.active)).toEqual([false, false, false, true]);
    expect(M.complete('KTV')).toBe(false);
    expect(M.complete('ktvm')).toBe(true);
  });
});

describe('the words', () => {
  it('says every refusal as a plain sentence', () => {
    for (const code of ctx.TeamData.REFUSALS) {
      const text = M.message({ code });
      expect(text).toMatch(/^[A-Z].*[.]$/);
      // Its own words, never the catch-all (a real card's leave and remove can answer graded).
      expect([code, text]).not.toEqual([code, 'The change was not saved. Try again.']);
    }
    expect(M.message({ code: 'already_sent' })).toBe(
      'This work is already handed in. Withdraw it first to work together.',
    );
    expect(M.message({ code: 'full' })).toBe('This group is full.');
    expect(M.message(new Error('boom'))).toBe('The change was not saved. Try again.');
  });
  it('names the people and puts Remove on everyone but you', () => {
    const rows = M.rows(state());
    expect(rows.map(r => [r.name, r.badge, r.canRemove])).toEqual([
      ['You', 'You', false],
      ['Jordan Kim', 'JK', true],
    ]);
    expect(rows[0].when).toBe('Started It');
    expect(rows[1].when).toMatch(/^Joined \d{1,2}:\d\d$/);
    expect(M.heading(state())).toBe('In Your Group · 2');
  });
  it('picks the screen from the group state, and the button from the piece', () => {
    expect(['none', 'asking', 'ok', 'no'].map(s => M.layout({ state: s }))).toEqual([
      'join',
      'waiting',
      'code',
      'refused',
    ]);
    expect(M.primaryLabel(true)).toBe('Start Group Recording');
    expect(M.primaryLabel(false)).toBe('Add Work');
    expect(M.partsTitle(1)).toBe('You Already Have 1 Part');
    expect(M.partsTitle(3)).toBe('You Already Have 3 Parts');
  });
  it('offers the block only where a group can start or stands', () => {
    expect(M.offered(state({ canStart: true, state: 'none' }))).toBe(true);
    expect(M.offered(state())).toBe(true);
    expect(M.offered(state({ state: 'none', canStart: false }))).toBe(false);
    expect(M.offered(state({ byTeacher: true }))).toBe(false);
  });
});

describe('the block and the screens', () => {
  it('has no Same Group as Last Time, and the OK line only when the teacher says OK first', () => {
    const none = state({ state: 'none', code: null, members: [], canStart: true, needsOk: true });
    const html = V.blockHtml(none, 'a1', '');
    expect(html).toContain('Your teacher must approve the group.');
    expect(html).not.toContain('Same Group');
    expect(html).toContain('Create Group');
    expect(html).toContain('Join Group');
    expect(V.blockHtml({ ...none, needsOk: false }, 'a1', '')).not.toContain('OK first');
  });
  it('draws the code, the people and the foot of 59 and 70', () => {
    const t = { aid: 'a1', title: 'Density Lab', msg: '', rec: false };
    const code = V.groupHtml({ ...t, st: state() });
    expect(code).toContain('aria-label="Code K T V M"');
    expect(code).toContain('Remove Jordan Kim from the group');
    expect(code).toContain('Add Work');
    expect(code).toContain('Leave Group');
    expect(V.groupHtml({ ...t, st: state(), rec: true })).toContain('Start Group Recording');
    const wait = V.groupHtml({ ...t, st: state({ state: 'asking' }) });
    expect(wait).toContain('Waiting for Teacher Approval');
    expect(wait).toContain('You Can Start Now');
    expect(V.groupHtml({ ...t, st: state({ state: 'no' }) })).toContain('Your teacher did not approve the group');
  });
  it('escapes a name', () => {
    const st = state({ members: [member('x', '<img src=x onerror=1>')] });
    expect(V.groupHtml({ aid: 'a', title: '<b>', st, msg: '', rec: false })).not.toContain('<img');
  });
});
