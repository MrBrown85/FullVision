/**
 * What the rebuilt Grader offers under a comment (features/grader/model/offers.ts) beside what today's does, on one class:
 * today's own pages are opened and typed in (teacher/crit-bank.ts, teacher/crit-comment.ts), and the new rules are asked
 * about the same student, criterion and words. The new screen's differences are named where they show.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { keepComment, readKeptComments } from '../data-api/keptComments.ts';
import { bankAdded, bankAt, sameAs, withOffer } from '../features/grader/model/offers.ts';
import { U, clearClass, click, closePages, fire, leave, openAssignments, seedClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const [AVA, BEN, CARA, DEV, EVE] = [11, 12, 13, 14, 15].map(U);
const [LAB, TEAM] = [U(33), U(34)];
const RUBRIC = U(71);
const [METHOD, SAFETY] = [U(73), U(74)];

const UNITS = '[Name], your units are right.';
const TWO = 'You tested two variables.';
const COMMENTS = [
  { level: 3, text: 'Label the axes.' },
  { level: 3, text: UNITS },
  { level: 2, text: 'Name the variable.' },
  { level: 4, text: TWO },
  { level: 2, text: TWO },
  { level: 3, text: 'Label the title.' },
  { level: 3, text: 'Label the units.' },
];
const OVERALL = ['Good work overall.', '[Name], keep going.', 'Come and see me.', 'Good start.'];

const note = (sid, aid, tagId, critNote, score = 0) => ({
  id: [sid, aid, tagId].join(':'),
  assessmentId: aid,
  tagId,
  score,
  date: '2026-10-12',
  type: 'summative',
  note: '',
  created: '2026-10-12T17:00:00.000Z',
  critNote,
});

function open(aid = LAB) {
  const criterion = { tagIds: [], levels: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' }, checks: [] };
  const work = { rubricId: RUBRIC, tagIds: [], date: '2026-10-12', type: 'summative' };
  openAssignments(
    () =>
      seedClass(CID, {
        students: [
          { id: AVA, firstName: 'Ava', lastName: 'Adams' },
          { id: BEN, firstName: 'Benjamin', preferred: 'Ben', lastName: 'Brown' },
          { id: CARA, firstName: 'Cara', lastName: 'Chen' },
          { id: DEV, firstName: 'Dev', lastName: 'Dhillon' },
          { id: EVE, firstName: 'Eve', lastName: 'East' },
        ],
        rubrics: [
          {
            id: RUBRIC,
            name: 'Lab Skills',
            overallComments: OVERALL,
            criteria: [
              { ...criterion, id: METHOD, name: 'Method', comments: COMMENTS },
              { ...criterion, id: SAFETY, name: 'Safety', comments: [{ level: 3, text: 'Wear goggles.' }] },
            ],
          },
        ],
        assessments: [
          { ...work, id: LAB, title: 'Lab' },
          {
            ...work,
            id: TEAM,
            title: 'Team',
            collaboration: 'group',
            groups: [[AVA, BEN, CARA]],
            gradedSeparately: [CARA],
          },
        ],
        scores: {
          [AVA]: [note(AVA, LAB, METHOD, '', 3), note(AVA, LAB, SAFETY, 'Ava, tie your hair back.')],
          [BEN]: [note(BEN, LAB, METHOD, `Ben, your units are right. ${TWO}`)],
          [CARA]: [note(CARA, LAB, METHOD, TWO), note(CARA, LAB, SAFETY, 'Cara, wear goggles.')],
          [DEV]: [note(DEV, LAB, SAFETY, 'Wear goggles.'), note(DEV, TEAM, SAFETY, 'Dev, sweep up.')],
          [EVE]: [note(EVE, LAB, METHOD, '', 1)],
        },
      }),
    CID,
    { open: aid },
  );
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(document.createElement('div')));
  if (!proto.getClientRects) proto.getClientRects = () => [{}];
}
beforeEach(() => open());
afterEach(() => {
  closePages();
  clearClass(CID);
});

const cellOf = (studentId, assessmentId = LAB) => ({ classId: CID, studentId, assessmentId });
const all = (within, selector) => [...within.querySelectorAll(selector)];
/** Today's box for a criterion, or with none for the Overall Comment. */
function boxOf(sid, crit, aid = LAB) {
  if (crit) {
    const row = `#ac-${aid} .rsg-criterion-row[data-student="${sid}"][data-criterion="${crit}"]`;
    click(document.querySelector(`${row} [data-action="openCriterionComment"]`));
    return document.getElementById('crit-comment-input');
  }
  const box = document.querySelector(`#ac-${LAB} .rsg-overall-comment[data-sid="${sid}"]`);
  box.focus();
  return box;
}
function type(box, text) {
  box.value = text;
  fire(box, 'input');
}

/** What today's row says, and the rules' of the same. */
const todaysRow = () => ({
  offers: all(document, '.rsg-crit-bank .rsg-crit-bank-chip').map(chip => chip.textContent),
  canAdd: Boolean(document.querySelector('.rsg-crit-bank-add')),
});
function rulesRow(sid, crit, typed) {
  const { offers, canAdd } = bankAt(cellOf(sid), crit, typed);
  return { offers: offers.map(({ text, count }) => text + count), canAdd };
}

const TYPED = [
  '',
  '   ',
  'label',
  'LABEL THE',
  'variable',
  '[Name]',
  'zz',
  'zzz new words',
  `${TWO} label`,
  `${TWO} Something new`,
  UNITS,
  'keep going',
  'Good work overall. come',
];

describe('The Comment Bank beside today’s', () => {
  it.each([
    ['at a level', AVA, METHOD],
    ['with none', BEN, METHOD],
    ['at a level with nothing kept', EVE, METHOD],
    ['on the next criterion', CARA, SAFETY],
    ['on the Overall Comment', BEN, null],
  ])(
    'offers the same, in the same order, with the same counts, as words are typed: %s (N15 N16 N17 N23)',
    (_, sid, crit) => {
      const box = boxOf(sid, crit);
      for (const typed of TYPED) {
        type(box, typed);
        expect({ typed, ...rulesRow(sid, crit, typed) }).toEqual({ typed, ...todaysRow() });
      }
    },
  );

  it('puts a pick in the same place, from the line and from the whole bank (N19)', () => {
    const box = boxOf(BEN, METHOD);
    const compare = (typed, isWhole) => {
      type(box, typed);
      if (isWhole) click(document.querySelector('.rsg-crit-bank-label'));
      const chip = document.querySelector(`${isWhole ? '.rsg-crit-bank-panel' : '.rsg-crit-bank'} .rsg-crit-bank-chip`);
      const ours = withOffer(typed, isWhole ? '' : bankAt(cellOf(BEN), METHOD, typed).found, chip.title);
      click(chip);
      expect({ typed, now: ours }).toEqual({ typed, now: box.value });
    };
    for (const typed of ['', '  ', 'label', `${TWO}  label`, `label ${TWO}`]) compare(typed, false);
    for (const typed of ['', '  ', 'label', `${TWO}  label`, 'Good. ', 'label, then more']) compare(typed, true);
  });

  it.each([
    ['at a level', AVA, METHOD],
    ['with none', BEN, METHOD],
    ['at a level with nothing kept', EVE, METHOD],
    ['on the next criterion', CARA, SAFETY],
    ['on the Overall Comment', BEN, null],
  ])('opens the same comments under the same levels, in the same order: %s (N22)', (_, sid, crit) => {
    boxOf(sid, crit);
    click(document.querySelector('.rsg-crit-bank-label'));
    const lines = all(document, '.rsg-crit-bank-panel .rsg-crit-bank-line:not(.is-edit)').map(line => ({
      name: line.querySelector('.rsg-crit-bank-lv').textContent,
      picks: all(line, '.rsg-crit-bank-chip').map(chip => chip.textContent),
    }));
    const ours = bankAt(cellOf(sid), crit, '').levels.map(({ name, picks }) => ({
      name,
      picks: picks.map(({ text, count }) => text + count),
    }));
    expect(ours).toEqual(lines);
  });

  /** Everything kept on the rubric. */
  const kept = () => {
    const { criteria, overallComments } = getRubricById(CID, RUBRIC);
    return JSON.stringify([criteria.map(({ comments }) => comments), overallComments]);
  };

  it.each([
    ['at the level picked', AVA, METHOD, 'Label Ava’s axes, Ava.'],
    ['at Proficient with none', BEN, METHOD, `${TWO}  Show   your work, Ben. `],
    ['on the criterion it was typed on', CARA, SAFETY, 'Sweep up.'],
    ['on the Overall Comment', BEN, null, 'Good work overall. Ben, hand in the graph.'],
  ])('keeps the same words in the same place: %s (N20 N21)', (_, sid, crit, typed) => {
    const before = kept();
    type(boxOf(sid, crit), typed);
    click(document.querySelector('.rsg-crit-bank-add'));
    const todays = kept();
    expect(todays).not.toBe(before);
    closePages();
    clearClass(CID);
    open();
    expect(kept()).toBe(before);
    expect(bankAdded(cellOf(sid), crit, typed)).toBe(null);
    expect(kept()).toBe(todays);
  });

  it('keeps nothing in a class the teacher may not change (N20)', () => {
    const [before, own] = [kept(), COURSES[CID]];
    delete COURSES[CID];
    const answer = keepComment(CID, LAB, METHOD, 3, 'Sweep up.');
    COURSES[CID] = own;
    expect([answer, kept()]).toEqual([{ saved: false, why: 'not allowed' }, before]);
  });

  it('reads the bank again only once something has changed (N15)', () => {
    const read = () => readKeptComments(CID, LAB, METHOD);
    const was = read();
    expect(read()).toBe(was);
    bankAdded(cellOf(BEN), METHOD, 'Show your work.');
    expect(read()).toHaveLength(was.length + 1);
  });
});

describe('Same As beside today’s', () => {
  const todays = (sid, crit, aid) => {
    boxOf(sid, crit, aid);
    return all(document, '.rsg-crit-reuse-chip').map(chip => chip.textContent);
  };
  const ours = (sid, crit, aid) => sameAs(cellOf(sid, aid), crit).map(({ who, text }) => `${who}: ${text}`);

  it.each([
    ['graded alone', LAB, [AVA, BEN, CARA, DEV, EVE]],
    ['in a group', TEAM, [AVA, CARA, DEV, EVE]],
  ])('offers the same three, in the same order, where they name nobody: %s (N13)', (_, aid, units) => {
    closePages();
    clearClass(CID);
    open(aid);
    const words = { [AVA]: 'One.', [BEN]: 'Two.', [CARA]: 'One.', [DEV]: 'Three.', [EVE]: 'Four.' };
    for (const sid of units) Grader.setCriterionComment(CID, sid, aid, METHOD, words[sid]);
    for (const sid of units) {
      Grader.setCriterionComment(CID, sid, aid, METHOD, '');
      const offers = ours(sid, METHOD, aid);
      expect(offers.length).toBeGreaterThan(1);
      expect({ sid, offers }).toEqual({ sid, offers: todays(sid, METHOD, aid) });
      Grader.setCriterionComment(CID, sid, aid, METHOD, words[sid]);
    }
  });

  it('changes the name where today’s leaves the other student’s in, and drops one that still names someone (N13, decision 8)', () => {
    expect(todays(DEV, METHOD)).toEqual([`Cara: ${TWO}`, `Ben: Ben, your units are right. ${TWO}`]);
    expect(ours(DEV, METHOD)).toEqual([`Cara: ${TWO}`, `Ben: Dev, your units are right. ${TWO}`]);
    Grader.setCriterionComment(CID, CARA, LAB, METHOD, 'Work with Benjamin.');
    expect(ours(DEV, METHOD)).toEqual([`Ben: Dev, your units are right. ${TWO}`]);
  });
});
