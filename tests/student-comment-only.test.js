/**
 * A comment with no grade (docs/decisions/2026-12-03-comment-only-feedback.md).
 *
 * The teacher saves an Overall Comment and no level, score or rubric tick: on
 * a class that returns on save, the comment is returned at once. The piece is
 * still work to do: it stays on Assignments with its handout, See the Rubric
 * and Hand In My Work, and See Your Feedback opens the comment with no Your
 * Result. A grade, once given, moves it to My Learning as before. The page
 * runs against the student-submit function's real handler over a stand-in
 * database (tests/helpers/fake-student-submit.js).
 */
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';
import { RUBRIC, TAGS, WORK, fakeStudentSubmit, sampleCard, samplePage } from './helpers/fake-student-submit.js';

const TODAY = new Date().toLocaleDateString('en-CA');
const COMMENT = 'Your thesis is clear. Add one example from your own life before Monday.';

const copy = part =>
  Object.assign({ v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] }, part);
const yesterday = () => {
  const t = new Date(TODAY + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString();
};

// Science Fair Proposal (due in four days) returned with `grade`, on the rubric when `rubric` is true.
function pageWith(grade, rubric) {
  const page = samplePage(TODAY);
  page.assessments = page.assessments.map(a =>
    a.id === WORK.fair
      ? Object.assign({}, a, { returned_at: yesterday(), grade, rubric_id: rubric ? RUBRIC : null })
      : a,
  );
  return page;
}

async function open(reply) {
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY, { page: reply })],
    sendWork: { [WORK.fair]: { students_send: 'photos_files', open: true } },
  });
  const page = openStudentPage();
  page.server = body => fn.handle(body);
  await page.start('#P3R8-WDK4');
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  return page;
}

const view = page => page.T.viewOf(page.T.state());
const fair = page => view(page).work.find(p => p.id === WORK.fair);
const q = (page, sel) => page.root().querySelector(sel);
const words = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const card = '.sp-piece[data-piece="' + WORK.fair + '"]';

async function upcomingCard(page) {
  await page.click('[data-tab="assignments"]');
  await page.click('[data-segment="upcoming"]');
  expect(q(page, card)).not.toBeNull();
}

describe('a comment with no grade', () => {
  it('keeps the piece on Assignments, with Hand In Work first and View Feedback under it', async () => {
    const page = await open(pageWith(copy({ comment: COMMENT })));
    const p = fair(page);
    expect(p.kind).toBe('due');
    expect(p.feedbackOnly).toBe(true);
    expect(StudentPageView.segmentOf(p, view(page))).toBe('upcoming');
    await upcomingCard(page);
    const send = q(page, card + ' [data-act="send-open"]');
    const fb = q(page, card + ' [data-act="feedback"]');
    expect(words(send)).toBe('Hand In Work');
    expect(send.className).toContain('sp-btn-primary');
    expect(words(fb)).toBe('View Feedback');
    // One primary button on a card.
    expect(fb.className).toContain('sp-btn-tint');
    expect(fb.className).not.toContain('sp-btn-primary');
    // Not on My Learning: there is no grade to show there.
    expect(
      view(page)
        .work.filter(w => w.kind === 'back')
        .map(w => w.id),
    ).not.toContain(WORK.fair);
  });

  it('View Feedback shows the comment, says No Grade Yet, and has no Your Result', async () => {
    const page = await open(pageWith(copy({ comment: COMMENT })));
    await upcomingCard(page);
    await page.click(card + ' [data-act="feedback"]');
    expect(words(q(page, '.sp-fb-title'))).toBe('Science Fair Proposal');
    expect(words(q(page, '.sp-fb-sub'))).toBe('No Grade Yet');
    expect(words(q(page, '.sp-fb-comment'))).toBe(COMMENT);
    expect(q(page, '#sp-fb-result')).toBeNull();
    expect(q(page, '.sp-fb-top-two')).toBeNull();
    // No Reflect on Feedback: that is for work that came back with a grade.
    expect(q(page, '[data-act="reflect-open"]')).toBeNull();
    // The way back is to Assignments, where the card is.
    await page.click('[data-act="feedback-close"]');
    expect(q(page, card)).not.toBeNull();
  });

  it('on a rubric with no level given, the card still offers View Rubric', async () => {
    const page = await open(pageWith(copy({ comment: COMMENT }), true));
    expect(fair(page).feedbackOnly).toBe(true);
    await upcomingCard(page);
    expect(words(q(page, card + ' .sp-rubric-link'))).toBe('View Rubric');
    expect(q(page, card + ' [data-act="feedback"]')).not.toBeNull();
  });

  it('a level with the comment is a grade: the piece is Back, on My Learning, as before', async () => {
    const graded = copy({ comment: COMMENT, tags: { [TAGS.questions]: { value: 3, modifier: 0, comment: null } } });
    const page = await open(pageWith(graded));
    const p = fair(page);
    expect(p.kind).toBe('back');
    expect(p.feedbackOnly).toBe(false);
    expect(StudentPageView.segmentOf(p, view(page))).toBe('');
  });

  it('reads the grade itself, not its cell: with no cell yet, a graded piece is still Back', () => {
    const level = { value: 3, modifier: 0, comment: null };
    const v = StudentView.build(
      Object.assign(samplePage(TODAY), {
        assessments: [
          ['a', copy({ comment: COMMENT })],
          ['b', copy({ comment: COMMENT, tags: { [TAGS.questions]: level } })],
          ['c', copy({ value: 0 })],
          ['d', copy({ checks: ['k1'] })],
        ].map(([key, grade]) => ({ id: key, title: key, returned_at: yesterday(), grade, tag_ids: [] })),
      }),
      'c',
      null,
    );
    expect(v.work.map(p => [p.id, p.kind, p.feedbackOnly])).toEqual([
      ['a', 'due', true],
      ['b', 'back', false],
      ['c', 'back', false],
      ['d', 'back', false],
    ]);
  });

  it('a piece never returned is unchanged: no feedback, no View Feedback', async () => {
    const page = await open(samplePage(TODAY));
    const p = fair(page);
    expect(p.kind).toBe('due');
    expect(p.feedbackOnly).toBe(false);
    await upcomingCard(page);
    expect(q(page, card + ' [data-act="feedback"]')).toBeNull();
  });
});
