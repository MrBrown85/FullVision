/**
 * The student's group card, with Add a Page (S12-F1; s/feedback.ts,
 * s/page-view.ts, shared/student-view.ts): a piece sent as One per Group.
 *
 * Counts only. The rule forbids another student's name on a student's
 * page and Batch C's `group_work` sends none, so the board's name chips
 * are not drawn: how many are in the group, whether the work is in, how
 * many photos, and whether the student sent any of it.
 *
 * Demo Mode only (#demo-card-group). Nothing is sent anywhere.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const q = (page, sel) => page.root().querySelector(sel);
const words = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

async function demo(hash) {
  const page = openStudentPage();
  await page.start(hash || '#demo-card-group');
  await page.submit('form[data-form="card"]');
  page.type('#sp-ident', page.T.DEMO.number);
  await page.click('[data-act="card-yes"]');
  // The sample class has bulletins, so the page opens on Bulletins (B1g); these tests start on Assignments.
  await page.click('.sp-tabs-bottom [data-tab="assignments"]');
  return page;
}
const viewOf = page => page.T.viewOf(page.T.state());
const card = page => q(page, '.sp-piece[data-piece="demo-cell-model"]');
const row = page => q(page, '.sp-ml-row[data-piece="demo-cell-model"]');
// Work sent is on My Learning: its row there opens its card.
async function openSentCard(page) {
  await page.click('[data-tab="learning"]');
  await page.click('.sp-ml-row[data-piece="demo-cell-model"]');
}

describe('no group piece anywhere else', () => {
  it('#demo-card-send has no group piece and no group reply', async () => {
    const page = await demo('#demo-card-send');
    expect(page.T.groupOf(page.T.state())).toBeNull();
    expect(viewOf(page).work.some(p => p.group)).toBe(false);
    expect(page.T.state().reply.assessments.some(a => a.id === 'demo-cell-model')).toBe(false);
    // Even with such a piece on the page, a class not sending One per Group gets no group reply.
    page.T.state().reply.assessments.push({ id: 'demo-cell-model', title: 'Cell Model Project' });
    expect(page.T.groupOf(page.T.state())).toBeNull();
  });
});

describe('S12-F1: the group card', () => {
  it('a group-mate sent it: the piece is Sent for Cece too, with the group’s counts and Add Page', async () => {
    const page = await demo();
    // It is in: on Coming Up it stays as its Handed In card, not counted (2026-12-04), and it waits on My Learning too.
    expect(card(page)).toBeNull();
    expect(words(q(page, '[data-segment="outstanding"]'))).toBe('To Do 3');
    expect(words(q(page, '[data-segment="upcoming"]'))).toBe('Coming Up 1');
    await page.click('[data-segment="upcoming"]');
    expect(card(page).classList.contains('sp-piece-handed')).toBe(true);
    expect(words(card(page).querySelector('.sp-band .sp-flag'))).toBe('Handed In');
    expect(words(card(page).querySelector('.sp-band-when'))).toMatch(/^\S+ \d+, \d{1,2}:\d\d [ap]\.m\.$/);
    expect(words(card(page).querySelector('[data-act="open-piece"]'))).toBe('View or Change Work');
    expect(card(page).querySelector('.sp-group-line, [data-act="send-open"]')).toBeNull();
    await page.click('[data-tab="learning"]');
    expect(row(page).getAttribute('data-act')).toBe('open-piece');
    expect(words(row(page).querySelector('.sp-row-sub'))).toMatch(
      /^Handed In \S+ \d+, \d{1,2}:\d\d [ap]\.m\. · Waiting for Feedback$/,
    );
    expect(words(row(page).querySelector('.sp-level'))).toBe('Handed In');
    // The first row of Your Work: work sent goes first.
    expect(q(page, '.sp-ml-work .sp-ml-row').getAttribute('data-piece')).toBe('demo-cell-model');
    await page.click('.sp-ml-row[data-piece="demo-cell-model"]');
    expect(page.T.state().card).toBe('demo-cell-model');
    expect(words(q(page, '.sp-ml-card-open [data-act="card-close"]'))).toBe('My Learning');
    const c = q(page, '.sp-ml-card-open .sp-piece[data-piece="demo-cell-model"]');
    expect([...c.querySelectorAll('.sp-flag')].map(words)).toEqual(['Handed In', 'Group']);
    expect(words(c.querySelector('.sp-band-when'))).toMatch(/^\S+ \d+, \d{1,2}:\d\d [ap]\.m\.$/);
    expect(words(c.querySelector('.sp-group-sent'))).toMatch(/^Handed In \S+ \d+ · 4 photos$/);
    expect(words(c.querySelector('.sp-group-line'))).toBe('3 in your group. A group member handed it in.');
    expect(words(c.querySelector('[data-act="send-open"]'))).toBe('Add Page');
    expect(page.calls).toEqual([]);
  });

  it('the reply names no one: counts only', async () => {
    const page = await demo();
    const g = page.T.groupOf(page.T.state());
    expect(Object.keys(g.assessments[0]).sort()).toEqual([
      'first_sent_at',
      'id',
      'members',
      'pages',
      'sent',
      'you_sent',
    ]);
    await openSentCard(page);
    expect(card(page).textContent).not.toMatch(/Ava|Leo/);
    expect(row(page)).toBeNull();
    await page.click('[data-act="card-close"]');
    expect(row(page).textContent).not.toMatch(/Ava|Leo/);
  });

  it('Add Page sends Cece’s own pages, added to the group’s; then it is hers in the count and Add Page goes', async () => {
    const page = await demo();
    page.T.setPrepare(() =>
      Promise.resolve({ ok: true, kind: 'jpeg', pages: [{ blob: { size: 1 }, thumb: { size: 1 }, hash: 'h' }] }),
    );
    await openSentCard(page);
    await page.click('.sp-piece[data-piece="demo-cell-model"] [data-act="send-open"]');
    expect(words(q(page, '#sp-send-title'))).toBe('Check and Hand In');
    await page.T.sendFiles([{}], -1);
    await page.settle();
    await page.click('[data-act="send-go"]');
    await page.click('[data-act="send-done"]');
    // Back to the card it was sent from, on My Learning.
    expect(page.T.state().tab).toBe('learning');
    expect(q(page, '.sp-ml-card-open .sp-piece[data-piece="demo-cell-model"]')).not.toBeNull();
    expect(words(card(page).querySelector('.sp-group-sent'))).toMatch(/· 5 photos$/);
    expect(words(card(page).querySelector('.sp-group-line'))).toBe(
      '3 in your group. You handed in pages for the group.',
    );
    expect(card(page).querySelector('[data-act="send-open"]')).toBeNull();
  });
});

describe('the view reads the group reply as the contract types it', () => {
  const reply = {
    student: {},
    course: {},
    assessments: [
      { id: 'a', title: 'A', date: '2026-11-01', due_date: '2026-11-20' },
      { id: 'b', title: 'B', date: '2026-11-01', due_date: '2026-11-20', status: 'NS' },
    ],
  };
  const g = fields => ({
    ok: true,
    assessments: [Object.assign({ id: 'a', members: 3, sent: false, pages: 0 }, fields)],
  });

  it('not sent yet: still on Assignments, with the group’s line over Hand In Work', () => {
    const v = Object.assign(StudentView.build(reply, 'c', null, null, null, g({})), { today: '2026-11-14' });
    const a = v.work.find(p => p.id === 'a');
    expect(a).toMatchObject({ kind: 'due', group: { members: 3, sent: false } });
    // Due Nov 20, after the class's today: Coming Up.
    expect(StudentPageView.segmentOf(a, v)).toBe('upcoming');
    const html = StudentPageView.html(v, { segment: 'upcoming' });
    expect(html).toMatch(/data-piece="a"[^]*3 in your group\. One member hands it in for the whole group\./);
    expect(StudentPageView.html(v, { segment: 'outstanding' })).not.toMatch(/3 in your group/);
  });

  it('sent: Sent; Missing hides it; a wrong shape or a group of one is none', () => {
    const v = StudentView.build(reply, 'c', null, null, null, {
      ok: true,
      assessments: [
        { id: 'a', members: 2, sent: true, pages: 3, you_sent: false, first_sent_at: '2026-11-05T00:00:00Z' },
        { id: 'b', members: 2, sent: true, pages: 3 },
      ],
    });
    expect(v.work.find(p => p.id === 'a').kind).toBe('sent');
    // Sent: on Assignments as its Handed In card, in its place by its due date (2026-12-04), and on My Learning.
    expect(
      StudentPageView.segmentOf(
        v.work.find(p => p.id === 'a'),
        v,
      ),
    ).toBe('outstanding');
    expect(StudentPageView.learningPieces(v).map(p => p.id)).toContain('a');
    expect(v.work.find(p => p.id === 'b')).toMatchObject({ kind: 'missing', group: null });
    [{ ok: false, assessments: g({}).assessments }, g({ members: 1 }), g({ members: '3' }), g({ sent: 'yes' })].forEach(
      x => expect(StudentView.build(reply, 'c', null, null, null, x).work.find(p => p.id === 'a').group).toBeNull(),
    );
  });
});
