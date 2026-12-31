/**
 * Who can see what: a rubric handout goes to a student, so Print asks about a grade not returned yet. Where returning it doesn't
 * go through, nothing prints and nobody is marked printed. On the new layer the live site runs on, for the web's box and for
 * what the Mac app's box asks. tests/print-and-a-return-door.test.js is the same for Print Reports.
 */
import { parseHTML } from 'linkedom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

/** What needs a browser: the Confirm Box, the Print box and the box about the drafts, each as it was last drawn. */
const at = vi.hoisted(() => ({ question: null, answer: null, box: null, drafts: null, papers: [] }));
vi.mock('../ui/useQuestion.tsx', () => ({
  useQuestion: () => ({
    box: null,
    ask: question => new Promise(answer => Object.assign(at, { question, answer })),
  }),
}));
vi.mock('../ui/PrintBox.tsx', () => ({
  PrintBox: props => {
    at.box = props;
    return null;
  },
  print: (_name, onDone) => {
    at.papers.push(at.text(at.box.paper));
    onDone();
  },
}));
vi.mock('../features/rubric-print/web/Drafts.tsx', () => ({
  Drafts: props => {
    at.drafts = props;
    return null;
  },
}));
vi.mock('../features/rubric-print/web/Settings.tsx', () => ({ Settings: () => null }));
vi.mock('../features/rubric-print/web/Pages.tsx', () => ({ Pages: () => null }));
vi.mock('../features/rubric-print/web/useFit.ts', () => ({
  useFit: () => ({ paper: { current: null }, fit: { scale: 1, cutOff: 0 } }),
}));

let app;
let live;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('react-dom/client')),
    ...(await import('react-dom/server')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../data-api/rubricPrints.ts')),
    ...(await import('../data-api/talk.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../features/rubric-print/model/labels.ts')),
    ...(await import('../features/rubric-print/web/PrintRubrics.tsx')),
    ...(await import('../features/rubric-print/web/printBox.ts')),
  };
  at.text = app.renderToStaticMarkup;
});

const ASKED = { assessmentId: 'root', rubricId: null, studentId: 'ash', isBlank: false, onlyBlank: false };
const FAILED = 'Those grades couldn’t be returned, so nothing printed. Try again.';
const STALE = 'Couldn’t confirm this class is up to date. Print the saved copy anyway?';
const noReturn = ({ edits }) => (edits.some(({ part }) => part === 'return') ? 'not allowed' : '');
const later = () => new Promise(done => setTimeout(done, 20));

let root;
let told;
beforeEach(() => {
  Object.assign(at, { question: null, answer: null, box: null, drafts: null, papers: [] });
  told = [];
  vi.stubGlobal('document', parseHTML('<!DOCTYPE html><html><body></body></html>').document);
  vi.stubGlobal('reportError', error => {
    throw error;
  });
});
afterEach(() => {
  root?.unmount();
  live.letAllGo();
  root = undefined;
  vi.unstubAllGlobals();
});

/** A class that holds grades, where Ash's Root Lab is graded and not returned. */
async function openClass(n) {
  const classId = `rubric-${n}`;
  const { server, started } = await startLive([
    {
      id: classId,
      fields: { name: 'Science 8', grade: '8', gradingStyle: 'proficiency', studentPage: true, returns: 'on_return' },
      things: [
        ['category', 'labs', { name: 'Labs', weight: 100 }],
        ['competency', 'plan', { name: 'Planning' }],
        ...studentNamed('ash', 'Ash', 'Lake'),
        ['assessment', 'root', { title: 'Root Lab', assigned: '2026-10-05', category: 'labs', competencies: ['plan'], scoring: 'levels' }], // prettier-ignore
      ],
    },
  ]);
  live = server;
  await started;
  const put = { level: 4, sign: 0 };
  app.layer().marks.give(classId, [{ student: 'ash', work: 'root', part: 'level', competency: 'plan', put }]);
  await app.isUpToDate(classId);
  return { classId, server };
}

function drawBox(classId) {
  Object.assign(at, { box: null, drafts: null });
  root = app.createRoot(document.createElement('div'));
  const onPrinted = words => told.push(words);
  const onClose = () => {
    root?.unmount();
    root = undefined;
  };
  root.render(app.createElement(app.PrintRubrics, { classId, asked: ASKED, onPrinted, onClose }));
  return vi.waitFor(() => expect(at.box).not.toBeNull());
}

/** The web's box, with Print pressed and the drafts asked about. */
async function openBox(n) {
  const { classId, server } = await openClass(n);
  await drawBox(classId);
  at.box.onPrint();
  await vi.waitFor(() => expect(at.drafts).not.toBeNull());
  expect(at.drafts.drafts).toMatchObject({ count: 1, students: ['ash'] });
  return { classId, server };
}
const stands = classId => app.readReturnState(classId, 'ash', 'root').stands;
const isPrinted = classId => app.readPrintMark(classId, 'root', 'ash') !== null;
const nothingPrinted = classId => {
  expect(at.papers).toEqual([]);
  expect(told).toEqual([]);
  expect(isPrinted(classId)).toBe(false);
};

it('returns it, then prints it, and marks the student printed', async () => {
  const { classId } = await openBox('right');
  at.drafts.onAnswer('return');
  await vi.waitFor(() => expect(told).toEqual(['Marked 1 rubric as printed.']));
  expect(at.papers).toHaveLength(1);
  expect(at.papers[0]).toContain('Extending');
  expect(stands(classId)).toBe('returned');
  expect(isPrinted(classId)).toBe(true);
});

it('a Return the server refuses prints nothing, marks nobody and says so', async () => {
  const { classId, server } = await openBox('refused');
  server.refuse(noReturn);
  at.drafts.onAnswer('return');
  await vi.waitFor(() => expect(at.box.foot === FAILED || at.papers.length > 0).toBe(true));
  expect(at.box.foot).toBe(FAILED);
  expect(stands(classId)).toBe('draft');
  nothingPrinted(classId);
});

it('with no internet it asks: No prints nothing, and the Return still goes', async () => {
  const { classId, server } = await openBox('offline');
  server.isOff = true;
  at.drafts.onAnswer('return');
  await vi.waitFor(() => expect(at.question ?? at.papers[0]).toMatchObject({ message: STALE }));
  at.answer(false);
  await later();
  nothingPrinted(classId);
  server.isOff = false;
  expect(await app.isUpToDate(classId)).toBe(true);
  expect(stands(classId)).toBe('returned');
});

it('with no internet, Yes prints it', async () => {
  const { classId, server } = await openBox('offline-yes');
  server.isOff = true;
  at.drafts.onAnswer('return');
  await vi.waitFor(() => expect(at.question).not.toBeNull());
  at.answer(true);
  await vi.waitFor(() => expect(told).toHaveLength(1));
  expect(at.papers[0]).toContain('Extending');
  expect(isPrinted(classId)).toBe(true);
});

it('refused while the question is up: Yes prints nothing and says so', async () => {
  const { classId, server } = await openBox('refused-late');
  server.isOff = true;
  at.drafts.onAnswer('return');
  await vi.waitFor(() => expect(at.question).not.toBeNull());
  server.isOff = false;
  server.refuse(noReturn);
  await app.isUpToDate(classId); // as it is tried again by itself
  at.answer(true);
  await vi.waitFor(() => expect(at.box.foot).toBe(FAILED));
  nothingPrinted(classId);
});

it('while it waits for the server Print is off, and another choice or Cancel ends that print', async () => {
  for (const ends of ['choice', 'cancel']) {
    const { classId, server } = await openBox(`waits-${ends}`);
    const answers = server.hold(classId);
    at.drafts.onAnswer('return');
    await vi.waitFor(() => expect(at.box.isOff).toBe(true));
    const { choices, choose } = at.box.settings.props;
    if (ends === 'choice') choose({ ...choices, size: 'half' });
    else root.unmount();
    answers();
    await app.isUpToDate(classId);
    await later();
    expect(stands(classId)).toBe('returned');
    nothingPrinted(classId);
    if (ends === 'choice') expect(at.box.isOff).toBe(false);
    else root = undefined;
    Object.assign(at, { box: null, drafts: null });
  }
});

/** What the Mac app's box asks, up to where `answers` run out: each question's words, and how it ended. */
async function onTheMac(classId, answers, before = () => undefined) {
  const wanted = app.openRubricBox(classId, ASKED);
  const talk = app.rubricPrintAsked(classId, wanted);
  const asked = [];
  for (;;) {
    const { ask, end } = await app.talkStep(talk);
    if (end !== null) return { asked, end };
    asked.push(ask.message);
    await before(asked.length);
    app.talkAnswered(talk, { button: answers[asked.length - 1], on: [], picked: {} });
  }
}

it('the Mac app: printed when it is returned, and "failed" when the server refuses it', async () => {
  const { classId, server } = await openClass('mac');
  server.refuse(noReturn);
  expect(await onTheMac(classId, ['return'])).toMatchObject({ end: 'failed' });
  expect(stands(classId)).toBe('draft');
  server.refuse(() => '');
  expect(await onTheMac(classId, ['return'])).toMatchObject({ end: 'print' });
  expect(stands(classId)).toBe('returned');
});

it('the Mac app, with no internet: it asks, and Yes prints unless the server has refused it since', async () => {
  const cancelled = await openClass('mac-cancel');
  cancelled.server.isOff = true;
  const { asked, end } = await onTheMac(cancelled.classId, ['return', 'cancel']);
  expect([asked[1], end]).toEqual([STALE, '']);

  const yes = await openClass('mac-yes');
  yes.server.isOff = true;
  expect(await onTheMac(yes.classId, ['return', 'yes'])).toMatchObject({ end: 'print' });

  const { classId, server } = await openClass('mac-late');
  server.isOff = true;
  const refusedSince = async question => {
    if (question !== 2) return;
    server.isOff = false;
    server.refuse(noReturn);
    await app.isUpToDate(classId);
  };
  expect(await onTheMac(classId, ['return', 'yes'], refusedSince)).toMatchObject({ end: 'failed' });
});

/** What an earlier press leaves: the Return on its way, and that print ended. Each answers with what lets the server answer. */
const ENDED = {
  'No to the saved copy': async (classId, server) => {
    server.isOff = true;
    at.drafts.onAnswer('return');
    await vi.waitFor(() => expect(at.question).not.toBeNull());
    at.answer(false);
    await later();
    const answers = server.hold(classId); // the internet is back, and the server slow
    server.isOff = false;
    return answers;
  },
  'a changed choice': async (classId, server) => {
    const answers = server.hold(classId);
    at.drafts.onAnswer('return');
    await vi.waitFor(() => expect(at.box.isOff).toBe(true));
    const { choices, choose } = at.box.settings.props;
    choose({ ...choices, size: 'half' });
    await vi.waitFor(() => expect(at.box.isOff).toBe(false));
    return answers;
  },
  'Cancel, and the box opened again': async (classId, server) => {
    const answers = server.hold(classId);
    at.drafts.onAnswer('return');
    await vi.waitFor(() => expect(at.box.isOff).toBe(true));
    root.unmount();
    await drawBox(classId);
    return answers;
  },
};

it.each(Object.keys(ENDED))('Print again after %s: refused, it prints nothing, marks nobody and says so', async how => {
  const { classId, server } = await openBox(`again-${how.length}`);
  const answers = await ENDED[how](classId, server);
  server.refuse(noReturn);
  Object.assign(at, { question: null, drafts: null });
  at.box.onPrint();
  await later();
  expect(at.drafts).toBeNull(); // the teacher has said to return it
  nothingPrinted(classId);
  answers();
  await vi.waitFor(() => expect(at.box.foot).toBe(FAILED));
  nothingPrinted(classId);
  // It is a draft again, so the next Print asks.
  at.box.onPrint();
  await vi.waitFor(() => expect(at.drafts?.drafts).toMatchObject({ count: 1 }));
});

it.each(Object.keys(ENDED))('Print again after %s: returned, it prints once and marks the student', async how => {
  const { classId, server } = await openBox(`again-right-${how.length}`);
  const answers = await ENDED[how](classId, server);
  at.box.onPrint();
  await later();
  answers();
  await vi.waitFor(() => expect(told).toHaveLength(1));
  await later();
  expect(at.papers).toHaveLength(1);
  expect(isPrinted(classId)).toBe(true);
});

it('the Mac app, Print again with the Return on its way: it asks as before, and refused it is "failed"', async () => {
  const { classId, server } = await openClass('mac-again');
  server.isOff = true;
  await onTheMac(classId, ['return', 'cancel']);
  expect(await onTheMac(classId, ['cancel'])).toEqual({ asked: [STALE], end: '' });
  server.isOff = false;
  server.refuse(noReturn);
  expect(await onTheMac(classId, [])).toEqual({ asked: [], end: 'failed' });
  expect(stands(classId)).toBe('draft');
});

/** Returned as Extending and marked again as Emerging, before the server has answered for the Return. */
function returnThenMark(classId) {
  app.returnGrades(classId, 'root', ['ash']);
  const put = { level: 1, sign: 0 };
  app.layer().marks.give(classId, [{ student: 'ash', work: 'root', part: 'level', competency: 'plan', put }]);
  expect(stands(classId)).toBe('draft');
}
const hasGrade = words => at.papers[0].includes(`<b>${words}</b>`);

it.each([
  ['returned', () => '', true],
  ['refused', noReturn, false],
])(
  'marked again with its Return on its way, Print Without It: the new grade is never on it, and the first only once %s',
  async (how, refuse, isFirstOn) => {
    const { classId, server } = await openClass(`marked-again-${how}`);
    const answers = server.hold(classId);
    returnThenMark(classId);
    server.refuse(refuse);
    await drawBox(classId);
    at.box.onPrint();
    await vi.waitFor(() => expect(at.drafts?.drafts).toMatchObject({ count: 1 }));
    at.drafts.onAnswer('without');
    await later();
    expect(at.papers).toEqual([]); // the first grade isn't known to be theirs yet
    answers();
    await vi.waitFor(() => expect(at.box.foot === FAILED || at.papers.length > 0).toBe(true));
    expect(at.box.foot).not.toBe(FAILED);
    expect(at.papers).toHaveLength(1);
    expect([hasGrade('Extending'), hasGrade('Emerging')]).toEqual([isFirstOn, false]);
    expect(stands(classId)).toBe('draft');
  },
);

it('marked again with no internet, Print Without It: it asks, and Yes prints, without the new grade', async () => {
  const { classId, server } = await openClass('marked-again-off');
  server.isOff = true;
  returnThenMark(classId);
  await drawBox(classId);
  at.box.onPrint();
  await vi.waitFor(() => expect(at.drafts).not.toBeNull());
  at.drafts.onAnswer('without');
  await vi.waitFor(() => expect(at.question).toMatchObject({ message: STALE }));
  at.answer(true);
  await vi.waitFor(() => expect(at.papers).toHaveLength(1));
  expect(hasGrade('Emerging')).toBe(false);
  // The Mac app's box asks the same.
  expect(await onTheMac(classId, ['without', 'yes'])).toMatchObject({
    asked: [expect.any(String), STALE],
    end: 'print',
  });
});

it('marked again with its Return on its way, Return It, Then Print: refused, nothing prints', async () => {
  const { classId, server } = await openClass('marked-again-return');
  const answers = server.hold(classId);
  returnThenMark(classId);
  server.refuse(noReturn);
  await drawBox(classId);
  at.box.onPrint();
  await vi.waitFor(() => expect(at.drafts).not.toBeNull());
  at.drafts.onAnswer('return');
  await later();
  answers();
  await vi.waitFor(() => expect(at.box.foot).toBe(FAILED));
  nothingPrinted(classId);
});
