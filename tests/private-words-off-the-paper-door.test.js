/**
 * Who can see what: a family reads a printed report, and nothing the teacher or the student said in private may be on it. One
 * student has something of every private kind, and every part of the report is on. The same for the feedback pages, a rubric
 * sheet and the student's own page beside it. On the new layer the live site runs on. The browser test that held it for the
 * report runs on the old layer alone (e2e/new-print-reports.spec.js, "with every part on").
 */
import { parseHTML } from 'linkedom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'fern-class';
let app;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../data-api/rubricSheets.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/previewReplies.ts')),
    ...(await import('../features/print-reports/model/report.ts')),
    ...(await import('../features/print-reports/model/partList.ts')),
    ...(await import('../features/print-reports/tests/made.ts')),
    ...(await import('../features/print-reports/web/ReportSheets.tsx')),
    ...(await import('../features/rubric-print/web/RubricSheet.tsx')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-11-10T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const DAY = '2026-10-20';
const SENT = '2026-10-20T18:00:00.000Z';
const lineOf = words => ({ lines: [{ at: 1000, part: 'one', text: words }] });
const seen = (id, words, more) => ['observation', id, { student: 'ash', words, day: DAY, type: 'strength', ...more }];
const ask = (id, form, kind, words, more) => ['ask', id, { form, kind, words, ...more }];
const reply = (form, answers) => ['reply', `r-${form}`, { form, student: 'ash', sentAt: SENT, answers }];
const said = (text, json = null) => ({ num: null, text, json });

/** What each is: [what it is, the words of it]. */
const TEACHERS = {
  'a Concern': 'Secret concern',
  'a Note': 'Secret observation',
  'one saved from a reflection': 'Secret reflection',
  'one made in the Grader': 'Secret from the Grader',
  'what was done after one': 'Secret call home',
  'why a level was set by hand': 'Secret reason',
  'the Note for the Report': 'Secret note for the report',
  'the note on the student': 'Secret note on her',
  'the transcript the teacher made': 'Secret transcript',
};
const STUDENTS = {
  'what she told her teacher alone': 'Secret from home',
  'her Personal Shield': 'Secret strength',
  'the small step beside what she will do next': 'Secret step',
  'what she asked of her feedback': 'Secret question',
  'the link to her recording': 'secret-link',
  'her birthday': /2012|March 4|Mar 4/,
};
const OPEN = [
  'Shares her notes',
  'I forget to check on them.',
  'Ask for the lab sheet early.',
  'Our plates moved apart.',
];

const work = (id, title) => [
  'assessment',
  id,
  {
    ...{ title, assigned: DAY, category: 'labs', rubric: 'sheet', competencies: ['plan'], scoring: 'levels' },
    ...{ takes: ['recording'], showsMarkup: true },
  },
];
const recorded = (id, words, transcript) => [
  [
    'handin',
    `in-${id}`,
    {
      ...{ student: 'ash', work: id, isByStudent: true, transcript },
      link: { url: 'https://example.org/secret-link', by: 'ash', at: SENT },
      recording: { ms: 9000, by: 'ash', at: SENT, isLate: false, transcript: words && lineOf(words) },
    },
  ],
  [
    'file',
    `sound-${id}`,
    {
      ...{ handin: `in-${id}`, kind: 'audio', type: 'audio/mp4', bytes: 9, isByStudent: true, arrivedAt: SENT },
      audio: { part: `part-${id}`, name: 'One', by: 'ash', speakers: ['ash'], ms: 9000, keep: [[0, 9000]], peaks: [] },
    },
  ],
];

const THINGS = [
  ['category', 'labs', { name: 'Labs', weight: 100 }],
  ['competency', 'plan', { name: 'Planning' }],
  ['rubric', 'sheet', { name: 'Lab Rubric' }],
  ['criterion', 'row', { rubric: 'sheet', name: 'Method', competencies: ['plan'], words: { 3: 'Clear steps' } }],
  work('lab', 'Plate Lab'),
  work('talk', 'Plate Talk'),
  ['person', 'person-ash', { firstName: 'Ash', lastName: 'Lake', born: '2012-03-04' }],
  ['student', 'ash', { person: 'person-ash', note: TEACHERS['the note on the student'] }],
  ...studentNamed('bo', 'Bo', 'Ray'),
  seen('open', OPEN[0]),
  seen('concern', TEACHERS['a Concern'], { type: 'concern' }),
  seen('noted', TEACHERS['a Note'], { type: 'note' }),
  seen('reflected', TEACHERS['one saved from a reflection'], { context: 'reflection' }),
  seen('graded', TEACHERS['one made in the Grader'], { work: 'lab' }),
  ['followup', 'called', { observation: 'open', kind: 'called_home', words: TEACHERS['what was done after one'] }],
  ['form', 'about', { kind: 'about_me', title: 'About Me', isOn: true }],
  ask('about-1', 'about', 'text', 'Is there anything else you want me to know?', { isPrivate: true }),
  ['form', 'fall', { kind: 'core_reflection', title: 'Fall Reflection', report: 1, isOn: true }],
  ask('fall-1', 'fall', 'short_set', 'My Personal Shield', { options: { labels: ['A strength', 'An interest'] } }),
  ask('fall-2', 'fall', 'scale4', 'How confident do you feel?', { cores: ['PAR'], options: { why: 'Why?' } }),
  ['form', 'goal', { kind: 'goal_checkin', title: 'Goal Check-In', report: 1, parent: 'fall', isOn: true }],
  ask('goal-0', 'goal', 'goal_status', 'How is your goal going?', { position: 1 }),
  ask('goal-1', 'goal', 'text', 'What will you do next?', { position: 2 }),
  ask('goal-2', 'goal', 'core_pick', 'Which one do you want to grow?', { position: 3, cores: ['PAR'] }),
  ask('goal-3', 'goal', 'text', 'My goal', { position: 4 }),
  ask('goal-4', 'goal', 'text', 'One thing I will do this week', { position: 5 }),
  reply('about', { 'about-1': said(STUDENTS['what she told her teacher alone']) }),
  reply('fall', {
    'fall-1': said(STUDENTS['her Personal Shield'], [STUDENTS['her Personal Shield'], '']),
    'fall-2': { num: null, text: null, json: { levels: { PAR: 2 }, why: { PAR: OPEN[1] } } },
  }),
  reply('goal', { 'goal-1': said(OPEN[2]), 'goal-4': said(STUDENTS['the small step beside what she will do next']) }),
  [
    'feedback',
    'asked',
    {
      student: 'ash',
      work: 'lab',
      makesSense: false,
      question: STUDENTS['what she asked of her feedback'],
      sentAt: SENT,
    },
  ],
  ...recorded('lab', OPEN[3], null),
  ...recorded('talk', null, lineOf(TEACHERS['the transcript the teacher made'])),
];
const at = (id, part) => ({ student: 'ash', work: id, ...part });
const MARKS = ['lab', 'talk'].flatMap(id => [
  at(id, { part: 'level', criterion: 'row', put: { level: 3, sign: 0 } }),
  at(id, { part: 'comment', put: `About the ${id}.` }),
  at(id, { part: 'line', criterion: 'row', put: `Clear in the ${id}.` }),
  at(id, { part: 'note', put: TEACHERS['the Note for the Report'] }),
]);

/** `style`: the class's grading style. */
async function open(style) {
  const terms = [{ number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-12-18' }];
  const parts = await openOnDoor({
    id: CLASS,
    fields: {
      ...{ name: 'Science 8', grade: '8', gradingStyle: style, method: 'average', terms },
      ...{ studentPage: true, sendWork: true, reflect: true, showOverall: true, returns: 'on_return' },
    },
    things: THINGS,
    marks: MARKS,
  });
  const why = { level: 4, reason: TEACHERS['why a level was set by hand'] };
  parts.progress.setLevel(CLASS, { student: 'ash', competency: 'plan' }, why);
  for (const id of ['lab', 'talk']) expect(app.returnGrades(CLASS, id, ['ash'])).toBe(true);
  return parts;
}

const pageOf = element => parseHTML(`<html><body>${renderToStaticMarkup(element)}</body></html>`).document.body;
/** Everything on it: its words, and whatever else is in its HTML. */
const paperOf = page => `${page.textContent}\n${page.innerHTML}`;
const FEEDBACK = { rubrics: true, comments: true, observations: true };
const EVERY = () => ({ ...app.madeSetup('grades'), parts: [...app.PART_ORDER], feedback: FEEDBACK });

const printed = setup => {
  const { report } = app.readStudentReport(CLASS, 'ash', 1, 'Fall', setup);
  return { report, paper: paperOf(pageOf(createElement(app.ReportToMeasure, { report }))) };
};
const holds = (paper, words) => (typeof words === 'string' ? paper.includes(words) : words.test(paper));
/** What each private thing on it is. */
const leaks = (paper, secrets) => Object.keys(secrets).filter(what => holds(paper, secrets[what]));
const PRIVATE = { ...TEACHERS, ...STUDENTS };

it.each(['proficiency', 'letter', 'both'])(
  'in a %s class with every part on, the report and its feedback pages have what is open and nothing private',
  async style => {
    await open(style);
    const { report, paper } = printed(EVERY());
    const on = report.parts.map(({ key }) => key);
    expect(on).toEqual(expect.arrayContaining(['proficiency', 'progress', 'self-assessment', 'student-page']));
    expect(report.feedback.pieces.map(({ id }) => id)).toEqual(['lab', 'talk']);
    expect(OPEN.filter(words => !paper.includes(words))).toEqual([]);
    expect(leaks(paper, PRIVATE)).toEqual([]);
    // Nor in what the page and the Mac app are handed to draw.
    expect(leaks(JSON.stringify(report), PRIVATE)).toEqual([]);
  },
);

it('nor in any of the setups a teacher starts from', async () => {
  await open('both');
  expect(app.SETUPS.length).toBeGreaterThan(2);
  for (const { id } of app.SETUPS) {
    const { report, paper } = printed({ ...app.madeSetup(id), feedback: FEEDBACK });
    expect(leaks(paper + JSON.stringify(report), PRIVATE), id).toEqual([]);
  }
});

it('nor on a rubric sheet with everything on it', async () => {
  await open('both');
  const include = {
    overall: true,
    feedback: true,
    criterionComments: true,
    codes: true,
    checks: true,
    description: true,
  };
  for (const id of ['lab', 'talk']) {
    const [sheet] = app.readSheets(CLASS, id, ['ash'], 'full');
    const paper = paperOf(pageOf(createElement(app.SheetPaper, { sheets: [sheet], size: 'full', text: 12, include })));
    expect(paper).toContain(`About the ${id}.`);
    expect(leaks(paper + JSON.stringify(sheet), PRIVATE), id).toEqual([]);
  }
});

it('and what the teacher keeps is not in what the student’s own page is sent, while her marks are', async () => {
  await open('both');
  const sent = JSON.stringify(app.replies.page(CLASS, 'ash', true));
  for (const words of ['About the lab.', 'Clear in the talk.', 'Planning']) expect(sent).toContain(words);
  expect(leaks(sent, { ...TEACHERS, 'her birthday': STUDENTS['her birthday'] })).toEqual([]);
});

it('all of it is kept in the class, so none is off the paper only for being lost', async () => {
  const parts = await open('both');
  const { things } = parts;
  const kept = ['observation', 'followup', 'student', 'reply', 'feedback', 'handin', 'progress', 'person'];
  const all = JSON.stringify([...kept.map(thing => things.list(CLASS, thing)), parts.changes.read(CLASS, 'ash/lab')]);
  expect(leaks(all, PRIVATE)).toEqual(Object.keys(PRIVATE));
});
