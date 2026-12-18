/**
 * The Assignments page's grading list on a pair or group piece whose rows split (teacher/assign-group-lines.ts;
 * docs/plans/graded-for-plan.md). Found Dec 2 on Light Refraction Lab: a row Graded Individually was drawn as one
 * row for the group, and a level chosen there was saved for one member only.
 *
 * Each test presses the real page on a linkedom document and reads what each student holds afterwards. What must
 * never happen: a control on the group's line writing a mark for a member on a row Graded Individually or on a row
 * they are apart on, or a member's own line writing for anyone else.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  levels,
  entries,
  click,
  fire,
  key,
  tick,
  typeAndLeave,
  confirmOk,
  toastText,
  openAssignments,
  closePages,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const ELI = U(15);
const FAY = U(16);
const LAB = U(31); // a rubric, rows split
const PLAIN = U(32); // a rubric, group work with nothing split
const ESSAY = U(33); // competencies, rows split
const SIX = U(34); // a Six-Point rubric, rows split
const SP = U(35); // a Single-Point rubric, rows split
const QUESTION = U(41);
const PLAN = U(42);
const RUBRIC = U(71);
const SAFETY = U(72);
const METHOD = U(73);
const REPORT = U(74);
const SIX_RUBRIC = U(75);
const SIX_A = U(76);
const SIX_B = U(77);
const SP_RUBRIC = U(78);
const SP_A = U(79);
const SP_B = U(80);
const GOGGLES = U(81);
const STATION = U(82);

const WORDS = { 1: 'With help', 2: 'With reminders', 3: 'On their own', 4: 'And helps others' };
const entry = (sid, aid, tid, score, more) => ({
  id: sid + ':' + aid + ':' + tid,
  assessmentId: aid,
  tagId: tid,
  score,
  date: '2026-10-10',
  type: 'summative',
  note: '',
  created: '2026-10-10T17:00:00.000Z',
  ...more,
});
const GROUPS = [
  [AVA, BEN, CARA],
  [ELI, FAY],
];

function seed(more) {
  seedClass(CID, {
    students: [
      { id: AVA, firstName: 'Ava', lastName: 'Adams' },
      { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      { id: CARA, firstName: 'Cara', lastName: 'Chen' },
      { id: DEV, firstName: 'Dev', lastName: 'Das' },
      { id: ELI, firstName: 'Eli', lastName: 'Evans' },
      { id: FAY, firstName: 'Fay', lastName: 'Fox' },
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
        name: 'Lab Skills',
        style: 'advanced',
        criteria: [
          {
            id: SAFETY,
            name: 'Safety',
            tagIds: [],
            levels: WORDS,
            checks: [
              { id: GOGGLES, level: 3, label: 'Goggles on' },
              { id: STATION, level: 3, label: 'Cleans the station' },
            ],
          },
          { id: METHOD, name: 'Method', tagIds: [], levels: WORDS, checks: [] },
          { id: REPORT, name: 'Report', tagIds: [], levels: WORDS, checks: [] },
        ],
      },
      {
        id: SP_RUBRIC,
        name: 'Single Point',
        style: 'single_point',
        criteria: [
          { id: SP_A, name: 'Claim', tagIds: [], levels: { 3: 'Makes a claim' }, checks: [] },
          { id: SP_B, name: 'Evidence', tagIds: [], levels: { 3: 'Backs it up' }, checks: [] },
        ],
      },
      {
        id: SIX_RUBRIC,
        name: 'Six Point',
        scale: RubricScale.BC_SIX.map(c => ({ ...c })),
        criteria: [
          { id: SIX_A, name: 'Ideas', tagIds: [], levels: {}, checks: [] },
          { id: SIX_B, name: 'Voice', tagIds: [], levels: {}, checks: [] },
        ],
      },
    ],
    assessments: [
      {
        id: LAB,
        title: 'Lab',
        rubricId: RUBRIC,
        tagIds: [],
        date: '2026-10-12',
        type: 'summative',
        collaboration: 'group',
        groups: GROUPS,
        eachStudent: [SAFETY],
        apart: { [CARA]: [METHOD] },
      },
      {
        id: PLAIN,
        title: 'Plain',
        rubricId: RUBRIC,
        tagIds: [],
        date: '2026-10-13',
        type: 'summative',
        collaboration: 'group',
        groups: GROUPS,
      },
      {
        id: ESSAY,
        title: 'Essay',
        tagIds: [QUESTION, PLAN],
        date: '2026-10-10',
        type: 'summative',
        collaboration: 'group',
        groups: GROUPS,
        eachStudent: [QUESTION],
        apart: { [BEN]: [PLAN] },
      },
      {
        id: SP,
        title: 'Single',
        rubricId: SP_RUBRIC,
        tagIds: [],
        date: '2026-10-15',
        type: 'summative',
        collaboration: 'group',
        groups: GROUPS,
        eachStudent: [SP_A],
      },
      {
        id: SIX,
        title: 'Six',
        rubricId: SIX_RUBRIC,
        tagIds: [],
        date: '2026-10-14',
        type: 'summative',
        collaboration: 'group',
        groups: GROUPS,
        eachStudent: [SIX_A],
      },
    ],
    scores: {},
    statuses: {},
    ...more,
  });
}

const card = aid => document.getElementById('ac-' + aid);
const inCard = (aid, selector) => card(aid).querySelector(selector);
const allIn = (aid, selector) => Array.from(card(aid).querySelectorAll(selector));
const critRow = (aid, sid, crit) =>
  inCard(aid, '.rsg-criterion-row[data-student="' + sid + '"][data-criterion="' + crit + '"]');
const tagRow = (aid, sid, tag) =>
  inCard(aid, '.rsg-criterion-row.is-tag[data-student="' + sid + '"][data-tag="' + tag + '"]');
const levelOf = (row, n) => row.querySelector('.rsg-level.l' + n);
const groupBlock = (aid, n) => allIn(aid, '.rsg-student')[n];
const field = () => document.getElementById('crit-comment-input');
const separately = aid => getAssessments(CID).find(a => a.id === aid).gradedSeparately || [];
const all = aid => [AVA, BEN, CARA, DEV, ELI, FAY].map(sid => levels(CID, sid, aid));

describe('the Assignments list on group work whose rows split', () => {
  let session = null;
  function open(aid, more) {
    openAssignments(() => seed(more), CID, { open: aid });
    session = signIn();
  }

  afterEach(() => {
    if (typeof dismissUndoToast === 'function') dismissUndoToast();
    if (session) session.signOut();
    session = null;
    closePages();
    clearClass(CID);
  });

  describe('what is drawn', () => {
    it('a row Graded Individually is a line for each member; a row of the group’s is one line, for a member with the group', () => {
      open(LAB);
      const g1 = groupBlock(LAB, 0);
      const each = g1.querySelector('.gfl-rows.is-each');
      expect(each.getAttribute('aria-label')).toBe('Safety, Graded Individually');
      expect(Array.from(each.querySelectorAll('.rsg-criterion-row')).map(r => r.dataset.student)).toEqual([
        AVA,
        BEN,
        CARA,
      ]);
      expect(Array.from(each.querySelectorAll('.gfl-who')).map(el => el.textContent)).toEqual([
        'AAAva Adams',
        'BBBen Brown',
        'CCCara Chen',
      ]);
      // Method: its name, then the group's line (for Ava, who is with the group there), named for the group, then
      // Cara's own line; each part named as the desktop grader names its grids.
      const method = Array.from(g1.querySelectorAll('.rsg-criterion-row[data-criterion="' + METHOD + '"]'));
      expect(method.map(r => r.dataset.student)).toEqual([AVA, CARA]);
      const wrap = method[0].closest('.gfl-rows').parentElement;
      expect(wrap.querySelector('.gfl-row-name').textContent).toBe('Method');
      expect(Array.from(wrap.querySelectorAll('.gfl-rows')).map(el => el.getAttribute('aria-label'))).toEqual([
        'Method, Graded for the Group',
        'Method, Graded Separately',
      ]);
      expect(method[0].querySelector('.gfl-who.is-group').textContent).toBe('Group 1');
      expect(method[1].querySelector('.gfl-who').textContent).toContain('Cara Chen');
      expect(method[1].querySelector('.student-avatar')).not.toBe(null);
      // Report: the group's line alone, as before.
      expect(
        Array.from(g1.querySelectorAll('.rsg-criterion-row[data-criterion="' + REPORT + '"]')).map(
          r => r.dataset.student,
        ),
      ).toEqual([AVA]);
      // A student in no group is drawn as before.
      expect(critRow(LAB, DEV, SAFETY).querySelector('.gfl-who')).toBe(null);
      expect(card(LAB).querySelectorAll('.rsg-criterion-row[data-student="' + DEV + '"]').length).toBe(3);
    });

    it('group work with nothing split is drawn as before: no member lines, the group’s rows for its first member', () => {
      open(PLAIN);
      expect(card(PLAIN).querySelector('.gfl-rows, .gfl-who, .gfl-line')).toBe(null);
      const g1 = groupBlock(PLAIN, 0);
      expect(Array.from(g1.querySelectorAll('.rsg-criterion-row')).map(r => r.dataset.student)).toEqual([
        AVA,
        AVA,
        AVA,
      ]);
    });

    it('with everyone apart on a group’s row, a sentence and nothing to grade there', () => {
      openAssignments(
        () => {
          seed();
          const a = getAssessments(CID).find(x => x.id === LAB);
          a.apart = { [AVA]: [REPORT], [BEN]: [REPORT], [CARA]: [METHOD, REPORT] };
        },
        CID,
        { open: LAB },
      );
      const g1 = groupBlock(LAB, 0);
      expect(g1.querySelector('.gfl-all-apart-text').textContent).toBe(
        'Everyone in Group 1 is graded separately on this row.',
      );
      expect(g1.querySelector('.rsg-criterion-row[data-criterion="' + REPORT + '"] .gfl-who.is-group')).toBe(null);
      expect(
        Array.from(g1.querySelectorAll('.rsg-criterion-row[data-criterion="' + REPORT + '"]')).map(
          r => r.dataset.student,
        ),
      ).toEqual([AVA, BEN, CARA]);
    });

    it('with the only member left with the group Missing, a sentence says so, and there is nothing to grade', () => {
      openAssignments(
        () => {
          seed({ statuses: { [BEN + ':' + LAB]: 'NS' } });
          getAssessments(CID).find(x => x.id === LAB).apart = { [AVA]: [REPORT], [CARA]: [METHOD, REPORT] };
        },
        CID,
        { open: LAB },
      );
      const g1 = groupBlock(LAB, 0);
      expect(g1.querySelector('.gfl-all-apart-text').textContent).toBe(
        'Ben Brown is Missing, so no one in Group 1 is graded for the group on this row.',
      );
      expect(
        Array.from(g1.querySelectorAll('.rsg-criterion-row[data-criterion="' + REPORT + '"]')).map(
          r => r.dataset.student,
        ),
      ).toEqual([AVA, CARA]);
    });

    it('rows that cannot be read are set aside with a sentence, and Fill Row writes nothing', () => {
      openAssignments(
        () => {
          seed();
          // The rubric is gone from the class while the piece still names it: its rows can't be read.
          _cache.rubrics[CID] = [];
        },
        CID,
        { open: LAB },
      );
      session = signIn();
      const g1 = groupBlock(LAB, 0);
      expect(g1.querySelector('.gfl-refused').textContent).toContain('This rubric hasn’t loaded');
      expect(g1.querySelector('.rsg-criterion-row')).toBe(null);
      click(g1.querySelector('[data-action="fillScoresAndClose"][data-score="3"]'));
      expect(all(LAB)).toEqual([{}, {}, {}, {}, {}, {}]);
      // Nothing written, nothing thrown (it ran querySelectorAll('') and threw), no "Row filled", no Undo.
      const lab = getAssessments(CID).find(a => a.id === LAB);
      expect(AssignGroupLines.fillRefused(CID, lab, AVA)).toBe(true);
      expect(() => AssignLevels.fillScores(LAB, AVA, 3, 'row')).not.toThrow();
      expect(() => AssignRubricGrading.fillRubricScores(LAB, AVA, 3, 'row')).not.toThrow();
      const selector = AssignGroupLines.fillRow(
        CID,
        lab,
        AVA,
        3,
        [{ id: SAFETY, keys: [SAFETY] }],
        '.rsg-criterion-row',
      );
      expect(document.querySelectorAll(selector).length).toBe(0);
      expect(all(LAB)).toEqual([{}, {}, {}, {}, {}, {}]);
      expect(document.querySelector('#undo-toast.show, #undo-toast.visible')).toBe(null);
      expect(document.querySelector('.col-fill-menu.open')).toBe(null);
    });

    it('Grade by Competencies is not offered on rubric work whose rows split, and the rubric is always drawn', () => {
      open(LAB);
      const lab = getAssessments(CID).find(a => a.id === LAB);
      const plain = getAssessments(CID).find(a => a.id === PLAIN);
      expect(AssignGroupLines.showRubric(CID, lab, { [LAB]: false })).toBe(true);
      expect(AssignGroupLines.showRubric(CID, plain, { [PLAIN]: false })).toBe(false);
      expect(AssignGroupLines.viewMenuHtml(CID, lab, true, () => 'item')).toBe('');
      expect(card(LAB).querySelector('[data-action="setRubricView"]')).toBe(null);
    });
  });

  describe('levels, keys and Clear', () => {
    it('a level on a member’s line is theirs alone', () => {
      open(LAB);
      click(levelOf(critRow(LAB, BEN, SAFETY), 3));
      expect(all(LAB)).toEqual([{}, { [SAFETY]: 3 }, {}, {}, {}, {}]);
      expect(separately(LAB)).toEqual([]);
    });

    it('the group’s line reaches the members with the group, never a member apart; the apart line is theirs', () => {
      open(LAB);
      click(levelOf(critRow(LAB, AVA, METHOD), 4));
      expect(all(LAB)).toEqual([{ [METHOD]: 4 }, { [METHOD]: 4 }, {}, {}, {}, {}]);
      click(levelOf(critRow(LAB, CARA, METHOD), 2));
      expect(all(LAB)).toEqual([{ [METHOD]: 4 }, { [METHOD]: 4 }, { [METHOD]: 2 }, {}, {}, {}]);
      // The group's last row reaches all three.
      click(levelOf(critRow(LAB, AVA, REPORT), 1));
      expect(levels(CID, CARA, LAB)).toEqual({ [METHOD]: 2, [REPORT]: 1 });
      expect(separately(LAB)).toEqual([]);
    });

    it('the number keys, + and − and Backspace on a line write for that line’s student only', () => {
      open(LAB);
      click(critRow(LAB, CARA, SAFETY));
      key(document.body, '2');
      expect(all(LAB)).toEqual([{}, {}, { [SAFETY]: 2 }, {}, {}, {}]);
      click(critRow(LAB, CARA, SAFETY));
      key(document.body, '=');
      expect(levels(CID, CARA, LAB)).toEqual({ [SAFETY]: '2+' });
      // The group's Method line, then down to Cara's own Method line.
      click(critRow(LAB, AVA, METHOD));
      key(document.body, '3');
      key(document.body, '1');
      expect(all(LAB)).toEqual([{ [METHOD]: 3 }, { [METHOD]: 3 }, { [SAFETY]: '2+', [METHOD]: 1 }, {}, {}, {}]);
      click(critRow(LAB, CARA, METHOD));
      key(document.body, 'Backspace');
      expect(all(LAB)).toEqual([{ [METHOD]: 3 }, { [METHOD]: 3 }, { [SAFETY]: '2+', [METHOD]: 0 }, {}, {}, {}]);
      expect(toastText()).toBe('Score cleared');
    });

    it('a Six-Point rubric’s line takes its own scores, for that member', () => {
      open(SIX);
      const row = critRow(SIX, BEN, SIX_A);
      click(row.querySelector('[data-action="selectSixScore"][data-six="5"]'));
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, SIX))).toEqual([{}, { [SIX_A]: '3+' }, {}]);
      click(critRow(SIX, AVA, SIX_B).querySelector('[data-action="selectSixScore"][data-six="6"]'));
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, SIX))).toEqual([
        { [SIX_B]: 4 },
        { [SIX_A]: '3+', [SIX_B]: 4 },
        { [SIX_B]: 4 },
      ]);
    });
  });

  describe('Fill Row, Clear and Set Everyone To', () => {
    const fill = (aid, sid, score, action = 'fillRubricScoresAndClose') =>
      click(inCard(aid, '[data-action="' + action + '"][data-sid="' + sid + '"][data-score="' + score + '"]'));

    it('Fill Row on a group sets every line its block shows: the group’s rows, and each member’s own', () => {
      open(LAB);
      fill(LAB, AVA, 3);
      const three = { [SAFETY]: 3, [METHOD]: 3, [REPORT]: 3 };
      expect(all(LAB)).toEqual([three, three, three, {}, {}, {}]);
      expect(toastText()).toBe('Row filled');
      expect(separately(LAB)).toEqual([]);
      // A member's own line keeps its own value through a later Fill of the group's line.
      click(levelOf(critRow(LAB, CARA, METHOD), 1));
      click(levelOf(critRow(LAB, AVA, METHOD), 4));
      expect(levels(CID, CARA, LAB)[METHOD]).toBe(1);
      fill(LAB, AVA, 0);
      const none = { [SAFETY]: 0, [METHOD]: 0, [REPORT]: 0 };
      expect(all(LAB)).toEqual([none, none, none, {}, {}, {}]);
      expect(toastText()).toBe('Row cleared');
    });

    it('Fill Row leaves out a member marked Missing', () => {
      open(LAB, { statuses: { [BEN + ':' + LAB]: 'NS' } });
      expect(inCard(LAB, '.gfl-line.is-away .rsg-criterion-row').dataset.student).toBe(BEN);
      fill(LAB, AVA, 2);
      const two = { [SAFETY]: 2, [METHOD]: 2, [REPORT]: 2 };
      expect(all(LAB)).toEqual([two, {}, two, {}, {}, {}]);
    });

    it('Fill Column sets the criterion on every line, each for its own student, and leaves out a student Missing', () => {
      open(LAB, { statuses: { [BEN + ':' + LAB]: 'NS' } });
      // Fill Column has no button on the list; it is the page's own fill, run for one criterion.
      AssignRubricGrading.fillRubricScores(LAB, SAFETY, 3, 'col');
      expect(all(LAB)).toEqual([
        { [SAFETY]: 3 },
        {},
        { [SAFETY]: 3 },
        { [SAFETY]: 3 },
        { [SAFETY]: 3 },
        { [SAFETY]: 3 },
      ]);
      // A group's row with Cara apart: Ava's write is copied to the group (Ben is Missing), Cara's is her own.
      AssignRubricGrading.fillRubricScores(LAB, METHOD, 2, 'col');
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, LAB)[METHOD])).toEqual([2, undefined, 2]);
      expect(critRow(LAB, CARA, METHOD).querySelector('.rsg-level.active').classList).toContain('l2');
      expect(toastText()).toBe('Criterion filled');
      expect(separately(LAB)).toEqual([]);
    });

    it('Set Everyone To sets each line with nothing on it, and leaves a member’s own marks', () => {
      open(LAB, {
        scores: { [BEN]: [entry(BEN, LAB, SAFETY, 1)], [CARA]: [entry(CARA, LAB, METHOD, 2)] },
      });
      click(inCard(LAB, '[data-action="confirmFillRubricAll"][data-score="3"]'));
      confirmOk();
      expect(all(LAB)).toEqual([
        { [SAFETY]: 3, [METHOD]: 3, [REPORT]: 3 },
        { [SAFETY]: 1, [METHOD]: 3, [REPORT]: 3 },
        { [SAFETY]: 3, [METHOD]: 2, [REPORT]: 3 },
        { [SAFETY]: 3, [METHOD]: 3, [REPORT]: 3 },
        { [SAFETY]: 3, [METHOD]: 3, [REPORT]: 3 },
        { [SAFETY]: 3, [METHOD]: 3, [REPORT]: 3 },
      ]);
      expect(separately(LAB)).toEqual([]);
    });
  });

  describe('comments, checklists, Missing and Excused', () => {
    function type(text) {
      field().value = text;
      fire(field(), 'input');
    }

    it('the group’s comment reaches the members with the group; a member’s line comment is theirs', () => {
      open(LAB);
      click(critRow(LAB, AVA, METHOD).querySelector('[data-action="openCriterionComment"]'));
      expect(field().getAttribute('aria-label')).toBe('Comment on Method for Group 1');
      // A line for one student is offered for the members with the group, not Cara (she has her own line).
      expect(
        Array.from(critRow(LAB, AVA, METHOD).querySelectorAll('.rsg-crit-each-btn')).map(b => b.dataset.own),
      ).toEqual([AVA, BEN]);
      type('Clear steps');
      key(field(), 'Escape');
      const note = sid => (entries(CID, sid, LAB).find(e => e.tagId === METHOD) || {}).critNote || '';
      expect([AVA, BEN, CARA].map(note)).toEqual(['Clear steps', 'Clear steps', '']);

      click(critRow(LAB, CARA, METHOD).querySelector('[data-action="openCriterionComment"]'));
      expect(field().getAttribute('aria-label')).toBe('Comment on Method for Cara');
      type('Redo the trial');
      key(field(), 'Escape');
      expect([AVA, BEN, CARA].map(note)).toEqual(['Clear steps', 'Clear steps', 'Redo the trial']);

      // On a row Graded Individually a member's comment is their line of their own (critOwn), the field the
      // graders write there (GraderRowNotes.eachHtml), so one box is one stored comment everywhere.
      const safety = field => sid => (entries(CID, sid, LAB).find(e => e.tagId === SAFETY) || {})[field] || '';
      click(critRow(LAB, BEN, SAFETY).querySelector('[data-action="openCriterionComment"]'));
      expect(field().getAttribute('aria-label')).toBe('Comment on Safety for Ben');
      type('Goggles!');
      key(field(), 'Escape');
      expect([AVA, BEN, CARA].map(safety('critOwn'))).toEqual(['', 'Goggles!', '']);
      expect([AVA, BEN, CARA].map(safety('critNote'))).toEqual(['', '', '']);
      expect(critRow(LAB, BEN, SAFETY).querySelector('.rsg-crit-note').textContent).toBe('Goggles!');
      expect(critRow(LAB, BEN, SAFETY).querySelector('.rsg-crit-comment').classList).toContain('has-comment');
      // Cleared on his line, for him alone.
      click(critRow(LAB, BEN, SAFETY).querySelector('[data-action="openCriterionComment"]'));
      expect(field().value).toBe('Goggles!');
      type('');
      key(field(), 'Escape');
      expect([AVA, BEN, CARA].map(safety('critOwn'))).toEqual(['', '', '']);
    });

    it('on a row Graded Individually, the graders’ comment shows in the box, and an earlier one under it', () => {
      open(LAB, {
        scores: {
          [AVA]: [entry(AVA, LAB, SAFETY, 2, { critOwn: 'Tie your hair back', critNote: 'All wore goggles' })],
        },
      });
      const line = critRow(LAB, AVA, SAFETY);
      expect(line.querySelector('.rsg-crit-note').textContent).toBe('Tie your hair back');
      expect(line.querySelector('.rsg-crit-own-note').textContent).toBe('Earlier Comment: All wore goggles');
      click(line.querySelector('[data-action="openCriterionComment"]'));
      expect(field().value).toBe('Tie your hair back');
      const earlier = critRow(LAB, AVA, SAFETY).querySelector('.rsg-crit-own-input');
      expect(earlier.closest('.rsg-crit-own').querySelector('label').textContent).toBe('Earlier Comment');
      expect(earlier.value).toBe('All wore goggles');
      // The earlier comment cleared there, for Ava alone; her own line stays.
      earlier.value = '';
      CritComment.input(earlier);
      key(field(), 'Escape');
      const held = entries(CID, AVA, LAB).find(e => e.tagId === SAFETY) || {};
      expect([held.critOwn, held.critNote || '']).toEqual(['Tie your hair back', '']);
    });

    it('Tab and the arrow keys pass over a member’s line while they are Missing; no comment opens there', () => {
      open(LAB, { statuses: { [BEN + ':' + LAB]: 'NS' } });
      // The arrow keys: from Ava's Safety line down to Cara's, past Ben's.
      click(critRow(LAB, AVA, SAFETY));
      key(document.body, 'ArrowDown');
      expect(critRow(LAB, CARA, SAFETY).classList).toContain('kb-focus');
      key(document.body, '2');
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, LAB))).toEqual([{}, {}, { [SAFETY]: 2 }]);
      // Tab from Ava's Safety comment goes on to Cara's. (linkedom draws nothing: every Comment has a box here.)
      allIn(LAB, '.rsg-crit-comment, .rsg-overall-comment').forEach(el => (el.getClientRects = () => [{}]));
      click(critRow(LAB, AVA, SAFETY).querySelector('[data-action="openCriterionComment"]'));
      key(field(), 'Tab');
      expect(field().getAttribute('aria-label')).toBe('Comment on Safety for Cara');
      key(field(), 'Escape');
      // Nothing opens on Ben's line, so no line of his own is written there.
      CritComment.open(LAB, BEN, SAFETY);
      expect(field()).toBe(null);
      expect((entries(CID, BEN, LAB).find(e => e.tagId === SAFETY) || {}).critOwn || '').toBe('');
    });

    it('a member’s own line shows the line of their own they hold there', () => {
      open(LAB, { scores: { [CARA]: [entry(CARA, LAB, METHOD, 2, { critOwn: 'Ask for the scale' })] } });
      expect(critRow(LAB, CARA, METHOD).querySelector('.rsg-crit-own-note').textContent).toBe(
        'Cara Only: Ask for the scale',
      );
    });

    it('a checklist on a member’s line ticks their boxes and moves their level alone', () => {
      open(LAB);
      const box = (sid, id) =>
        inCard(LAB, '[data-action="tickRubricCheck"][data-sid="' + sid + '"][data-checkid="' + id + '"]');
      tick(box(BEN, GOGGLES), true);
      tick(box(BEN, STATION), true);
      expect(getRubricCheckIds(CID, BEN, LAB).sort()).toEqual([GOGGLES, STATION].sort());
      expect(getRubricCheckIds(CID, AVA, LAB)).toEqual([]);
      expect(getRubricCheckIds(CID, CARA, LAB)).toEqual([]);
      expect(all(LAB)).toEqual([{}, { [SAFETY]: 3 }, {}, {}, {}, {}]);
    });

    it('Missing on a member changes no one else, and is open for a member with a mark of their own', () => {
      open(LAB, { scores: { [AVA]: [entry(AVA, LAB, SAFETY, 3)] } });
      const status = (sid, which) =>
        inCard(LAB, '[data-action="toggleStudentStatus"][data-sid="' + sid + '"][data-status="' + which + '"]');
      // Colin, 2026-12-16: Missing and Excused can go on scored work; the mark stays.
      expect(status(AVA, 'NS').disabled).toBe(false);
      click(status(BEN, 'NS'));
      expect(getAssignmentStatus(CID, BEN, LAB)).toBe('NS');
      // Missing clears Ben's own levels (as it does a student's), and no one else's.
      const none = { [SAFETY]: 0, [METHOD]: 0, [REPORT]: 0 };
      expect(all(LAB)).toEqual([{ [SAFETY]: 3 }, none, {}, {}, {}, {}]);
      expect(inCard(LAB, '.gfl-line.is-away .rsg-criterion-row').dataset.student).toBe(BEN);
    });
  });

  describe('a Single-Point rubric', () => {
    it('Work On and Went Beyond on a member’s line are theirs; on the group’s line they reach the group', () => {
      open(SP);
      const box = (sid, crit, which) =>
        critRow(SP, sid, crit).querySelector('[data-action-blur="' + which + '"][data-sid="' + sid + '"]');
      const held = (sid, crit, f) => (entries(CID, sid, SP).find(e => e.tagId === crit) || {})[f] || '';
      typeAndLeave(box(CARA, SP_A, 'rsgWorkOn'), 'Say why');
      typeAndLeave(box(BEN, SP_A, 'rsgBeyond'), 'Two sources');
      expect([AVA, BEN, CARA].map(sid => held(sid, SP_A, 'critNote'))).toEqual(['', '', 'Say why']);
      expect([AVA, BEN, CARA].map(sid => held(sid, SP_A, 'critBeyond'))).toEqual(['', 'Two sources', '']);
      typeAndLeave(box(AVA, SP_B, 'rsgWorkOn'), 'Cite the page');
      expect([AVA, BEN, CARA].map(sid => held(sid, SP_B, 'critNote'))).toEqual([
        'Cite the page',
        'Cite the page',
        'Cite the page',
      ]);
      expect([AVA, BEN, CARA].map(sid => held(sid, SP_A, 'critNote'))).toEqual(['', '', 'Say why']);
    });
  });

  describe('work scored by competencies', () => {
    it('the same rules, a competency a row', () => {
      open(ESSAY);
      const g1 = groupBlock(ESSAY, 0);
      expect(g1.querySelector('.gfl-rows.is-each').getAttribute('aria-label')).toBe('Question, Graded Individually');
      // Question: each member's own line.
      click(levelOf(tagRow(ESSAY, CARA, QUESTION), 2));
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, ESSAY))).toEqual([{}, {}, { [QUESTION]: 2 }]);
      // Plan: the group's line (Ava), then Ben's own line.
      expect(
        Array.from(g1.querySelectorAll('.rsg-criterion-row[data-tag="' + PLAN + '"]')).map(r => r.dataset.student),
      ).toEqual([AVA, BEN]);
      click(levelOf(tagRow(ESSAY, AVA, PLAN), 3));
      expect([AVA, BEN, CARA].map(sid => levels(CID, sid, ESSAY))).toEqual([
        { [PLAN]: 3 },
        {},
        { [QUESTION]: 2, [PLAN]: 3 },
      ]);
      click(levelOf(tagRow(ESSAY, BEN, PLAN), 1));
      expect(levels(CID, BEN, ESSAY)).toEqual({ [PLAN]: 1 });
      expect(levels(CID, AVA, ESSAY)).toEqual({ [PLAN]: 3 });

      // Fill Row: every line the block shows.
      click(inCard(ESSAY, '[data-action="fillScoresAndClose"][data-sid="' + AVA + '"][data-score="4"]'));
      const four = { [QUESTION]: 4, [PLAN]: 4 };
      expect([AVA, BEN, CARA, DEV].map(sid => levels(CID, sid, ESSAY))).toEqual([four, four, four, {}]);
      expect(separately(ESSAY)).toEqual([]);
    });
  });
});
