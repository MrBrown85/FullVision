/**
 * The new form that makes an assessment (features/new-assessment/, data-api/newAssessment.ts) against today's
 * (teacher/page-assignments.ts, saveNewAssess): the same choices, each through its own form, must start with the same
 * values, store the same assessment, send the server the same, and give every student the same grade, in all three
 * grading styles. It goes when the old page does.
 */
import './setup.js';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearClass,
  click,
  closePages,
  fire,
  openAssignments,
  seedClass,
  settle,
  signIn,
  tick,
  U,
} from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { readGrade } from '../data-api/grades.ts';
import { copyRubric, moveScoresTo } from '../data-api/rubricSave.ts';
import { readWholeRubric } from '../data-api/wholeRubric.ts';
import { undoChange } from '../data-api/undo.ts';
import { createAssessment, readFormStart } from '../data-api/newAssessment.ts';
import { withAssigned } from '../features/new-assessment/model/draft.ts';
import {
  goneWords,
  openEdit,
  openForm,
  stopOfForm,
  withDraft,
  withNews,
} from '../features/new-assessment/model/form.ts';
import { draftCreated, formSaved, questionsBefore } from '../features/new-assessment/model/saving.ts';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';

// The box that asks before what is typed is lost: it needs a real browser's window.
vi.mock('../ui/useQuestion.tsx', () => ({ useQuestion: () => ({ box: null, ask: () => Promise.resolve(true) }) }));

const CID = U(1);
const STUDENTS = ['Ava', 'Ben', 'Cy'].map((firstName, i) => ({ id: U(11 + i), firstName, lastName: 'Lee' }));
const [Q1, P1, P2, L1] = [U(41), U(42), U(43), U(44)]; // tags; P2 is a second tag in P1's section
const [SEC_Q, SEC_P, SEC_L] = [U(51), U(52), U(53)];
const [TESTS, TASKS] = [U(61), U(62)];
const UNIT = U(65);
const [SCORED, PLAIN] = [U(71), U(72)];
const OLD = U(31);

const criterion = (id, tagIds) => ({
  id,
  name: 'Idea ' + id,
  tagIds,
  levels: { 4: 'a', 3: 'b', 2: 'c', 1: 'd' },
});
const tag = (id, label) => ({ id, code: label, label, text: 'I can ' + label });

/** The class's competencies, each in the folder given. */
const inFolders = ([q, p, l], competencyGroups = []) => ({
  subjects: [],
  sections: [
    { id: SEC_Q, name: 'Question', groupId: q, tags: [tag(Q1, 'Q1')] },
    { id: SEC_P, name: 'Plan', groupId: p, tags: [tag(P1, 'P1'), tag(P2, 'P2')] },
    { id: SEC_L, name: 'Listen', groupId: l, tags: [tag(L1, 'L1')] },
  ],
  competencyGroups,
  _customized: true,
  _version: 1,
  _flatVersion: 2,
});

/** `last` is the work the class already has, and `more` is anything else of its own. */
function seed(style, last = {}, more = {}) {
  const old = {
    id: OLD,
    title: 'Lab',
    tagIds: [Q1],
    categoryId: TESTS,
    category_id: TESTS,
    date: '2026-09-10',
    ...last,
  };
  seedClass(CID, {
    students: STUDENTS,
    learningMaps: inFolders([null, null, null]),
    categories: [
      { id: TESTS, name: 'Tests', weight: 60 },
      { id: TASKS, name: 'Tasks', weight: 40 },
    ],
    modules: [{ id: UNIT, name: 'Unit 1' }],
    rubrics: [
      { id: SCORED, name: 'Lab Report', criteria: [criterion('c1', [P1]), criterion('c2', [L1])] },
      { id: PLAIN, name: 'Effort', criteria: [criterion('c3', [])] },
    ],
    assessments: [old],
    scores: Object.fromEntries(
      STUDENTS.map(({ id }, i) => [
        id,
        [{ id: U(81 + i), assessmentId: OLD, tagId: Q1, score: i + 1, date: '2026-09-10' }],
      ]),
    ),
    ...more,
  });
  COURSES[CID].gradingSystem = style;
  _rememberServerState('assessments', CID, [structuredClone(old)]);
}

/* ── The same choices, made on each form ── */
const TAG_OF = { [SEC_Q]: Q1, [SEC_P]: P1, [SEC_L]: L1 };
const TODAY_MODE = { rubric: 'proficiency' };
const field = id => document.getElementById(id);
function put(id, value, type) {
  // linkedom has no defaultValue, and its select takes its value from the option that says it is selected.
  field(id).defaultValue ??= field(id).value;
  if (field(id).tagName === 'SELECT')
    for (const option of field(id).querySelectorAll('option'))
      option.toggleAttribute('selected', option.getAttribute('value') === value);
  else field(id).value = value;
  fire(field(id), type);
}

const PRESS = {
  rubric(id) {
    put('af-rubric', id, 'change');
    // linkedom's :checked reads the attribute, and the page ticks a rubric's competencies by the property.
    for (const box of document.querySelectorAll('.af-tag-cb')) box.toggleAttribute('checked', !!box.checked);
  },
  scoring(way) {
    click(document.querySelector(`[data-action="setScoreMode"][data-mode="${TODAY_MODE[way] ?? way}"]`));
  },
  tick: id => tick(document.querySelector(`.af-tag-cb[value="${TAG_OF[id]}"]`), true),
  untick: id => tick(document.querySelector(`.af-tag-cb[value="${TAG_OF[id]}"]`), false),
};

/** Today's form, by what a teacher presses. */
function byToday(choices) {
  if (choices.title) put('af-title', choices.title, 'input');
  if (choices.description) put('af-desc', choices.description, 'input');
  if (choices.assigned !== undefined) put('af-date-assigned', choices.assigned, 'change');
  if (choices.due !== undefined) put('af-due', choices.due, 'change');
  if (choices.categoryId) put('af-category', choices.categoryId, 'change');
  if (choices.moduleId) put('af-module', choices.moduleId, 'change');
  for (const id of choices.competencyIds ?? []) PRESS.tick(id);
  if (choices.rubric) PRESS.rubric(choices.rubric);
  if (choices.scoring) PRESS.scoring(choices.scoring);
  for (const [what, value] of choices.steps ?? []) PRESS[what](value);
  if (choices.points) put('af-maxpoints', choices.points, 'input');
  if (choices.kind) put('af-evidence', choices.kind, 'change');
  if (choices.factor) put('af-weight', String(choices.factor), 'change');
  if (choices.showsFactored) {
    FactorField.refreshFactored(document); // the page puts the switch in a moment later
    tick(field('af-factored'), true);
  }
  for (const code of choices.core ?? []) click(document.querySelector(`.af-cc-chip[data-cc="${code}"]`));
  click(document.querySelector('.af-actions .btn-primary'));
}

/** The new form, by the rules its page calls for the same presses. */
function byNew({ rubric, assigned, steps = [], ...rest }) {
  let form = openForm(CID);
  const change = changes => (form = withDraft(form, { ...form.draft, ...changes }));
  if (assigned !== undefined) change(withAssigned(form.draft, assigned));
  if (rest.competencyIds) change({ competencyIds: rest.competencyIds });
  if (rubric) change({ scoring: 'rubric', rubricId: rubric });
  change({ ...rest, competencyIds: form.draft.competencyIds });
  for (const [what, value] of steps) {
    const others = form.draft.competencyIds.filter(id => id !== value);
    if (what === 'rubric') change({ rubricId: value || null });
    else if (what === 'scoring') change({ scoring: value });
    else change({ competencyIds: what === 'tick' ? [...others, value] : others });
  }
  return draftCreated(CID, form.draft);
}

/** The Assignments page on the class, with today's form open. */
function openToday(style, last, more) {
  openAssignments(() => seed(style, last, more), CID, {});
  vi.stubGlobal('CustomEvent', document.defaultView.CustomEvent);
  click(document.querySelector('[data-action="showNewForm"]'));
}

/** Marks for the new work, as each kind takes them, then everyone's grade and level. */
function gradesWith(piece) {
  STUDENTS.forEach(({ id }, i) => {
    const kind = piece.scoreMode ?? 'proficiency';
    const rows = kind === 'proficiency' ? piece.tagIds : [piece.id];
    const score = { proficiency: 4 - i, points: 9 - 3 * i, complete: i % 2 }[kind];
    for (const tagId of rows)
      getScores(CID)[id].push({ id: uid(), assessmentId: piece.id, tagId, score, date: piece.date });
  });
  clearProfCache();
  return STUDENTS.map(({ id }) => [
    studentGradeSummary(CID, id),
    readGrade(CID, id),
    getSections(CID).map(section => getSectionProficiency(CID, id, section.id)),
    getOverallProficiency(CID, id),
  ]);
}

let session, wasDemo;
/** What was saved since it was last asked. Reads are left out, by the app's own rule (shared/app-level.ts): today's page asks
    who wants to work together every 30 seconds by the clock, and on a slow machine that falls inside a comparison. */
const savesSince = () =>
  session.since().filter(([name]) => name !== 'patch_teacher_preferences' && !/^(get|list)_/.test(name));
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => false;
  localStorage.clear();
  session = signIn();
  _teacherId = 'teacher';
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
});
afterEach(() => {
  closePages();
  clearClass(CID);
  v2Queue.clear();
  session.signOut();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

/** The class with the choices made on one form: what is stored, what was sent, and the grades. */
async function outcome(style, last, more, make) {
  openToday(style, last, more);
  await settle();
  session.since();
  make();
  await settle();
  // Not a time or a new id, which differ each time.
  const same = value =>
    JSON.parse(JSON.stringify(value, (key, held) => (/^(id|created|p_created_at|p_id)$/.test(key) ? '<new>' : held)));
  const made = getAssessments(CID).filter(({ id }) => id !== OLD);
  expect(made.every(({ id }) => _isUuid(id))).toBe(true); // the server's id in place of the local one
  const sent = savesSince();
  const result = { made: same(made), sent: same(sent), grades: made.map(piece => same(gradesWith(piece))) };
  closePages();
  clearClass(CID);
  localStorage.clear();
  return result;
}

const day = '2026-10-05';
const base = { title: '  Cell Lab  ', categoryId: TASKS };
const FOLDERS = inFolders([U(56), U(56), null], [{ id: U(56), name: 'Inquiry', sortOrder: 0 }]);
const CHANGED = [
  ['scoring', 'competencies'],
  ['untick', SEC_P],
  ['untick', SEC_L],
  ['tick', SEC_Q],
];
const CASES = {
  'only a title and a category': [base],
  'a description, a module and its own dates': [
    { ...base, description: ' Bring goggles. \n', moduleId: UNIT, assigned: day, due: '2026-10-07' },
  ],
  'a new Date Assigned, which the due date follows': [{ ...base, assigned: day }],
  'no dates at all': [{ ...base, assigned: '', due: '' }],
  'competencies ticked, on a rubric with none chosen': [{ ...base, scoring: 'rubric', competencyIds: [SEC_L, SEC_Q] }],
  'a rubric that scores competencies': [{ ...base, scoring: 'rubric', competencyIds: [SEC_Q], rubric: SCORED }],
  'a rubric that scores none': [{ ...base, scoring: 'rubric', competencyIds: [SEC_Q], rubric: PLAIN }],
  'competencies, each scored': [{ ...base, scoring: 'competencies', competencyIds: [SEC_P, SEC_Q] }],
  'points, with a decimal': [{ ...base, scoring: 'points', points: '12.5' }],
  'points left at 100': [{ ...base, scoring: 'points', competencyIds: [SEC_P] }],
  'points, with a rubric chosen first': [{ ...base, rubric: SCORED, scoring: 'points' }],
  'ticks changed after a rubric was chosen, with Rubric looked at again': [
    {
      ...base,
      scoring: 'rubric',
      rubric: SCORED,
      steps: [...CHANGED, ['scoring', 'rubric'], ['scoring', 'competencies']],
    },
  ],
  'ticks changed after a rubric was chosen, back on Rubric': [
    { ...base, scoring: 'rubric', rubric: SCORED, steps: [...CHANGED, ['scoring', 'rubric']] },
  ],
  'complete or incomplete': [{ ...base, scoring: 'complete', competencyIds: [SEC_Q] }],
  'the scoring of the last work: points': [base, { scoreMode: 'points', maxPoints: 20 }],
  'the scoring of the last work: complete': [base, { scoreMode: 'complete', maxPoints: 1 }],
  'the scoring of the last work: a rubric': [base, { rubricId: PLAIN }],
  'a type, Core Competencies and a Factor': [
    { ...base, kind: 'lab', core: ['CT', 'COM'], factor: 2.5, scoring: 'competencies', competencyIds: [SEC_Q] },
  ],
  'points that students see times the Factor': [
    { ...base, scoring: 'points', points: '6', factor: 4, showsFactored: true },
  ],
  'a Factor on points that students don’t see': [{ ...base, scoring: 'points', points: '6', factor: 0.5 }],
  'a class with no categories': [{ title: 'Cell Lab' }, undefined, { categories: [] }],
  'a category that counts for nothing': [
    base,
    undefined,
    {
      categories: [
        { id: TESTS, name: 'Tests', weight: 100 },
        { id: TASKS, name: 'Tasks', weight: 0 },
      ],
    },
  ],
  'competencies in folders': [{ ...base, competencyIds: [SEC_Q, SEC_P, SEC_L] }, undefined, { learningMaps: FOLDERS }],
};

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(CASES))(
    'stores, sends and grades %s as today’s form does',
    async (_name, [choices, last, more]) => {
      // With other work, the form stays on the scoring that had: the point of those cases.
      const chosen = last ? choices : { scoring: 'rubric', ...choices };
      const today = await outcome(style, last, more, () => byToday(chosen));
      const now = await outcome(style, last, more, () => expect(byNew(chosen)).toBeNull());
      expect(today.made).toHaveLength(1);
      expect(today.sent.map(([name]) => name)).toEqual(['create_assessment']);
      expect(now).toEqual(today);
      if (chosen.rubric === SCORED && !chosen.steps) expect(today.made[0].tagIds).toEqual([P1, L1]);
    },
  );
});

/** Scoring, rubrics and ticks changed back and forth, only as the forms let a teacher: the same for a seed. */
function wander(seed) {
  let at = seed;
  const pick = list => list[(at = (at * 48271) % 2147483647) % list.length];
  let [scoring, rubric] = ['rubric', ''];
  return Array.from({ length: 10 }, () => {
    const isFixed = scoring === 'rubric' && rubric === SCORED;
    const what = pick(['scoring', ...(scoring === 'rubric' ? ['rubric'] : []), ...(isFixed ? [] : ['tick', 'untick'])]);
    if (what === 'scoring') return [what, (scoring = pick(['rubric', 'points', 'complete', 'competencies']))];
    if (what === 'rubric') return [what, (rubric = pick([SCORED, PLAIN, ''].filter(id => id !== rubric)))];
    return [what, pick([SEC_Q, SEC_P, SEC_L])];
  });
}

it.each(Array.from({ length: 40 }, (_, i) => i + 1))(
  'ends as today’s form does, however it got there (%i)',
  async seed => {
    const choices = { ...base, scoring: 'rubric', steps: wander(seed * 7919) };
    const today = await outcome('both', undefined, undefined, () => byToday(choices));
    const now = await outcome('both', undefined, undefined, () => byNew(choices));
    expect(now, JSON.stringify(choices.steps)).toEqual(today);
  },
);

it.each([
  ['nothing yet', { deletedAt: '2026-09-11' }],
  ['levels with no rubric', {}],
  ['a rubric', { rubricId: SCORED }],
  ['points', { scoreMode: 'points', maxPoints: 20 }],
  ['complete', { scoreMode: 'complete', maxPoints: 1 }],
])('starts as today’s form does, after %s', (_name, last) => {
  openToday('both', last);
  const { draft } = openForm(CID);
  expect({
    title: draft.title,
    assigned: draft.assigned,
    due: draft.due,
    category: draft.categoryId ?? '',
    module: draft.moduleId ?? '',
    scoring: TODAY_MODE[draft.scoring] ?? draft.scoring,
    points: draft.points,
    factor: draft.factor,
    rubric: draft.rubricId ?? '',
    ticked: draft.competencyIds,
    isAsLast: draft.isAsLast,
  }).toEqual({
    title: field('af-title').value,
    assigned: field('af-date-assigned').value,
    due: field('af-due').value,
    category: field('af-category').value ?? '',
    module: field('af-module').value ?? '',
    scoring: field('af-scoremode').value,
    points: field('af-maxpoints').value,
    factor: Number(field('af-weight').value),
    rubric: field('af-rubric').value ?? '',
    ticked: [...document.querySelectorAll('.af-tag-cb:checked')].map(box => box.value),
    isAsLast: !!field('af-score-last'),
  });
});

it.each(['categoryId', 'moduleId', 'rubricId', 'competencyIds'])(
  'makes nothing from a form that names something gone (%s)',
  async what => {
    openToday('both');
    await settle();
    session.since();
    const { draft } = openForm(CID);
    const work = { ...draft, title: 'Quiz', categoryId: TASKS, scoring: 'rubric', outOf: null };
    const before = getAssessments(CID).length;
    expect(createAssessment(CID, { ...work, [what]: what === 'competencyIds' ? [U(99)] : U(99) })).toBe('not found');
    await settle();
    expect(getAssessments(CID)).toHaveLength(before);
    expect(session.since().filter(([name]) => name === 'create_assessment')).toEqual([]);
    expect(createAssessment(CID, work)).toBe('created');
  },
);

it('offers the rubric of the work assigned last, wherever it is in the list', () => {
  const work = (n, rubricId, date) => ({ id: U(n), title: 'W' + n, tagIds: [], rubricId, date, dateAssigned: date });
  const assessments = [work(33, SCORED, '2026-09-12'), work(32, PLAIN, '2026-09-20')];
  openToday('both', undefined, { assessments });
  expect(readFormStart(CID).lastRubricId).toBe(PLAIN);
});

it('makes one, however often it is asked with the same form', async () => {
  openToday('both');
  await settle();
  session.since();
  const draft = { ...openForm(CID).draft, title: 'Quiz', categoryId: TASKS, scoring: 'complete' };
  expect([draftCreated(CID, draft), draftCreated(CID, draft)]).toEqual([null, null]);
  await settle();
  expect(draftCreated(CID, draft)).toBeNull(); // its id is the server's now
  await settle();
  expect(getAssessments(CID).filter(({ title }) => title === 'Quiz')).toHaveLength(1);
  expect(session.since().filter(([name]) => name === 'create_assessment')).toHaveLength(1);
});

it('starts on the day it is opened, though nothing in the class has changed since yesterday', () => {
  openToday('both');
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T20:00:00Z') });
  expect(openForm(CID).draft).toMatchObject({ assigned: '2026-12-23', due: '2026-12-30' });
  vi.setSystemTime(new Date('2026-12-24T20:00:00Z'));
  expect(openForm(CID).draft).toMatchObject({ assigned: '2026-12-24', due: '2026-12-31' });
  vi.useRealTimers();
});

it('counts, or stops, when the competencies it is scored by leave the class and come back', async () => {
  const choices = { ...base, scoring: 'competencies', competencyIds: [SEC_P, SEC_Q] };
  const today = await outcome('proficiency', undefined, undefined, () => byToday(choices));
  const now = await outcome('proficiency', undefined, undefined, () => {
    const { competencyIds, ...rest } = choices;
    let form = openForm(CID);
    form = withDraft(form, { ...form.draft, ...rest, competencyIds });
    for (const sections of [[], inFolders([null, null, null]).sections]) {
      saveLearningMap(CID, { ...inFolders([null, null, null]), sections });
      form = withNews(form, []);
    }
    expect(form.gone).toHaveLength(2);
    expect(draftCreated(CID, form.draft)).toMatchObject({ at: 'competencies' });
    expect(draftCreated(CID, withDraft(form, { ...form.draft, competencyIds }).draft)).toBeNull();
  });
  expect([now.made, now.grades]).toEqual([today.made, today.grades]);
  // Shown as 3.3, 2.8 and 2.3. Saved with no competencies it counted for nothing, and Ava had 1.0 and Ben 2.0.
  expect(now.grades[0].map(([, , , overall]) => overall)).toEqual([3.25, 2.75, 2.25]);
});

it('stops once when its rubric is deleted elsewhere, with all else kept, then makes it without one', async () => {
  const choices = { ...base, scoring: 'competencies', competencyIds: [SEC_P, SEC_L] };
  const today = await outcome('proficiency', undefined, undefined, () => byToday(choices));
  const now = await outcome('proficiency', undefined, undefined, () => {
    let form = openForm(CID);
    form = withDraft(form, { ...form.draft, ...base, scoring: 'rubric', rubricId: SCORED });
    expect(form.draft.competencyIds).toEqual([SEC_P, SEC_L]); // the rubric's own
    _cache.rubrics[CID] = getRubrics(CID).filter(({ id }) => id !== SCORED);
    noteChoice(); // the class's news, as its sync sends it
    form = withNews(form, []);
    expect(form.draft).toMatchObject({ rubricId: null, scoring: 'rubric', competencyIds: [SEC_P, SEC_L] });
    expect(goneWords(form.gone)).toBe('No longer in this class, so taken off here: Lab Report.');
    const had = getAssessments(CID).length;
    expect(stopOfForm(form)).toEqual({ at: 'rubric', words: goneWords(form.gone) });
    expect(getAssessments(CID)).toHaveLength(had);
    expect(draftCreated(CID, form.draft)).toBeNull();
  });
  expect(now.made).toHaveLength(1);
  expect(now.made[0]).toMatchObject({ tagIds: [P1, L1] });
  expect(now.made[0].rubricId).toBeUndefined();
  expect(now.sent).toEqual([
    ['create_assessment', expect.objectContaining({ p_rubric_id: null, p_tag_ids: [P1, L1] })],
  ]);
  expect(now).toEqual(today); // the same as levels on those competencies, grades too
});

it('uses the rubric chosen in place of one deleted elsewhere, with no stop left over', async () => {
  const made = await outcome('proficiency', undefined, undefined, () => {
    let form = openForm(CID);
    form = withDraft(form, { ...form.draft, ...base, scoring: 'rubric', rubricId: SCORED });
    _cache.rubrics[CID] = getRubrics(CID).filter(({ id }) => id !== SCORED);
    noteChoice();
    form = withNews(form, []);
    form = withDraft(form, { ...form.draft, rubricId: PLAIN });
    expect(stopOfForm(form)).toBeNull();
    expect(draftCreated(CID, form.draft)).toBeNull();
  });
  expect(made.made).toEqual([expect.objectContaining({ rubricId: PLAIN, tagIds: [P1, L1] })]);
});

it('names what left the class, though the teacher typed before the page had drawn the news', async () => {
  openToday('both');
  await settle();
  let form;
  const Page = () => {
    form = useNewAssessment({ classId: CID, link: openForm(CID).link, edit: null });
    return null;
  };
  const root = createRoot(document.createElement('div'));
  root.render(createElement(Page));
  await vi.waitFor(() => expect(form).toBeDefined());
  await settle();
  form.change({ moduleId: UNIT });
  await vi.waitFor(() => expect(form.draft.moduleId).toBe(UNIT));
  const drawn = form;
  saveModules(CID, []);
  await Promise.resolve();
  await Promise.resolve();
  expect(form).toBe(drawn); // it has the news, and has not drawn it
  form.change({ title: 'Lab' });
  await vi.waitFor(() => expect(form.draft.title).toBe('Lab'));
  expect(form).toMatchObject({ gone: ['Unit 1'], draft: { moduleId: null } });
  root.unmount();
});

/** One change to work already there, by today's Edit form. */
function editToday(choices) {
  click(document.querySelector(`[data-action="editAssess"][data-aid="${OLD}"]`));
  byToday(choices);
}
/** The same by the new one, for a teacher who says yes to whatever it asks. Answers with what it asked. */
async function editNew(choices) {
  let form = openEdit(CID, OLD);
  if (choices.assigned !== undefined) form = withDraft(form, withAssigned(form.draft, choices.assigned, false));
  const { assigned: _assigned, ...rest } = choices;
  form = withDraft(form, { ...form.draft, ...rest });
  const asked = questionsBefore(form, form, 'save');
  const saved = await formSaved(form, 'save');
  expect(saved.stop).toBeNull();
  return { asked, saved };
}
const yes = () => document.querySelector('.confirm-overlay .confirm-ok, .confirm-overlay [data-confirm="ok"]');

const EDITS = {
  'nothing at all': [{}],
  'its title and description': [{ title: 'Lab 2', description: 'Bring goggles.' }],
  'its category': [{ categoryId: TASKS }],
  'its Factor': [{ factor: 2 }],
  'its due date': [{ due: '2026-09-20' }],
  'its type and a Core Competency': [{ kind: 'project', core: ['PAR'] }],
};
describe.each(['proficiency', 'both'])('in a %s class, changing work already scored', style => {
  it.each(Object.entries(EDITS))('stores, sends and grades %s as today’s form does', async (_name, [choices]) => {
    const all = () => ({ made: structuredClone(getAssessments(CID)[0]), grades: gradesNow() });
    const run = async make => {
      openToday(style);
      await settle();
      session.since();
      await make();
      await settle();
      const sent = savesSince();
      const result = JSON.parse(JSON.stringify({ ...all(), sent }));
      closePages();
      clearClass(CID);
      localStorage.clear();
      return result;
    };
    const today = await run(() => {
      editToday(choices);
      if (yes()) click(yes());
    });
    expect(await run(() => editNew(choices))).toEqual(today);
  });
});

/** Everyone's grade, as it stands. */
function gradesNow() {
  clearProfCache();
  return STUDENTS.map(({ id }) => [studentGradeSummary(CID, id), getOverallProficiency(CID, id)]);
}

it('takes back only what moved grades, and leaves the rest of the save', async () => {
  openToday('both');
  const before = gradesNow();
  const { asked, saved } = await editNew({ title: 'Lab 2', factor: 3, categoryId: TASKS });
  expect(asked[0].title).toBe('Change How This Counts?');
  expect(getAssessments(CID)[0]).toMatchObject({ title: 'Lab 2', weight: 3, categoryId: TASKS });
  undoChange(saved.undo);
  expect(getAssessments(CID)[0]).toMatchObject({ title: 'Lab 2', categoryId: TESTS });
  expect(getAssessments(CID)[0].weight).toBeUndefined();
  expect(gradesNow()).toEqual(before);
});

it('moves an assessment’s marks to the copy made for it, and leaves other work on the first rubric (T24)', async () => {
  const other = {
    id: U(35),
    title: 'Other',
    tagIds: [P1, L1],
    categoryId: TESTS,
    date: '2026-09-11',
    rubricId: SCORED,
  };
  const mark = (assessmentId, tagId, score) => ({ id: uid(), assessmentId, tagId, score, date: '2026-09-10' });
  const [A, B] = [U(91), U(92)];
  const rubrics = [{ id: SCORED, name: 'Lab Report', criteria: [criterion(A, [P1]), criterion(B, [L1])] }];
  const work = { id: OLD, title: 'Lab', tagIds: [P1, L1], categoryId: TESTS, date: '2026-09-10', rubricId: SCORED };
  const [ava] = STUDENTS;
  const scores = { [ava.id]: [mark(OLD, A, 3), mark(OLD, B, 2), mark(U(35), A, 4)] };
  openToday('both', {}, { rubrics, assessments: [work, other], scores });
  await settle();
  const { rubric, from } = copyRubric(readWholeRubric(CID, SCORED), 'Lab Report · Lab');
  const kept = { ...rubric, rows: [...rubric.rows].reverse() };
  let form = openEdit(CID, OLD);
  form = withDraft(form, { ...form.draft, made: { rubric: kept, from, keepsEach: true }, rubricId: rubric.id });
  // The server's names for the copy's rows, which the test's stand-in for it doesn't read back.
  const ids = { [kept.rows[0].id]: U(95), [kept.rows[1].id]: U(96) };
  const { rows } = kept;
  moveScoresTo(
    CID,
    OLD,
    { rubric: kept, from },
    { ...kept, id: U(97), rows: rows.map(row => ({ ...row, id: ids[row.id] })) },
  );
  const marks = getScores(CID)[ava.id].map(({ assessmentId, tagId, score }) => [assessmentId, tagId, score]);
  expect(marks).toEqual([
    [OLD, U(96), 3],
    [OLD, U(95), 2],
    [U(35), A, 4],
  ]);
  expect(form.draft.competencyIds).toEqual([SEC_P, SEC_L]);
});
