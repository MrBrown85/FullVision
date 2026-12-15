/**
 * A student's two Overall Comment boxes on the Assignments page are one comment (teacher/assign-inputs.js,
 * _overallCommentChanged).
 *
 * A piece with a rubric and a competency outside it draws two blocks a student on the class list, the rubric's and
 * the competency's, and each ends with an Overall Comment box for the same student and piece. They were not kept
 * in step: a comment typed and saved in one left the other holding the old text, and going into that one and out
 * again saved the old text (often nothing) over the comment. A teacher's comment was wiped without a word.
 *
 * Held here: the other box takes each key as it is typed and the same has-text mark; leaving it writes nothing;
 * both directions; clearing the comment on purpose still clears it, once; another student's boxes are never
 * touched; the box the teacher is in is never written over; a box left holding the saved comment writes nothing
 * (the save's own guard, which was always there); and group work, where the group's two boxes carry the member
 * the grade is copied from and a member graded separately keeps their own. The real browser is
 * e2e/assignments-overall-comment-twins.spec.js.
 */
import './setup.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  U,
  seedClass,
  clearClass,
  fire,
  leave,
  typeAndLeave,
  openAssignments,
  closePages,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const POSTER = U(34); // a rubric and a competency outside it, each student their own: two blocks a student
const MURAL = U(35); // the same as group work: Ava, Ben and Cara, with Cara graded separately; Dev in no group
const ESSAY = U(36); // the rubric alone: one block a student
const QUESTION = U(41);
const PLAN = U(42);
const POSTER_RUBRIC = U(81);
const LAYOUT = U(82);
const WORDS = { 1: 'With help', 2: 'With reminders', 3: 'On their own', 4: 'And helps others' };

function seed() {
  seedClass(CID, {
    students: [
      { id: AVA, firstName: 'Ava', lastName: 'Adams' },
      { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      { id: CARA, firstName: 'Cara', lastName: 'Chen' },
      { id: DEV, firstName: 'Dev', lastName: 'Dhillon' },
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
        id: POSTER_RUBRIC,
        name: 'Poster',
        criteria: [{ id: LAYOUT, name: 'Layout', tagIds: [QUESTION], levels: WORDS, checks: [] }],
      },
    ],
    assessments: [
      { id: POSTER, title: 'Poster', rubricId: POSTER_RUBRIC, tagIds: [PLAN], date: '2026-10-13', type: 'summative' },
      {
        id: MURAL,
        title: 'Mural',
        rubricId: POSTER_RUBRIC,
        tagIds: [PLAN],
        date: '2026-10-14',
        type: 'summative',
        collaboration: 'group',
        groups: [[AVA, BEN, CARA]],
        gradedSeparately: [CARA],
      },
      { id: ESSAY, title: 'Essay', rubricId: POSTER_RUBRIC, tagIds: [], date: '2026-10-15', type: 'summative' },
    ],
    scores: {},
    statuses: {},
  });
}

const settled = () => new Promise(r => setTimeout(r, 10));
const card = aid => document.getElementById('ac-' + aid);
// The student's Overall Comment boxes on the piece's card, in the page's order.
const boxes = (aid, sid) =>
  Array.from(card(aid).querySelectorAll('.rsg-overall-comment[data-sid="' + sid + '"][data-aid="' + aid + '"]'));
// A key typed in a box: the teacher is in it, and it holds what they have typed so far.
const type = (box, value) => {
  box.focus();
  box.value = value;
  fire(box, 'input');
};
// Into a box and out again without a key.
const visit = box => {
  box.focus();
  leave(box);
};

async function openList(aid) {
  openAssignments(seed, CID, { open: aid });
  await settled();
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  closePages();
  clearClass(CID);
  localStorage.clear();
});

describe('a student’s two Overall Comment boxes are one comment', () => {
  it('the piece draws two blocks a student, each with a box for the same student and piece', async () => {
    await openList(POSTER);
    expect(card(POSTER).querySelectorAll('.rsg-student[data-status-student="' + AVA + '"]').length).toBe(2);
    expect(boxes(POSTER, AVA).length).toBe(2);
    expect(boxes(POSTER, BEN).length).toBe(2);
  });

  it.each([
    ['the first block, then the second box is visited', 0, 1],
    ['the second block, then the first box is visited', 1, 0],
  ])('typed and saved in %s: nothing is written and the comment stands', async (_, typedIn, visited) => {
    await openList(POSTER);
    const typed = boxes(POSTER, AVA)[typedIn];
    const other = boxes(POSTER, AVA)[visited];
    typeAndLeave(typed, 'Clear labels on every part.');
    await settled();
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Clear labels on every part.');
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    visit(other);
    await settled();
    // The bug: this wrote the other box's old text, nothing at all, over the comment.
    expect(wrote).not.toHaveBeenCalled();
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Clear labels on every part.');
    // The other block's box shows the comment too, marked as holding text: it is the same comment.
    expect(other.value).toBe('Clear labels on every part.');
    expect(other.classList.contains('has-text')).toBe(true);
    // And back through the first again.
    visit(typed);
    await settled();
    expect(wrote).not.toHaveBeenCalled();
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Clear labels on every part.');
  });

  it('the other box follows each key as it is typed, before anything is saved', async () => {
    await openList(POSTER);
    const [one, two] = boxes(POSTER, AVA);
    type(one, 'C');
    expect(two.value).toBe('C');
    expect(two.classList.contains('has-text')).toBe(true);
    type(one, 'Clear');
    expect(two.value).toBe('Clear');
    expect(getScoreComment(CID, AVA, POSTER)).toBe('');
    // Typed away again: the other loses its mark with its text.
    type(one, '');
    expect(two.value).toBe('');
    expect(two.classList.contains('has-text')).toBe(false);
    // Only spaces is no text.
    type(one, '   ');
    expect(two.classList.contains('has-text')).toBe(false);
  });

  it('saved off the typing timer, with the teacher still in the box: the other box’s visit writes nothing', async () => {
    await openList(POSTER);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const [one, two] = boxes(POSTER, AVA);
    type(one, 'Saved while typing');
    await vi.advanceTimersByTimeAsync(1000);
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Saved while typing');
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    leave(one);
    visit(two);
    await vi.advanceTimersByTimeAsync(1000);
    expect(wrote).not.toHaveBeenCalled();
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Saved while typing');
  });

  it('changed in the second box: the first follows, and one save carries the new text', async () => {
    await openList(POSTER);
    const [one, two] = boxes(POSTER, AVA);
    typeAndLeave(one, 'First draft');
    await settled();
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    typeAndLeave(two, 'Second draft');
    await settled();
    expect(one.value).toBe('Second draft');
    visit(one);
    await settled();
    expect(wrote.mock.calls.map(c => c[3])).toEqual(['Second draft']);
    expect(getScoreComment(CID, AVA, POSTER)).toBe('Second draft');
  });

  it('emptied on purpose in one box: the other is empty too, and the comment is cleared once', async () => {
    await openList(POSTER);
    const [one, two] = boxes(POSTER, AVA);
    typeAndLeave(one, 'Clear labels on every part.');
    await settled();
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    typeAndLeave(two, '');
    await settled();
    expect(getScoreComment(CID, AVA, POSTER)).toBe('');
    expect(one.value).toBe('');
    expect(one.classList.contains('has-text')).toBe(false);
    visit(one);
    await settled();
    expect(wrote.mock.calls.map(c => c[3])).toEqual(['']);
  });

  it('another student’s boxes are never touched, and nothing is saved for them', async () => {
    await openList(POSTER);
    typeAndLeave(boxes(POSTER, BEN)[0], 'Ben’s own comment');
    await settled();
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    typeAndLeave(boxes(POSTER, AVA)[0], 'Ava’s comment');
    await settled();
    typeAndLeave(boxes(POSTER, AVA)[1], '');
    await settled();
    expect(boxes(POSTER, BEN).map(b => b.value)).toEqual(['Ben’s own comment', 'Ben’s own comment']);
    expect(boxes(POSTER, CARA).map(b => b.value)).toEqual(['', '']);
    expect(wrote.mock.calls.map(c => c[1])).toEqual([AVA, AVA]);
    expect(getScoreComment(CID, BEN, POSTER)).toBe('Ben’s own comment');
  });

  it('the box the teacher is in is never written over by its twin', async () => {
    await openList(POSTER);
    const [one, two] = boxes(POSTER, AVA);
    type(two, 'Being typed here');
    // The first box changes while the teacher is in the second (the comment bank's pick writes a box this way).
    one.value = 'Picked from the bank';
    fire(one, 'input');
    expect(two.value).toBe('Being typed here');
  });

  it('a box left holding the saved comment writes nothing (one block a student)', async () => {
    await openList(ESSAY);
    expect(boxes(ESSAY, AVA).length).toBe(1);
    const [only] = boxes(ESSAY, AVA);
    typeAndLeave(only, 'On their own');
    await settled();
    const wrote = vi.spyOn(Grader, 'setOverallComment');
    visit(only);
    // The same words with a space after them are the same comment.
    typeAndLeave(only, 'On their own ');
    await settled();
    expect(wrote).not.toHaveBeenCalled();
    expect(getScoreComment(CID, AVA, ESSAY)).toBe('On their own');
  });
});

describe('group work with a rubric and a competency outside it', () => {
  it('the group’s two boxes carry the member its grade is copied from, and a member graded separately has their own', async () => {
    await openList(MURAL);
    // Ava's and Ben's group is drawn through Ava; Ben has no box of his own. Cara is graded separately; Dev is in no group.
    expect(boxes(MURAL, AVA).length).toBe(2);
    expect(boxes(MURAL, BEN).length).toBe(0);
    expect(boxes(MURAL, CARA).length).toBe(2);
    expect(boxes(MURAL, DEV).length).toBe(2);
  });

  it.each([
    ['first', 0, 1],
    ['second', 1, 0],
  ])(
    'a comment typed in the group’s %s box is in its other box, and visiting that one wipes no member’s comment',
    async (_, typedIn, visited) => {
      await openList(MURAL);
      typeAndLeave(boxes(MURAL, CARA)[0], 'Cara’s own comment');
      await settled();
      typeAndLeave(boxes(MURAL, AVA)[typedIn], 'For the group');
      await settled();
      const wrote = vi.spyOn(Grader, 'setOverallComment');
      visit(boxes(MURAL, AVA)[visited]);
      await settled();
      expect(wrote).not.toHaveBeenCalled();
      expect(boxes(MURAL, AVA)[visited].value).toBe('For the group');
      expect(getScoreComment(CID, AVA, MURAL)).toBe('For the group');
      expect(getScoreComment(CID, BEN, MURAL)).toBe('For the group');
      // The member graded separately keeps their own comment in both of their boxes, and so does Dev.
      expect(getScoreComment(CID, CARA, MURAL)).toBe('Cara’s own comment');
      expect(boxes(MURAL, CARA).map(b => b.value)).toEqual(['Cara’s own comment', 'Cara’s own comment']);
      expect(boxes(MURAL, DEV).map(b => b.value)).toEqual(['', '']);
      visit(boxes(MURAL, CARA)[1]);
      await settled();
      expect(wrote).not.toHaveBeenCalled();
      expect(getScoreComment(CID, CARA, MURAL)).toBe('Cara’s own comment');
    },
  );
});
