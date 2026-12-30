/**
 * A save: the assessment form on work that is already there, on the new layer the live site runs on. Saved untouched it
 * sends nothing, whatever is stored; an edit sends only what the teacher changed, so it can't put back what another device
 * has changed since; and Duplicate makes a second piece graded the same way, with nobody's scores and linked to nothing.
 * The old computer app did the same (its tests assign-form-rec-save and new-assessment-same-as-today, until Dec 29, 2026).
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [CLASS, LAB] = ['pond-class', 'pond-lab'];
let form, saving, copies;
beforeAll(async () => {
  vi.stubGlobal('reportError', error => {
    throw error;
  });
  useDoor();
  form = await import('../features/new-assessment/model/form.ts');
  saving = await import('../features/new-assessment/model/saving.ts');
  copies = await import('../data-api/classCopies.ts');
});

const lab = {
  ...{ title: 'Pond Lab', description: 'Bring boots.', assigned: '2026-11-02', due: '2026-11-09', kind: 'lab' },
  ...{ category: 'labs', unit: 'ponds', competencies: ['plan', 'write'], core: ['communicating'], factor: 2 },
};
const GROUPS = { way: 'group', groups: [['ash', 'birch'], ['cedar']], groupCount: 2 };
const PAIR = { way: 'pair', groups: [['ash', 'birch']] };
const fields = {
  ...{ name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, sendWork: true },
  terms: [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-12-18' }],
};
const things = [
  ['category', 'labs', { name: 'Labs', weight: 60 }],
  ['category', 'tests', { name: 'Tests', weight: 40 }],
  ['unit', 'ponds', { name: 'Ponds' }],
  ['folder', 'skills', { name: 'Skills' }],
  ...['plan', 'write', 'reason'].map(id => ['competency', id, { folder: 'skills', code: id, name: `I can ${id}` }]),
  ['rubric', 'lab-rubric', { name: 'Lab Report' }],
  ['criterion', 'row-plan', { rubric: 'lab-rubric', name: 'Plan', competencies: ['plan'] }],
  ['criterion', 'row-write', { rubric: 'lab-rubric', name: 'Write', competencies: ['write'], isEach: true }],
  ...studentNamed('ash', 'Ash', 'Lake'),
  ...studentNamed('birch', 'Birch', 'Moor'),
  ...studentNamed('cedar', 'Cedar', 'Nash'),
];

let parts;
/** The class with the lab as given, and what is waiting to be sent from here on. */
async function open(more = {}, extra = [], marks = []) {
  const all = [...things, ['assessment', LAB, { ...lab, ...more }], ...extra];
  parts = await openOnDoor({ id: CLASS, fields, things: all, marks });
  const { length } = await parts.waiting(CLASS);
  return async () => (await parts.waiting(CLASS)).slice(length).flatMap(({ edits }) => edits);
}

/** The form opened on the lab, changed as told, and Save Changes pressed. */
async function saved(change = draft => draft) {
  const opened = form.openEdit(CLASS, LAB);
  const changed = saving.settled(form.withDraft(opened, change(opened.draft)));
  expect((await saving.formSaved(changed, 'save')).stop).toBeNull();
}

describe('saved untouched, it sends nothing', () => {
  const quiz = { tries: 1, counts: 'best', shows: 'answers', afterDue: 'stop' };
  const question = ['question', 'q1', { work: LAB, kind: 'true_false', points: 3, answer: { answer: true } }];
  it.each([
    ['levels, with everything filled in', {}],
    ['no module, due date or competency', { unit: null, due: null, competencies: [] }],
    ['a rubric', { rubric: 'lab-rubric' }],
    ['points, with the factored score shown', { scoring: 'points', outOf: 25, showsFactored: true }],
    ['Complete/Incomplete', { scoring: 'complete' }],
    ['a student left out', { leftOut: ['cedar'] }],
    ['a rubric row graded for each student', { ...GROUPS, rubric: 'lab-rubric', eachStudent: ['row-write'] }],
    ['a Draft', { isDraft: true }],
    ['a type FullVision no longer offers', { kind: 'quest' }],
    ['a recording and a link', { takes: ['photos', 'files', 'writing', 'recording', 'link'] }],
    ['a recording for a group, in all', { ...GROUPS, takes: ['recording'], recordingMinutes: 6, groupWork: 'group' }],
    ['a recording for a pair, each', { ...PAIR, takes: ['recording'], recordingMinutes: 4, recordingPer: 'each' }],
    ['photos off', { takes: ['files', 'writing'] }],
    ['only files', { takes: ['files'] }],
    ['nothing to send in, holding 5 minutes', { recordingMinutes: 5 }],
    [
      'alone, holding Each Student and 10 minutes',
      { takes: ['recording'], recordingMinutes: 10, recordingPer: 'each' },
    ],
    ['a group, each sending their own', { ...GROUPS, takes: ['photos'], groupWork: 'each', selfGroups: 'ok' }],
    [
      'students make groups of 3',
      { ...GROUPS, takes: ['photos'], groupWork: 'group', selfGroups: 'yes', selfGroupMax: 3 },
    ],
    ['late work until a day', { takes: ['photos'], afterDue: 'until', acceptUntil: '2026-12-04' }],
    ['late work until the end of the term', { takes: ['photos'], afterDue: 'term' }],
    ['closed at the due date, feedback hidden', { takes: ['photos'], afterDue: 'stop', showsMarkup: false }],
    ['a quiz', { kind: 'quiz', scoring: 'points', outOf: 3, quiz, due: '2026-11-09' }, [question]],
  ])('%s', async (_, more, extra = []) => {
    const sent = await open(more, extra);
    await saved();
    expect(await sent()).toEqual([]);
  });
});

describe('an edit sends only what was changed', () => {
  const sentOf = ([field, put]) => ({ thing: 'assessment', id: LAB, part: field, put });
  it.each([
    ['its title and description', { title: ' Pond Lab 2 ', description: '' }, { title: 'Pond Lab 2', description: '' }],
    ['its due date', { due: '2026-11-12' }, { due: '2026-11-12' }],
    ['no due date', { due: '' }, { due: null }],
    ['its type and a Core Competency', { kind: 'project', core: [] }, { kind: 'project', core: [] }],
    ['its Factor', { factor: 1.5 }, { factor: 1.5 }],
    ['its category', { categoryId: 'tests' }, { category: 'tests' }],
    ['its competencies', { competencyIds: ['reason', 'plan'] }, { competencies: ['plan', 'reason'] }],
    ['points instead of levels', { scoring: 'points', points: '30' }, { scoring: 'points', outOf: 30 }],
  ])('%s', async (_, change, puts) => {
    const sent = await open({ takes: ['photos'] });
    await saved(draft => ({ ...draft, ...change }));
    const now = await sent();
    expect(now).toHaveLength(Object.keys(puts).length);
    expect(now).toEqual(expect.arrayContaining(Object.entries(puts).map(sentOf)));
  });

  it('what students send in, and nothing of the work itself', async () => {
    const sent = await open({ takes: ['photos'] });
    await saved(draft => ({ ...draft, work: { ...draft.work, kinds: ['photos', 'link'], late: 'term' } }));
    expect((await sent()).map(({ part, put }) => [part, put]).sort()).toEqual([
      ['afterDue', 'term'],
      ['takes', ['photos', 'link']],
    ]);
  });

  it('leaves a change made elsewhere while it was open', async () => {
    await open();
    const opened = form.openEdit(CLASS, LAB);
    parts.work.set(CLASS, LAB, { factor: 3, due: '2026-11-20' });
    await saving.formSaved(form.withDraft(opened, { ...opened.draft, title: 'Pond Lab 2' }), 'save');
    expect(parts.work.read(CLASS, LAB)).toMatchObject({ title: 'Pond Lab 2', factor: 3, due: '2026-11-20' });
  });
});

it.each([
  ['category', { categoryId: 'gone' }],
  ['module', { moduleId: 'gone' }],
  ['rubric', { scoring: 'rubric', rubricId: 'gone' }],
  ['competency', { competencyIds: ['gone'] }],
])('Create makes nothing of work that names a %s its class no longer has', async (_, gone) => {
  const sent = await open();
  const { draft } = form.openForm(CLASS);
  const filled = { ...draft, title: 'Frogs', scoring: 'competencies', categoryId: 'labs', competencyIds: ['plan'] };
  expect(saving.draftCreated(CLASS, { ...filled, ...gone })).not.toBeNull();
  expect(await sent()).toEqual([]);
  expect(saving.draftCreated(CLASS, filled)).toBeNull();
  expect(parts.work.list(CLASS)).toHaveLength(2);
});

it('Duplicate keeps how it is graded and who it is for, with no scores, linked to nothing', async () => {
  const given = { ...GROUPS, rubric: 'lab-rubric', leftOut: ['cedar'], eachStudent: ['row-write'] };
  const level = { student: 'ash', work: LAB, part: 'level', criterion: 'row-plan', put: { level: 4, sign: 0 } };
  const comment = { student: 'ash', work: LAB, part: 'comment', put: 'Careful drawings.' };
  const sent = await open({ ...given, copyGroup: 'linked' }, [], [level, comment]);
  const id = copies.duplicateWork(CLASS, LAB);
  const made = parts.work.read(CLASS, id);
  const { title: _title, assigned: _day, due: _due, ...kept } = lab;
  expect(made).toMatchObject({ ...kept, ...given, scoring: 'levels', isDraft: false, copyGroup: null });
  expect(id).not.toBe(LAB);
  expect((await sent()).filter(({ student }) => student)).toEqual([]);
  expect(parts.work.read(CLASS, LAB)).toMatchObject({ ...lab, copyGroup: 'linked' });
});
