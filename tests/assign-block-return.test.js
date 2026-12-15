/**
 * A rubric block's own Return on the Assignments page's class list, with Undo (teacher/assign-block-return.js).
 *
 * Colin, Dec 15 2026: "if a button that says 'return' is below one rubric, the user expects it to only return that
 * rubric to that group or student ... include an undo button there if the teacher changes their mind."
 *
 * Held here: where the place is drawn and that a class that holds no grades draws what it drew before; when Return
 * shows (a draft, by the page's sweep, and the first key in a box); that a press sends nothing until the Undo toast
 * closes, Undo sends nothing, and a second press while it waits does nothing; that it returns exactly the students
 * the grader dialog's Return returns for that block and no other block; and the cases that went wrong before (a
 * member graded separately, a row Graded Individually, a member apart on a row, Missing, work out for revision, To
 * Return pressed). What needs a real browser is e2e/assignments-block-return.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, fire, leave, openAssignments, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const ELI = U(15);
const ESSAY = U(31); // levels on two competencies, each student's own
const QUIZ = U(32); // points: a ledger of one-line rows
const SLIDES = U(33); // group work on an Advanced rubric: Ava and Ben, Cara and Dev; Eli is in no group
const POSTER = U(34); // each student's own, on a rubric
const QUESTION = U(41);
const PLAN = U(42);
const RUBRIC = U(71);
const SIGNIFICANCE = U(72);
const PICTURES = U(73);
const POSTER_RUBRIC = U(81);
const LAYOUT = U(82);
const WORDS = { 1: 'With help', 2: 'With reminders', 3: 'On their own', 4: 'And helps others' };
const HELD = { student_page_enabled: true, return_grades: 'on_return' };
const UNDO_MS = 6000;

function seedWith(config) {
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
            { id: PICTURES, name: 'Pictures and Word Limit', tagIds: [PLAN], levels: WORDS, checks: [] },
          ],
        },
        {
          id: POSTER_RUBRIC,
          name: 'Poster',
          criteria: [{ id: LAYOUT, name: 'Layout', tagIds: [QUESTION], levels: WORDS, checks: [] }],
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
        { id: POSTER, title: 'Poster', rubricId: POSTER_RUBRIC, tagIds: [], date: '2026-10-13', type: 'summative' },
      ],
      scores: {},
      statuses: {},
      courseConfigs: config,
    });
  };
}

// The page brings itself up to date a moment after each event; the toast runs on the same clock.
const settled = () => vi.advanceTimersByTimeAsync(10);
const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const card = aid => document.getElementById('ac-' + aid);
// A block of the list: the group's (through the member its grade is copied from) or a student's.
const block = (aid, sid) => card(aid).querySelector('.rsg-student[data-status-student="' + sid + '"]');
const place = (aid, sid) => block(aid, sid).querySelector('.rsg-return');
const button = (aid, sid) => place(aid, sid).querySelector('button');
const mark = (aid, sid) => text(card(aid).querySelector('.ret-mark[data-ret-sids*="' + sid + '"]'));
const critRow = (aid, sid, crit) =>
  card(aid).querySelector('.rsg-criterion-row[data-student="' + sid + '"][data-criterion="' + crit + '"]');
const tagRow = (aid, sid, tag) =>
  card(aid).querySelector('.rsg-criterion-row.is-tag[data-student="' + sid + '"][data-tag="' + tag + '"]');
const level = (row, n) => row.querySelector('.rsg-level.l' + n);
const overall = (aid, sid) => block(aid, sid).querySelector('.rsg-overall-comment');
// A key typed in a box: the teacher is in it, and it holds what they have typed so far. linkedom's own blur() on a
// textarea keeps no focus, so the box is given the helpers' (tests/helpers/gradebook-dom.js, trackFocus).
const type = (box, value) => {
  box.blur = () => leave(box);
  box.focus();
  box.value = value;
  fire(box, 'input');
};
const toast = () => document.getElementById('undo-toast');
const state = (sid, aid) => GradeState.stateOf(CID, sid, aid);
const today = () => formatShortDate('2026-11-10T18:00:00.000Z');
// Who the grader dialog's Return returns for `sid` on `aid` (teacher/assign-returns.js, _graderReturn).
const dialogIds = (aid, sid) => {
  const a = getAssessments(CID).find(x => x.id === aid);
  return AssignReturns._graderReturnIds(sid, AssignGraderParts._graderGroupView(CID, a, sid));
};
const change = (aid, more) => {
  const list = getAssessments(CID);
  Object.assign(
    list.find(a => a.id === aid),
    more,
  );
  saveAssessments(CID, list);
  window.PageAssignments.render();
  return settled();
};

async function openList(aid, config = HELD) {
  openAssignments(seedWith(config), CID, { open: aid });
  await settled();
}

let returns;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-11-10T18:00:00.000Z') });
  returns = vi.spyOn(Grader, 'returnGrades');
});
afterEach(() => {
  if (typeof dismissUndoToast === 'function') dismissUndoToast();
  returns.mockRestore();
  closePages();
  clearClass(CID);
  localStorage.clear();
  vi.useRealTimers();
});

describe('where it is drawn', () => {
  it('a class that holds no grades draws the Overall Comment’s line as it always was', async () => {
    await openList(SLIDES, { student_page_enabled: true, return_grades: 'on_save' });
    const line = block(SLIDES, AVA).querySelector('.rsg-overall');
    expect(line.className).toBe('rsg-overall');
    expect(line.firstElementChild).toBe(overall(SLIDES, AVA));
    expect(card(SLIDES).querySelector('.rsg-return, .rsg-overall-box')).toBe(null);
  });

  it('every rubric block ends with its place, after the Overall Comment: always there, and empty with nothing to return', async () => {
    await openList(SLIDES);
    // Group 1 (through Ava), Group 2 (through Cara) and Eli, who is in no group.
    [AVA, CARA, ELI].forEach(sid => {
      const line = block(SLIDES, sid).lastElementChild;
      expect(line.className, sid).toBe('rsg-overall has-return');
      expect(Array.from(line.children).map(el => el.className)).toEqual(['rsg-overall-box', 'rsg-return']);
      expect(line.firstElementChild.firstElementChild).toBe(overall(SLIDES, sid));
      expect(place(SLIDES, sid).innerHTML, sid).toBe('');
    });
    expect(card(SLIDES).querySelectorAll('.rsg-return').length).toBe(3);
  });

  it('a ledger has none: its rows keep the card’s button at the top', async () => {
    await openList(QUIZ);
    expect(card(QUIZ).querySelector('.rsg-return')).toBe(null);
  });
});

describe('Return shows while the block has something to return', () => {
  it('a level on a group’s row: that block alone, by the page’s sweep, naming the group; cleared, it goes', async () => {
    await openList(SLIDES);
    const seen = block(SLIDES, AVA);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(block(SLIDES, AVA)).toBe(seen);
    expect(text(button(SLIDES, AVA))).toBe('Return');
    expect(button(SLIDES, AVA).getAttribute('aria-label')).toBe('Return, Group 1, Slides');
    expect(button(SLIDES, AVA).disabled).toBe(false);
    expect(mark(SLIDES, AVA)).toBe('Draft');
    expect(place(SLIDES, CARA).innerHTML).toBe('');
    expect(place(SLIDES, ELI).innerHTML).toBe('');
    // An event that changes nothing leaves the very same button: one swapped out under the pointer loses its click.
    const same = button(SLIDES, AVA);
    click(level(critRow(SLIDES, CARA, PICTURES), 2));
    await settled();
    expect(button(SLIDES, AVA)).toBe(same);
    expect(text(button(SLIDES, CARA))).toBe('Return');
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(place(SLIDES, AVA).innerHTML).toBe('');
  });

  it('a block drawn with a draft has it from the start, and a student’s own block names the student', async () => {
    await openList(ESSAY);
    Grader.setLevel(CID, BEN, ESSAY, QUESTION, 3, 0);
    window.PageAssignments.render();
    await settled();
    expect(text(button(ESSAY, BEN))).toBe('Return');
    expect(button(ESSAY, BEN).getAttribute('aria-label')).toBe('Return, Ben, Essay');
    expect(place(ESSAY, AVA).innerHTML).toBe('');
  });

  it('the first key in one of the block’s boxes, before anything is saved', async () => {
    await openList(SLIDES);
    const box = overall(SLIDES, CARA);
    type(box, 'C');
    await settled();
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(state(CARA, SLIDES)).not.toBe('draft');
    expect(place(SLIDES, AVA).innerHTML).toBe('');
    // More keys leave the same button.
    const same = button(SLIDES, CARA);
    box.value = 'Clear slides.';
    fire(box, 'input');
    await settled();
    expect(button(SLIDES, CARA)).toBe(same);
  });
});

describe('a press, and the Undo toast', () => {
  async function gradeBoth() {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    if (typeof dismissUndoToast === 'function') dismissUndoToast();
  }

  it('sends nothing at once: the toast names the block, the button reads Returning… and is disabled, and there is no question', async () => {
    await gradeBoth();
    click(button(SLIDES, AVA));
    await settled();
    expect(document.querySelector('.confirm-overlay')).toBe(null);
    expect(text(toast().querySelector('span'))).toBe('Returning to Group 1');
    expect(text(toast().querySelector('button'))).toBe('Undo');
    expect(text(button(SLIDES, AVA))).toBe('Returning…');
    expect(button(SLIDES, AVA).disabled).toBe(true);
    expect(returns).not.toHaveBeenCalled();
    expect(state(AVA, SLIDES)).toBe('draft');
    // The keys are on the button's place, where the teacher is.
    expect(document.activeElement).toBe(place(SLIDES, AVA));
    // The other group's Return is as it was.
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(button(SLIDES, CARA).disabled).toBe(false);
  });

  it('Undo sends nothing: the block is still a draft and Return is back, ready to press', async () => {
    await gradeBoth();
    click(button(SLIDES, AVA));
    await settled();
    click(toast().querySelector('button'));
    executeUndo();
    await settled();
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(toast()).toBe(null);
    expect(returns).not.toHaveBeenCalled();
    expect(state(AVA, SLIDES)).toBe('draft');
    expect(state(BEN, SLIDES)).toBe('draft');
    expect(mark(SLIDES, AVA)).toBe('Draft');
    expect(text(button(SLIDES, AVA))).toBe('Return');
    expect(button(SLIDES, AVA).disabled).toBe(false);
  });

  it('left alone, the toast closes after six seconds and the block is sent once: the dialog’s students, and no other block', async () => {
    await gradeBoth();
    const seen = block(SLIDES, AVA);
    click(button(SLIDES, AVA));
    await vi.advanceTimersByTimeAsync(UNDO_MS - 100);
    expect(returns).not.toHaveBeenCalled();
    expect(toast()).not.toBe(null);
    await vi.advanceTimersByTimeAsync(200);
    expect(toast()).toBe(null);
    expect(returns.mock.calls).toEqual([[CID, SLIDES, dialogIds(SLIDES, AVA)]]);
    expect(dialogIds(SLIDES, AVA)).toEqual([AVA, BEN]);
    expect([AVA, BEN].map(sid => state(sid, SLIDES))).toEqual(['returned', 'returned']);
    // The place is empty and the block's own mark says Returned; nothing was drawn again.
    expect(place(SLIDES, AVA).innerHTML).toBe('');
    expect(mark(SLIDES, AVA)).toBe('Returned ' + today());
    expect(block(SLIDES, AVA)).toBe(seen);
    // Every other block's draft is still a draft, with its Return.
    expect([CARA, DEV].map(sid => state(sid, SLIDES))).toEqual(['draft', 'draft']);
    expect(text(button(SLIDES, CARA))).toBe('Return');
    expect(mark(SLIDES, CARA)).toBe('Draft');
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(returns).toHaveBeenCalledTimes(1);
  });

  it('a second press while it waits does nothing: one toast, one send', async () => {
    await gradeBoth();
    click(button(SLIDES, AVA));
    await settled();
    const up = toast();
    // The button is disabled; a click that reaches the action all the same does nothing.
    click(button(SLIDES, AVA));
    await settled();
    expect(toast()).toBe(up);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(returns).toHaveBeenCalledTimes(1);
  });

  it('Return pressed in another block while one waits: the first is sent as its toast gives way, the second waits', async () => {
    await gradeBoth();
    click(button(SLIDES, AVA));
    await settled();
    click(button(SLIDES, CARA));
    await settled();
    expect(returns.mock.calls).toEqual([[CID, SLIDES, [AVA, BEN]]]);
    expect(text(toast().querySelector('span'))).toBe('Returning to Group 2');
    expect(text(button(SLIDES, CARA))).toBe('Returning…');
    expect(state(CARA, SLIDES)).toBe('draft');
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(returns.mock.calls[1]).toEqual([CID, SLIDES, [CARA, DEV]]);
  });

  it('a box still in use is left first, so its own save runs and what was typed goes with the grade', async () => {
    await openList(SLIDES);
    const box = overall(SLIDES, CARA);
    type(box, 'Clear slides.');
    await settled();
    expect(getScoreComment(CID, CARA, SLIDES)).toBe('');
    click(button(SLIDES, CARA));
    await settled();
    expect(getScoreComment(CID, CARA, SLIDES)).toBe('Clear slides.');
    expect(document.activeElement).toBe(place(SLIDES, CARA));
    expect(text(button(SLIDES, CARA))).toBe('Returning…');
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(returns.mock.calls).toEqual([[CID, SLIDES, [CARA, DEV]]]);
    expect(state(CARA, SLIDES)).toBe('returned');
  });

  it('typed and deleted again: the press finds nothing to return, sends nothing and shows no toast; the button goes', async () => {
    await openList(SLIDES);
    const box = overall(SLIDES, CARA);
    type(box, 'C');
    box.value = '';
    fire(box, 'input');
    await settled();
    click(button(SLIDES, CARA));
    await settled();
    expect(toast()).toBe(null);
    expect(place(SLIDES, CARA).innerHTML).toBe('');
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(returns).not.toHaveBeenCalled();
  });
});

describe('who is returned is who the grader dialog’s Return returns', () => {
  const send = async (aid, sid) => {
    click(button(aid, sid));
    await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
  };

  it('a member graded separately has a block and a Return of their own, and the group’s leaves them out', async () => {
    await openList(SLIDES);
    await change(SLIDES, { gradedSeparately: [BEN] });
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    click(level(critRow(SLIDES, BEN, SIGNIFICANCE), 2));
    await settled();
    expect(button(SLIDES, BEN).getAttribute('aria-label')).toBe('Return, Ben, Slides');
    await send(SLIDES, AVA);
    expect(returns.mock.calls[0]).toEqual([CID, SLIDES, dialogIds(SLIDES, AVA)]);
    expect(dialogIds(SLIDES, AVA)).toEqual([AVA]);
    expect([state(AVA, SLIDES), state(BEN, SLIDES)]).toEqual(['returned', 'draft']);
    await send(SLIDES, BEN);
    expect(returns.mock.calls[1]).toEqual([CID, SLIDES, [BEN]]);
    expect(state(BEN, SLIDES)).toBe('returned');
  });

  it('a row Graded Individually: a member’s own mark brings the group’s Return, and it goes to the dialog’s students', async () => {
    await openList(SLIDES);
    await change(SLIDES, { eachStudent: [PICTURES] });
    click(level(critRow(SLIDES, BEN, PICTURES), 4));
    await settled();
    expect(state(BEN, SLIDES)).toBe('draft');
    expect(text(button(SLIDES, AVA))).toBe('Return');
    await send(SLIDES, AVA);
    expect(returns.mock.calls).toEqual([[CID, SLIDES, dialogIds(SLIDES, AVA)]]);
    expect(state(BEN, SLIDES)).toBe('returned');
    expect([CARA, DEV].map(sid => state(sid, SLIDES))).not.toContain('returned');
  });

  it('a member apart on a row: the group’s Return goes to the dialog’s students', async () => {
    await openList(SLIDES);
    await change(SLIDES, { apart: { [BEN]: [SIGNIFICANCE] } });
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    await settled();
    expect(state(AVA, SLIDES)).toBe('draft');
    await send(SLIDES, AVA);
    expect(returns.mock.calls).toEqual([[CID, SLIDES, dialogIds(SLIDES, AVA)]]);
    expect(state(AVA, SLIDES)).toBe('returned');
    expect([CARA, DEV].map(sid => state(sid, SLIDES))).not.toContain('returned');
  });

  it('a member marked Missing is not a draft and brings no Return; the group’s Return is the dialog’s', async () => {
    await openList(SLIDES);
    const missing = sid =>
      card(SLIDES).querySelector('[data-action="toggleStudentStatus"][data-sid="' + sid + '"][data-status="NS"]');
    // Eli, Missing with nothing in: nothing to return.
    click(missing(ELI));
    await settled();
    expect(place(SLIDES, ELI).innerHTML).toBe('');
    click(level(critRow(SLIDES, CARA, SIGNIFICANCE), 2));
    await settled();
    expect(text(button(SLIDES, CARA))).toBe('Return');
    await send(SLIDES, CARA);
    expect(returns.mock.calls).toEqual([[CID, SLIDES, dialogIds(SLIDES, CARA)]]);
    expect([AVA, BEN, ELI].map(sid => state(sid, SLIDES))).not.toContain('returned');
  });

  it('work out for revision: a level there brings no Return, and a press after typing sends nothing', async () => {
    await openList(ESSAY);
    const real = globalThis.revisionWorkState;
    globalThis.revisionWorkState = (cid, sid, aid) => (sid === BEN && aid === ESSAY ? 'revising' : null);
    try {
      expect(GraderWork.heldForRevision(CID, BEN, ESSAY)).toBe(true);
      click(level(tagRow(ESSAY, BEN, QUESTION), 3));
      await settled();
      expect(place(ESSAY, BEN).innerHTML).toBe('');
      const box = overall(ESSAY, BEN);
      type(box, 'Fix the labels.');
      await settled();
      click(button(ESSAY, BEN));
      await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
      expect(returns).not.toHaveBeenCalled();
      expect(place(ESSAY, BEN).innerHTML).toBe('');
    } finally {
      globalThis.revisionWorkState = real;
    }
  });

  it('with To Return pressed the teacher keeps their place: the card stays and nothing is drawn again', async () => {
    await openList(SLIDES);
    click(level(critRow(SLIDES, AVA, SIGNIFICANCE), 3));
    // A draft on another piece, so To Return still has something to list.
    Grader.setLevel(CID, ELI, ESSAY, QUESTION, 3, 0);
    window.PageAssignments.render();
    await settled();
    click(document.querySelector('.atb-show [data-show="toreturn"]'));
    await settled();
    expect(document.querySelector('.atb-show [data-show="toreturn"]').getAttribute('aria-pressed')).toBe('true');
    const drawn = vi.spyOn(window.PageAssignments, 'render');
    const seen = block(SLIDES, AVA);
    await send(SLIDES, AVA);
    expect(state(AVA, SLIDES)).toBe('returned');
    // The card's last draft is returned, and the card is still under the teacher: the same block, not drawn again.
    expect(block(SLIDES, AVA)).toBe(seen);
    expect(drawn).not.toHaveBeenCalled();
    expect(mark(SLIDES, AVA)).toBe('Returned ' + today());
    drawn.mockRestore();
  });
});
