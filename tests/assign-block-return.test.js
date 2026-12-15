/**
 * A block's own Return on the Assignments page's class list (teacher/assign-block-return.js).
 *
 * Colin, Dec 15 2026, on a group piece with a three-criterion Advanced rubric: "there needs to be a button to
 * return a grade/feedback on group assignments more easily. i had to scroll all the way to the top to return it.
 * as soon as i start typing feedback or click a rubric or whatever, a button should appear either above or below
 * the rubric for me to return."
 *
 * In a class that returns grades When I Return Them, each block of the list (a group's or a student's, a ledger's
 * row too) ends with a place beside its Overall Comment: always there, empty with nothing to return, Return the
 * moment a grade of the block waits or a key is typed in one of its boxes, "Returned Nov 10" once it is given.
 * Held here: where the place is drawn, what it says in each state, that a level, a tick and the first key each
 * bring Return up without a redraw, that a click saves the block's boxes before it returns, who one click returns
 * (a group's members still graded with it; never a member graded separately, apart on the row or Missing), that
 * it never asks, where the focus goes, what a screen reader is told, the comments' own Tab walk, that the page's
 * other counts follow, and that a class that holds no grades draws what it drew before. What needs a real
 * browser (the place in the window, the page not moving, real Tab) is e2e/assignments-block-return.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  click,
  fire,
  key,
  tick,
  leave,
  typeAndLeave,
  openAssignments,
  closePages,
  serverSaysStudentPageOn,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const ELI = U(15);
const ESSAY = U(31); // levels on two competencies, each student's own
const QUIZ = U(32); // points: a ledger of one-line rows
const POINTS = U(35); // group work by points: a ledger row for each group
const EXIT = U(36); // Complete/Incomplete: a ledger too
const CLAIM = U(37); // a single-point rubric: Work On and Went Beyond are boxes that save when they are left
const SLIDES = U(33); // group work on an Advanced rubric: Ava and Ben, Cara and Dev; Eli is in no group
const POSTER = U(34); // a rubric and a competency outside it: the list's second grid
const QUESTION = U(41);
const PLAN = U(42);
const RUBRIC = U(71);
const SIGNIFICANCE = U(72);
const PICTURES = U(73);
const WORD_LIMIT = U(74);
const POSTER_RUBRIC = U(81);
const LAYOUT = U(82);
const CLAIM_RUBRIC = U(83);
const STATES = U(84);
const WORDS = { 1: 'With help', 2: 'With reminders', 3: 'On their own', 4: 'And helps others' };
const HELD = { student_page_enabled: true, return_grades: 'on_return' };

function seedWith(config, more) {
  return () => {
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
        { id: CARA, firstName: 'Cara', lastName: 'Chen' },
        { id: DEV, firstName: 'Dev', lastName: 'Dhillon' },
        { id: ELI, firstName: 'Eli', lastName: 'Evans' },
      ],
      learningMaps: {
        subjects: [],
        sections: [
          { id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask questions' }] },
          { id: U(52), name: 'Plan', tags: [{ id: PLAN, label: 'Plan', text: 'Plan a test' }] },
        ],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      rubrics: [
        {
          id: RUBRIC,
          name: 'Slides',
          style: 'advanced',
          criteria: [
            { id: SIGNIFICANCE, name: 'Historical Significance', tagIds: [QUESTION], levels: WORDS, checks: [] },
            {
              id: PICTURES,
              name: 'Slides: Pictures and Word Limit',
              tagIds: [PLAN],
              levels: WORDS,
              checks: [{ id: WORD_LIMIT, level: 3, label: 'Under 20 words a slide' }],
            },
          ],
        },
        {
          id: POSTER_RUBRIC,
          name: 'Poster',
          criteria: [{ id: LAYOUT, name: 'Layout', tagIds: [QUESTION], levels: WORDS, checks: [] }],
        },
        {
          id: CLAIM_RUBRIC,
          name: 'Claim',
          style: 'single_point',
          criteria: [{ id: STATES, name: 'States a Claim', tagIds: [], levels: { 3: 'States a claim' }, checks: [] }],
        },
      ],
      assessments: [
        { id: ESSAY, title: 'Essay', tagIds: [QUESTION, PLAN], date: '2026-10-10', type: 'summative' },
        { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [QUESTION], date: '2026-10-11' },
        {
          id: SLIDES,
          title: 'Slides',
          rubricId: RUBRIC,
          tagIds: [],
          date: '2026-10-12',
          type: 'summative',
          collaboration: 'group',
          groups: [
            [AVA, BEN],
            [CARA, DEV],
          ],
        },
        { id: POSTER, title: 'Poster', rubricId: POSTER_RUBRIC, tagIds: [PLAN], date: '2026-10-13', type: 'summative' },
        {
          id: POINTS,
          title: 'Regions Poster',
          scoreMode: 'points',
          maxPoints: 10,
          tagIds: [QUESTION],
          date: '2026-10-14',
          collaboration: 'group',
          groups: [
            [AVA, BEN],
            [CARA, DEV],
          ],
        },
        { id: EXIT, title: 'Exit Ticket', scoreMode: 'complete', maxPoints: 1, tagIds: [QUESTION], date: '2026-10-15' },
        { id: CLAIM, title: 'Claim', rubricId: CLAIM_RUBRIC, tagIds: [], date: '2026-10-16', type: 'summative' },
      ],
      scores: {},
      statuses: {},
      courseConfigs: config,
      ...more,
    });
  };
}

const settled = () => new Promise(r => setTimeout(r, 10));
const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const card = aid => document.getElementById('ac-' + aid);
// A block of the list: the group's (through the member its grade is copied from) or a student's.
const blocks = (aid, sid) =>
  Array.from(card(aid).querySelectorAll(':is(.rsg-student, .ldg-row)[data-status-student="' + sid + '"]'));
const block = (aid, sid) => blocks(aid, sid)[0];
// The block's place: in it, or on the members' line under a ledger row.
const place = (aid, sid) => {
  const b = block(aid, sid);
  const strip = b.nextElementSibling;
  return (
    b.querySelector('.rsg-return') ||
    (strip && strip.matches('.rsg-group-members') ? strip.querySelector('.rsg-return') : null)
  );
};
// The end of a ledger's list: the card's Return N Graded again.
const foot = aid => card(aid).querySelector('.ldg-return-foot');
const button = (aid, sid) => place(aid, sid).querySelector('button');
const mark = (aid, sid) => text(card(aid).querySelector('.ret-mark[data-ret-sids*="' + sid + '"]'));
const critRow = (aid, sid, crit) =>
  card(aid).querySelector('.rsg-criterion-row[data-student="' + sid + '"][data-criterion="' + crit + '"]');
const tagRow = (aid, sid, tag) =>
  card(aid).querySelector('.rsg-criterion-row.is-tag[data-student="' + sid + '"][data-tag="' + tag + '"]');
const level = (row, n) => row.querySelector('.rsg-level.l' + n);
const overall = (aid, sid) => block(aid, sid).querySelector('.rsg-overall-comment');
// A key typed in a box: the teacher is in it, and it holds what they have typed so far.
const type = (box, value) => {
  box.focus();
  box.value = value;
  fire(box, 'input');
};
const said = () => document.getElementById('rsg-return-said').textContent;
const today = () => formatShortDate('2026-11-10T18:00:00.000Z');
const state = (sid, aid) => GradeState.stateOf(CID, sid, aid);
const cardReturn = aid => card(aid).querySelector('.assess-header .assess-return-btn, .assess-return-slot button');

async function openList(aid, config = HELD, more) {
  openAssignments(seedWith(config, more), CID, { open: aid });
  await settled();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T18:00:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
  closePages();
  clearClass(CID);
  localStorage.clear();
});

describe('where it is drawn', () => {
  it('a class that holds no grades draws each line as it always was, a ledger’s too', async () => {
    for (const config of [
      {},
      { student_page_enabled: true, return_grades: 'on_save' },
      { return_grades: 'on_return' },
    ]) {
      await openList(SLIDES, config);
      expect(card(SLIDES).querySelector('.rsg-return, .has-return')).toBe(null);
      const last = block(SLIDES, AVA).lastElementChild;
      expect(last.className).toBe('rsg-overall');
      expect(last.children.length).toBe(1);
      expect(last.firstElementChild.className).toBe('rsg-overall-comment');
      closePages();
      clearClass(CID);
      await openList(POINTS, config);
      expect(document.querySelector('#main .rsg-return, #main .has-return, #main .ldg-return-foot') === null).toBe(
        true,
      );
      expect(document.getElementById('rsg-return-said') === null).toBe(true);
      const cell = block(POINTS, AVA).querySelector('.ldg-overall');
      expect(cell.className).toBe('ldg-overall');
      expect(cell.children.length).toBe(1);
      // The group's members' line ends with its last member, as it did.
      expect(block(POINTS, AVA).nextElementSibling.lastElementChild.className).toBe('rsg-group-member');
      closePages();
      clearClass(CID);
    }
  });

  it('every block ends with its place, after the last criterion and the Overall Comment: always there, and empty until there is something to return', async () => {
    await openList(SLIDES);
    // Group 1, Group 2, and Eli, who is in no group.
    const all = Array.from(card(SLIDES).querySelectorAll('.rsg-student'));
    expect(all.length).toBe(3);
    all.forEach(b => {
      const last = b.lastElementChild;
      expect(last.className).toBe('rsg-overall has-return');
      // The criteria come before it, the comment's box is first on the line and the place ends it.
      expect(last.previousElementSibling.className).toBe('rsg-criteria');
      expect(Array.from(last.children).map(c => c.className)).toEqual(['rsg-overall-comment', 'rsg-return']);
      const end = last.lastElementChild;
      // Kept on the page while empty, so the comment's box is as wide before a Return as with one.
      expect(end.hasAttribute('hidden')).toBe(false);
      expect(end.innerHTML).toBe('');
      // Not a live region of its own (a card had one for every block); it can hold the focus.
      expect(end.hasAttribute('role')).toBe(false);
      expect(end.hasAttribute('aria-live')).toBe(false);
      expect(end.getAttribute('tabindex')).toBe('-1');
    });
    expect(card(SLIDES).querySelector('.rsg-return button')).toBe(null);
    // One quiet line for the whole page says a Return to a screen reader.
    expect(document.querySelectorAll('[role="status"]#rsg-return-said').length).toBe(1);
    expect(said()).toBe('');
  });

  it('a ledger: its rows are as they always were; a group’s row has the place on its members’ line; the list ends with the card’s Return N Graded', async () => {
    // The same piece in a class that holds no grades: what a row was.
    await openList(POINTS, {});
    const was = Array.from(card(POINTS).querySelectorAll('.ldg-row')).map(r =>
      r.outerHTML.replace(/<span class="ret-mark"[^>]*><\/span>/g, ''),
    );
    closePages();
    clearClass(CID);
    await openList(POINTS);
    const rows = Array.from(card(POINTS).querySelectorAll('.ldg-row'));
    // A row for each group, and Eli's. No row has a place in it, and each comment's cell is the cell it was.
    expect(rows.length).toBe(3);
    expect(card(POINTS).querySelector('.ldg-row .rsg-return, .ldg-row .has-return')).toBe(null);
    rows.forEach((r, i) => {
      expect(r.querySelector('.ldg-overall').outerHTML).toBe(
        /<div class="ldg-overall">.*?<\/textarea><\/div>/s.exec(was[i])[0],
      );
    });
    // Each group's members' line ends with the group's place, empty; Eli, in no group, has no line and no place.
    [AVA, CARA].forEach(sid => {
      const strip = block(POINTS, sid).nextElementSibling;
      expect(strip.className).toBe('rsg-group-members');
      expect(strip.lastElementChild).toBe(place(POINTS, sid));
      expect(strip.lastElementChild.previousElementSibling.className).toBe('rsg-group-member');
      expect(place(POINTS, sid).innerHTML).toBe('');
      expect(place(POINTS, sid).getAttribute('tabindex')).toBe('-1');
    });
    expect(place(POINTS, ELI)).toBe(null);
    expect(card(POINTS).querySelectorAll('.rsg-return').length).toBe(2);
    // The list's last line is the footer: empty until a grade waits, then the header's own button.
    expect(card(POINTS).querySelector('.ldg-grid').lastElementChild).toBe(foot(POINTS));
    expect(foot(POINTS).innerHTML).toBe('');
    typeAndLeave(block(POINTS, ELI).querySelector('.gb-pts-input'), '7');
    await settled();
    expect(text(foot(POINTS))).toBe('Return 1 Graded');
    expect(foot(POINTS).innerHTML).toBe(card(POINTS).querySelector('.assess-header .assess-return-slot').innerHTML);
    // Its action is the header's: it asks first, then returns what waits.
    click(foot(POINTS).querySelector('button'));
    expect(text(document.querySelector('.confirm-overlay .confirm-title'))).toBe('Return 1 Grade Now?');
    document.getElementById('confirm-ok-btn').onclick();
    await settled();
    expect(state(ELI, POINTS)).toBe('returned');
    expect(foot(POINTS).innerHTML).toBe('');
    closePages();
    clearClass(CID);
    // Complete/Incomplete, every student their own row: no place at all, and the footer.
    await openList(EXIT);
    expect(card(EXIT).querySelector('.rsg-return')).toBe(null);
    expect(card(EXIT).querySelector('.ldg-grid').lastElementChild).toBe(foot(EXIT));
    click(card(EXIT).querySelector('[data-action="setCompletion"][data-sid="' + BEN + '"][data-mark="complete"]'));
    await settled();
    expect(text(foot(EXIT))).toBe('Return 1 Graded');
    closePages();
    clearClass(CID);
    // One student's own view keeps the row under their grader.
    openAssignments(seedWith(HELD), CID, { open: ESSAY, student: BEN });
    await settled();
    expect(document.querySelector('#main .rsg-return') === null).toBe(true);
    expect(card(ESSAY).querySelector('.grader-return-inline') !== null).toBe(true);
  });

  it('a rubric with a competency outside it: each of the student’s two blocks ends with the place, and both follow one grade', async () => {
    await openList(POSTER);
    expect(blocks(POSTER, AVA).length).toBe(2);
    click(level(critRow(POSTER, AVA, LAYOUT), 3));
    await settled();
    const places = blocks(POSTER, AVA).map(b => b.querySelector('.rsg-return'));
    places.forEach(p => expect(text(p)).toBe('Return'));
    // Returned from the second block, where the last row is: both say so, and the second has the focus.
    click(places[1].querySelector('button'));
    await settled();
    blocks(POSTER, AVA).forEach(b => expect(text(b.querySelector('.rsg-return'))).toBe('Returned ' + today()));
    expect(document.activeElement).toBe(blocks(POSTER, AVA)[1].querySelector('.rsg-return'));
  });
});

describe('Return comes up the moment the block has something to return, with no redraw', () => {
  it('a level on a group’s row: that block alone, naming the group and who gets it', async () => {
    await openList(SLIDES);
    const same = block(SLIDES, AVA);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    // The block is the one that was drawn, and so is its place.
    expect(block(SLIDES, AVA)).toBe(same);
    const b = button(SLIDES, AVA);
    expect(text(b)).toBe('Return');
    expect(b.className).toBe('rsg-return-btn');
    expect(b.getAttribute('type')).toBe('button');
    expect(b.getAttribute('aria-label')).toBe('Return, Group 1, Slides');
    expect(b.getAttribute('title')).toBe('2 drafts: Ava and Ben can’t see them yet.');
    expect(mark(SLIDES, AVA)).toBe('Draft');
    // Group 2 and Eli have nothing to return.
    expect(place(SLIDES, CARA).innerHTML).toBe('');
    expect(place(SLIDES, ELI).innerHTML).toBe('');
    expect(card(SLIDES).querySelectorAll('.rsg-return button').length).toBe(1);
    // A later event that changes nothing for this block leaves the very same button: one swapped out under the
    // mouse would lose its click.
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    expect(button(SLIDES, AVA)).toBe(b);
    expect(text(button(SLIDES, CARA))).toBe('Return');
  });

  it('a tick in the last criterion’s checklist', async () => {
    await openList(SLIDES);
    tick(
      critRow(SLIDES, CARA, PICTURES).querySelector('.rsg-checklist input[data-checkid="' + WORD_LIMIT + '"]'),
      true,
    );
    await settled();
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(button(SLIDES, CARA).getAttribute('title')).toBe('2 drafts: Cara and Dev can’t see them yet.');
    expect(place(SLIDES, AVA).innerHTML).toBe('');
  });

  it('the first key in an Overall Comment, before anything is saved; deleted again, it goes; saved, it is the same button', async () => {
    await openList(SLIDES);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
    const box = overall(SLIDES, AVA);
    type(box, 'C');
    // At once: no timer has run and nothing is saved.
    expect(getScoreComment(CID, AVA, SLIDES)).toBe('');
    const b = button(SLIDES, AVA);
    expect(text(b)).toBe('Return');
    expect(b.getAttribute('aria-label')).toBe('Return, Group 1, Slides');
    expect(place(SLIDES, CARA).innerHTML).toBe('');
    // Deleted again before it saved: there is nothing to return.
    type(box, '');
    expect(place(SLIDES, AVA).innerHTML).toBe('');
    type(box, 'Clear slides, and every picture earned its place.');
    const again = button(SLIDES, AVA);
    expect(text(again)).toBe('Return');
    // It saves 800 ms after the last key: the button is the same one, now saying who gets it.
    await vi.advanceTimersByTimeAsync(1000);
    expect(getScoreComment(CID, AVA, SLIDES)).toBe('Clear slides, and every picture earned its place.');
    expect(button(SLIDES, AVA)).toBe(again);
    expect(again.getAttribute('title')).toBe('2 drafts: Ava and Ben can’t see them yet.');
    expect(document.activeElement).toBe(box);
    expect(overall(SLIDES, AVA)).toBe(box);
  });

  it('the first key in a comment on a criterion, while its box is still open', async () => {
    await openList(SLIDES);
    click(critRow(SLIDES, AVA, SIGNIFICANCE).querySelector('[data-action="openCriterionComment"]'));
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
    const box = critRow(SLIDES, AVA, SIGNIFICANCE).querySelector('.rsg-crit-input');
    type(box, 'S');
    const b = button(SLIDES, AVA);
    expect(text(b)).toBe('Return');
    type(box, 'Say why it still matters today.');
    await vi.advanceTimersByTimeAsync(1100);
    expect(button(SLIDES, AVA)).toBe(b);
    expect(mark(SLIDES, AVA)).toBe('Draft');
    // The box is still the one being typed in.
    expect(critRow(SLIDES, AVA, SIGNIFICANCE).querySelector('.rsg-crit-input')).toBe(box);
  });

  it('the first key in a Single-Point rubric’s Work On, which saves only when it is left', async () => {
    await openList(CLAIM);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
    const box = block(CLAIM, BEN).querySelector('[data-action-blur="rsgWorkOn"]');
    type(box, 'Name the variable you changed.');
    expect(text(button(CLAIM, BEN))).toBe('Return');
    // Still there long after the last key, with the box still in use and nothing saved.
    await vi.advanceTimersByTimeAsync(3000);
    expect(GradeState.stateOf(CID, BEN, CLAIM)).not.toBe('draft');
    expect(text(button(CLAIM, BEN))).toBe('Return');
    // Left: it saves, and the button stays for the draft.
    leave(box);
    await vi.advanceTimersByTimeAsync(20);
    expect(GradeState.stateOf(CID, BEN, CLAIM)).toBe('draft');
    expect(text(button(CLAIM, BEN))).toBe('Return');
    expect(button(CLAIM, BEN).getAttribute('title')).toBe('1 draft: Ben can’t see it yet.');
  });

  it('typing in a block that takes no grade (Missing) brings no Return', async () => {
    await openList(ESSAY, HELD, { statuses: { [BEN + ':' + ESSAY]: 'NS' } });
    type(overall(ESSAY, BEN), 'Was away.');
    expect(place(ESSAY, BEN).innerHTML).toBe('');
  });

  it('a key typed just before the teacher leaves the page looks at nothing once the page is gone', async () => {
    await openList(SLIDES);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
    type(overall(SLIDES, AVA), 'Clear slides.');
    const swept = vi.spyOn(window.AssignReturns, '_returnsAfterEvent');
    card(SLIDES).remove();
    await vi.advanceTimersByTimeAsync(1000);
    expect(swept.mock.calls.filter(c => c[0] && c[0].aid === SLIDES && !c[0].sid)).toEqual([]);
    swept.mockRestore();
  });

  it('clearing the only mark takes it away again', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(button(SLIDES, AVA) !== null).toBe(true);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(place(SLIDES, AVA).innerHTML).toBe('');
  });

  it('what an event leaves on the page is what a whole redraw draws', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 4));
    await settled();
    const picture = () => Array.from(card(SLIDES).querySelectorAll('.rsg-overall')).map(el => el.outerHTML);
    const kept = picture();
    window.PageAssignments.render();
    await settled();
    expect(picture()).toEqual(kept);
  });
});

describe('a click saves the block’s boxes first, so what is returned is what is typed', () => {
  it('inside the save’s delay, with the box still in use: the comment is returned with the grade and nothing drafts again', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
    const box = overall(SLIDES, AVA);
    type(box, 'Clear slides. Fewer words next time');
    expect(getScoreComment(CID, AVA, SLIDES)).toBe('');
    // The click arrives with the box still focused and its timer still running (a tap, Safari, the keys).
    click(button(SLIDES, AVA));
    expect(getScoreComment(CID, AVA, SLIDES)).toBe('Clear slides. Fewer words next time');
    expect(getScoreComment(CID, BEN, SLIDES)).toBe('Clear slides. Fewer words next time');
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).toBe('returned');
    // The save that was waiting finds nothing new: the grade stays returned.
    await vi.advanceTimersByTimeAsync(2000);
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).toBe('returned');
    expect(getGradeReturn(CID, AVA, SLIDES).returned_copy == null).toBe(true);
    expect(text(place(SLIDES, AVA))).toBe('Returned ' + today());
  });

  it('a comment alone, typed and returned at once: Return was there from the first key', async () => {
    await openList(ESSAY);
    type(overall(ESSAY, CARA), 'See me about the plan.');
    click(button(ESSAY, CARA));
    await settled();
    expect(getScoreComment(CID, CARA, ESSAY)).toBe('See me about the plan.');
    expect(state(CARA, ESSAY)).toBe('returned');
    expect(text(place(ESSAY, CARA))).toBe('Returned ' + today());
  });

  it('an open comment on a criterion, and a Work On still in use', async () => {
    await openList(SLIDES);
    click(critRow(SLIDES, AVA, SIGNIFICANCE).querySelector('[data-action="openCriterionComment"]'));
    type(critRow(SLIDES, AVA, SIGNIFICANCE).querySelector('.rsg-crit-input'), 'Say why it still matters today.');
    click(button(SLIDES, AVA));
    await settled();
    const crit = getRubricById(CID, RUBRIC).criteria[0];
    expect(getRubricCriterionComment(CID, AVA, SLIDES, crit)).toBe('Say why it still matters today.');
    expect(getRubricCriterionComment(CID, BEN, SLIDES, crit)).toBe('Say why it still matters today.');
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).toBe('returned');
    closePages();
    clearClass(CID);
    await openList(CLAIM);
    type(block(CLAIM, BEN).querySelector('[data-action-blur="rsgWorkOn"]'), 'Name the variable you changed.');
    click(button(CLAIM, BEN));
    await settled();
    expect(getRubricCriterionComment(CID, BEN, CLAIM, getRubricById(CID, CLAIM_RUBRIC).criteria[0])).toBe(
      'Name the variable you changed.',
    );
    expect(state(BEN, CLAIM)).toBe('returned');
  });
});

describe('a box that was not touched is never written', () => {
  const writers = () =>
    ['setOverallComment', 'setCriterionComment', 'setCriterionOwn', 'setWentBeyond', 'setPoints'].map(name =>
      vi.spyOn(Grader, name),
    );
  // The Poster has a rubric and a competency outside it: two blocks a student, each with an Overall Comment box.
  const twins = sid => blocks(POSTER, sid).map(b => b.querySelector('.rsg-overall-comment'));

  it('Return with no edited box writes no comment and no score at all', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    const spies = writers();
    click(button(SLIDES, AVA));
    await settled();
    spies.forEach(spy => expect(spy).not.toHaveBeenCalled());
    expect(state(AVA, SLIDES)).toBe('returned');
    spies.forEach(spy => spy.mockRestore());
  });

  it.each([
    ['the first block, Return in the second', 0, 1],
    ['the second block, Return in the first', 1, 0],
  ])(
    'a student’s two blocks: a comment typed and saved in %s is returned whole, not wiped',
    async (_, typedIn, pressedIn) => {
      await openList(POSTER);
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
      click(level(critRow(POSTER, AVA, LAYOUT), 3));
      const box = twins(AVA)[typedIn];
      type(box, 'Typed in one block');
      // Left the ordinary way, and saved.
      leave(box);
      await vi.advanceTimersByTimeAsync(1200);
      expect(getScoreComment(CID, AVA, POSTER)).toBe('Typed in one block');
      // The other block's box shows the comment too: it is the same comment.
      expect(twins(AVA)[pressedIn].value).toBe('Typed in one block');
      const wrote = vi.spyOn(Grader, 'setOverallComment');
      click(blocks(POSTER, AVA)[pressedIn].querySelector('.rsg-return button'));
      await vi.advanceTimersByTimeAsync(1500);
      expect(wrote).not.toHaveBeenCalled();
      expect(getScoreComment(CID, AVA, POSTER)).toBe('Typed in one block');
      expect(state(AVA, POSTER)).toBe('returned');
      wrote.mockRestore();
    },
  );

  it.each([
    ['a class that returns grades When I Return Them', HELD],
    ['a class that holds no grades', {}],
  ])(
    'the cause, in %s: going into the other block’s box and leaving it does not save its old text over the comment',
    async (_, config) => {
      await openList(POSTER, config);
      const [one, two] = twins(AVA);
      typeAndLeave(one, 'Typed in one block');
      await settled();
      expect(getScoreComment(CID, AVA, POSTER)).toBe('Typed in one block');
      expect(two.value).toBe('Typed in one block');
      expect(two.classList.contains('has-text')).toBe(true);
      // Into the second box, and out again without a key.
      two.focus();
      leave(two);
      await settled();
      expect(getScoreComment(CID, AVA, POSTER)).toBe('Typed in one block');
      // Emptied in the second: the first is empty too, and the comment is cleared once, on purpose.
      typeAndLeave(two, '');
      await settled();
      expect(getScoreComment(CID, AVA, POSTER)).toBe('');
      expect(one.value).toBe('');
      // Another student's boxes were never touched.
      expect(twins(BEN).map(b => b.value)).toEqual(['', '']);
    },
  );
});

describe('Return shows only when a Return would return the block', () => {
  it('a quiz with an answer still to assess: typing brings no Return, and a draft there shows none', async () => {
    await openList(ESSAY);
    const waits = vi.spyOn(window.QuizPiece, 'assessing').mockReturnValue({ [BEN]: true });
    try {
      type(overall(ESSAY, BEN), 'Nearly there.');
      expect(place(ESSAY, BEN).innerHTML).toBe('');
      click(level(tagRow(ESSAY, BEN, QUESTION), 3));
      await settled();
      expect(state(BEN, ESSAY)).toBe('draft');
      expect(place(ESSAY, BEN).innerHTML).toBe('');
      // Cara's piece has nothing waiting on it: hers comes at the first key.
      type(overall(ESSAY, CARA), 'Good.');
      expect(text(button(ESSAY, CARA))).toBe('Return');
    } finally {
      waits.mockRestore();
    }
  });

  it('work out for revision: its grade went back already, so typing in its block brings no Return', async () => {
    await openList(ESSAY);
    click(level(tagRow(ESSAY, BEN, QUESTION), 3));
    await settled();
    click(button(ESSAY, BEN));
    await settled();
    expect(text(place(ESSAY, BEN))).toBe('Returned ' + today());
    // Returned for revision, nothing in yet (GraderWork.heldForRevision reads revisionWorkState).
    const real = globalThis.revisionWorkState;
    globalThis.revisionWorkState = (cid, sid, aid) => (sid === BEN && aid === ESSAY ? 'revising' : null);
    try {
      expect(GraderWork.heldForRevision(CID, BEN, ESSAY)).toBe(true);
      type(overall(ESSAY, BEN), 'Fix the labels.');
      expect(place(ESSAY, BEN).querySelector('button')).toBe(null);
      expect(text(place(ESSAY, BEN))).toBe('Returned ' + today());
      // A level changed too: a draft, but not one a Return returns.
      click(level(tagRow(ESSAY, BEN, QUESTION), 4));
      await settled();
      expect(place(ESSAY, BEN).querySelector('button')).toBe(null);
    } finally {
      globalThis.revisionWorkState = real;
    }
  });
});

describe('one click returns the block', () => {
  it('a group: its members still graded with it, without asking; Returned takes the button’s place and the focus, and a screen reader is told once', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    expect(text(cardReturn(SLIDES))).toBe('Return 4 Graded');
    const same = block(SLIDES, AVA);
    const end = place(SLIDES, AVA);
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(SLIDES, AVA));
    await new Promise(r => setTimeout(r, 80));
    expect(document.querySelector('.confirm-overlay') === null).toBe(true);
    expect(returns).toHaveBeenCalledTimes(1);
    expect(returns.mock.calls[0].slice(0, 2)).toEqual([CID, SLIDES]);
    expect(returns.mock.calls[0][2].slice().sort()).toEqual([AVA, BEN]);
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).toBe('returned');
    // In place: the same block and the same place, now a state and no button.
    expect(block(SLIDES, AVA)).toBe(same);
    expect(place(SLIDES, AVA)).toBe(end);
    expect(end.querySelector('button')).toBe(null);
    expect(end.innerHTML).toBe('<span class="ret-returned">Returned ' + today() + '</span>');
    expect(mark(SLIDES, AVA)).toBe('Returned ' + today());
    expect(document.activeElement).toBe(end);
    expect(said()).toBe('Returned to Group 1');
    // Group 2 still waits, and the card's own count has followed.
    expect(state(CARA, SLIDES)).toBe('draft');
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(text(cardReturn(SLIDES))).toBe('Return 2 Graded');
    returns.mockRestore();
  });

  it('a member graded separately has a block and a Return of their own, and the group’s leaves them out', async () => {
    await openList(SLIDES, HELD, {});
    const list = getAssessments(CID);
    list.find(a => a.id === SLIDES).gradedSeparately = [BEN];
    saveAssessments(CID, list);
    window.PageAssignments.render();
    await settled();
    expect(block(SLIDES, BEN)).not.toBe(undefined);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, BEN, SIGNIFICANCE), 2));
    await settled();
    expect(button(SLIDES, AVA).getAttribute('title')).toBe('1 draft: Ava can’t see it yet.');
    expect(button(SLIDES, BEN).getAttribute('aria-label')).toBe('Return, Ben Brown, Slides');
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(SLIDES, AVA));
    await new Promise(r => setTimeout(r, 80));
    expect(returns.mock.calls[0][2]).toEqual([AVA]);
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).toBe('draft');
    click(button(SLIDES, BEN));
    await new Promise(r => setTimeout(r, 80));
    expect(returns.mock.calls[1][2]).toEqual([BEN]);
    expect(state(BEN, SLIDES)).toBe('returned');
    expect(said()).toBe('Returned to Ben Brown');
    returns.mockRestore();
  });

  it('a row Graded Individually: a member’s own mark waits for them alone, and the group’s Return gives it to them alone', async () => {
    await openList(SLIDES, HELD, {});
    const list = getAssessments(CID);
    list.find(a => a.id === SLIDES).eachStudent = [PICTURES];
    saveAssessments(CID, list);
    window.PageAssignments.render();
    await settled();
    // Ben's own line on the row; Ava's is untouched.
    click(level(critRow(SLIDES, BEN, PICTURES), 4));
    await settled();
    expect(state(BEN, SLIDES)).toBe('draft');
    expect(state(AVA, SLIDES)).not.toBe('draft');
    expect(button(SLIDES, AVA).getAttribute('title')).toBe('1 draft: Ben can’t see it yet.');
    click(button(SLIDES, AVA));
    await settled();
    expect(state(BEN, SLIDES)).toBe('returned');
    expect(state(AVA, SLIDES)).not.toBe('returned');
    expect(state(CARA, SLIDES)).not.toBe('returned');
    expect(text(place(SLIDES, AVA))).toBe('Returned ' + today());
  });

  it('a member apart on a row: the group’s mark on it is not theirs, so the Return is not either', async () => {
    await openList(SLIDES, HELD, {});
    const list = getAssessments(CID);
    list.find(a => a.id === SLIDES).apart = { [BEN]: [SIGNIFICANCE] };
    saveAssessments(CID, list);
    window.PageAssignments.render();
    await settled();
    // The group's line on the row Ben is apart on: Ava takes it, Ben does not.
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(state(AVA, SLIDES)).toBe('draft');
    expect(state(BEN, SLIDES)).not.toBe('draft');
    expect(button(SLIDES, AVA).getAttribute('title')).toBe('1 draft: Ava can’t see it yet.');
    click(button(SLIDES, AVA));
    await settled();
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).not.toBe('returned');
    // Ben's own line on that row, marked after: Return is back, for him alone.
    click(level(critRow(SLIDES, BEN, SIGNIFICANCE), 2));
    await settled();
    expect(button(SLIDES, AVA).getAttribute('title')).toBe('1 draft: Ben can’t see it yet.');
    click(button(SLIDES, AVA));
    await settled();
    expect(state(BEN, SLIDES)).toBe('returned');
  });

  it('a member marked Missing, before or after the grading, is not returned with the group; a status with nothing in shows nothing', async () => {
    await openList(SLIDES);
    const missing = sid =>
      card(SLIDES).querySelector('[data-action="toggleStudentStatus"][data-sid="' + sid + '"][data-status="NS"]');
    click(missing(BEN));
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(button(SLIDES, AVA).getAttribute('title')).toBe('1 draft: Ava can’t see it yet.');
    click(button(SLIDES, AVA));
    await settled();
    expect(state(AVA, SLIDES)).toBe('returned');
    expect(state(BEN, SLIDES)).not.toBe('returned');
    // Group 2 is graded first, then Dev is marked Missing: his draft is not one any more.
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    expect(button(SLIDES, CARA).getAttribute('title')).toBe('2 drafts: Cara and Dev can’t see them yet.');
    click(missing(DEV));
    await settled();
    expect(button(SLIDES, CARA).getAttribute('title')).toBe('1 draft: Cara can’t see it yet.');
    click(button(SLIDES, CARA));
    await settled();
    expect(state(CARA, SLIDES)).toBe('returned');
    expect(state(DEV, SLIDES)).not.toBe('returned');
    // Eli, Excused with nothing in.
    click(card(SLIDES).querySelector('[data-action="toggleStudentStatus"][data-sid="' + ELI + '"][data-status="EXC"]'));
    await settled();
    expect(place(SLIDES, ELI).innerHTML).toBe('');
  });

  it('a student’s own block on individual work: that student alone', async () => {
    await openList(ESSAY);
    click(level(tagRow(ESSAY, BEN, QUESTION), 3));
    click(level(tagRow(ESSAY, CARA, PLAN), 2));
    await settled();
    expect(button(ESSAY, BEN).getAttribute('aria-label')).toBe('Return, Ben Brown, Essay');
    expect(button(ESSAY, BEN).getAttribute('title')).toBe('1 draft: Ben can’t see it yet.');
    expect(place(ESSAY, AVA).innerHTML).toBe('');
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(ESSAY, BEN));
    await settled();
    expect(document.querySelector('.confirm-overlay') === null).toBe(true);
    expect(returns.mock.calls[0][2]).toEqual([BEN]);
    expect(text(place(ESSAY, BEN))).toBe('Returned ' + today());
    expect(state(CARA, ESSAY)).toBe('draft');
    expect(text(button(ESSAY, CARA))).toBe('Return');
    returns.mockRestore();
  });

  it('a ledger: a group’s points, typed and returned from the place on its members’ line', async () => {
    await openList(POINTS);
    const points = block(POINTS, CARA).querySelector('.gb-pts-input');
    // Return at the first digit, before the box is left.
    type(points, '8');
    expect(text(button(POINTS, CARA))).toBe('Return');
    expect(button(POINTS, CARA).getAttribute('aria-label')).toBe('Return, Group 2, Regions Poster');
    // Pressed with the box still in use: the points are saved, then returned to both members.
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(POINTS, CARA));
    await new Promise(r => setTimeout(r, 80));
    expect(returns.mock.calls[0][2].slice().sort()).toEqual([CARA, DEV]);
    expect(state(CARA, POINTS)).toBe('returned');
    expect(state(DEV, POINTS)).toBe('returned');
    expect(getPointsScore(CID, DEV, POINTS)).toBe(8);
    expect(text(place(POINTS, CARA))).toBe('Returned ' + today());
    expect(document.activeElement).toBe(place(POINTS, CARA));
    expect(said()).toBe('Returned to Group 2');
    expect(place(POINTS, AVA).innerHTML).toBe('');
    returns.mockRestore();
  });

  it('a score typed over the limit is saved at the limit and NOT returned on that press: Return stays, and the next press returns it', async () => {
    await openList(POINTS);
    const points = block(POINTS, CARA).querySelector('.gb-pts-input');
    // 45 on a 10-point piece, meant as 4.5: saved as 20, with a toast that says so and offers Undo.
    type(points, '45');
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(POINTS, CARA));
    await settled();
    expect(getPointsScore(CID, CARA, POINTS)).toBe(20);
    expect(document.getElementById('undo-toast').textContent).toContain('saved as 20');
    expect(returns).not.toHaveBeenCalled();
    expect(state(CARA, POINTS)).toBe('draft');
    expect(text(button(POINTS, CARA))).toBe('Return');
    expect(said()).toBe('');
    // The teacher has seen it and presses again.
    click(button(POINTS, CARA));
    await settled();
    expect(state(CARA, POINTS)).toBe('returned');
    returns.mockRestore();
  });

  it('...and when the box was left by the very press on Return (a mouse), that press returns nothing either; nor does a value that was put back', async () => {
    await openList(POINTS);
    const points = block(POINTS, CARA).querySelector('.gb-pts-input');
    type(points, '45');
    // The press takes the focus off the box first: it saves 20 as it is left. The click then finds it saved.
    leave(points);
    const returns = vi.spyOn(Grader, 'returnGrades');
    click(button(POINTS, CARA));
    await settled();
    expect(returns).not.toHaveBeenCalled();
    expect(state(CARA, POINTS)).toBe('draft');
    // A later press, of a key: it returns.
    key(button(POINTS, CARA), 'Enter');
    click(button(POINTS, CARA));
    await settled();
    expect(state(CARA, POINTS)).toBe('returned');
    returns.mockClear();
    // Not a number: the saved score is put back in the box. Nothing new is returned by the press that left it.
    type(points, 'abc');
    leave(points);
    expect(points.value).toBe('20');
    expect(returns).not.toHaveBeenCalled();
    expect(state(CARA, POINTS)).toBe('returned');
    returns.mockRestore();
  });

  it('a returned grade changed: Return is back, and its hover line says what the group still sees', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    click(button(SLIDES, AVA));
    await settled();
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 4));
    await settled();
    expect(text(button(SLIDES, AVA))).toBe('Return');
    expect(button(SLIDES, AVA).getAttribute('title')).toBe(
      '2 drafts: Ava and Ben can’t see them yet. Group 1 still sees the grade you returned ' + today() + '.',
    );
    expect(mark(SLIDES, AVA)).toBe('Draft');
  });

  it('the card’s Return N Graded brings every block’s place up to date', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    click(cardReturn(SLIDES));
    document.getElementById('confirm-ok-btn').onclick();
    await settled();
    expect(text(place(SLIDES, AVA))).toBe('Returned ' + today());
    expect(text(place(SLIDES, CARA))).toBe('Returned ' + today());
    expect(card(SLIDES).querySelector('.rsg-return button')).toBe(null);
  });

  it('with To Return pressed: the card stays while it has a draft, so nothing is drawn again; the last one returned, the card leaves and the next card’s head takes the focus', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    // A draft on the piece listed after this one, so To Return still has something to list at the end.
    Grader.setLevel(CID, ELI, POSTER, QUESTION, 3, 0);
    window.PageAssignments.render();
    await settled();
    click(document.querySelector('.atb-show [data-show="toreturn"]'));
    await settled();
    expect(document.querySelector('.atb-show [data-show="toreturn"]').getAttribute('aria-pressed')).toBe('true');
    const drawn = vi.spyOn(window.PageAssignments, 'render');
    const before = block(SLIDES, AVA);
    click(button(SLIDES, AVA));
    await settled();
    // Group 2 still waits: the very same block, its place saying Returned and holding the focus.
    expect(block(SLIDES, AVA)).toBe(before);
    expect(text(place(SLIDES, AVA))).toBe('Returned ' + today());
    expect(document.activeElement).toBe(place(SLIDES, AVA));
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(drawn).not.toHaveBeenCalled();
    drawn.mockRestore();
    // The card's last draft: To Return lists only cards with one, so this card leaves the list. The Poster, next
    // on the list, stays, and its head has the focus: it has not fallen off the page.
    click(button(SLIDES, CARA));
    await settled();
    expect(state(CARA, SLIDES)).toBe('returned');
    expect(state(DEV, SLIDES)).toBe('returned');
    expect(card(SLIDES)).toBe(null);
    expect(card(POSTER) !== null).toBe(true);
    expect(card(POSTER).querySelector('.assess-header').contains(document.activeElement)).toBe(true);
  });
});

describe('the comments’ own Tab walk', () => {
  // linkedom draws nothing: every stop on the page has a box, as the walk asks (getClientRects).
  const boxed = () =>
    card(SLIDES)
      .querySelectorAll('.rsg-crit-comment, .rsg-overall-comment, .rsg-return-btn')
      .forEach(el => (el.getClientRects = () => [{}]));

  it('goes from a criterion’s comment to the Overall Comment, then the block’s Return when it shows, then the next group', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    boxed();
    click(critRow(SLIDES, AVA, PICTURES).querySelector('[data-action="openCriterionComment"]'));
    key(document.activeElement, 'Tab');
    expect(document.activeElement).toBe(overall(SLIDES, AVA));
    key(document.activeElement, 'Tab');
    expect(document.activeElement).toBe(button(SLIDES, AVA));
    // Shift+Tab goes back to the comment; Tab twice then goes past Return into Group 2's first comment.
    key(document.activeElement, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(overall(SLIDES, AVA));
    key(document.activeElement, 'Tab');
    key(document.activeElement, 'Tab');
    expect(document.activeElement.classList.contains('rsg-crit-input')).toBe(true);
    expect(document.activeElement.closest('.rsg-student')).toBe(block(SLIDES, CARA));
  });

  it('with nothing to return, it goes from the Overall Comment straight to the next group, as before', async () => {
    await openList(SLIDES);
    boxed();
    click(critRow(SLIDES, AVA, PICTURES).querySelector('[data-action="openCriterionComment"]'));
    key(document.activeElement, 'Tab');
    expect(document.activeElement).toBe(overall(SLIDES, AVA));
    key(document.activeElement, 'Tab');
    expect(document.activeElement.closest('.rsg-student')).toBe(block(SLIDES, CARA));
  });
});

describe('for a signed-in teacher', () => {
  let session;
  beforeEach(() => {
    session = signIn();
    serverSaysStudentPageOn(CID);
  });
  afterEach(() => {
    serverSaysStudentPageOn(CID, false);
    session.signOut();
  });

  it('one return goes to the server for each member, by the same write every Return makes, and nothing is shown but the place', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    session.since();
    const toast = vi.spyOn(globalThis, 'showSyncToast');
    click(button(SLIDES, AVA));
    await settled();
    const sent = session.since().filter(c => c[0] === 'return_grades');
    // One call for each member, each with its own key, as every Return sends them (tests/grade-return-server.test.js
    // holds that they wait in the outbox when the device is offline, and that a failure shows on the sync dot alone).
    expect(sent.map(c => c[1])).toEqual([
      { p_assessment_id: SLIDES, p_enrollment_ids: [AVA], p_idempotency_key: '<key>' },
      { p_assessment_id: SLIDES, p_enrollment_ids: [BEN], p_idempotency_key: '<key>' },
    ]);
    expect(toast).not.toHaveBeenCalled();
    expect(document.querySelector('.confirm-overlay, .toast, .undo-toast') === null).toBe(true);
    expect(text(place(SLIDES, AVA))).toBe('Returned ' + today());
    toast.mockRestore();
  });
});
