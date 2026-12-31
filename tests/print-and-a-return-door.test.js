/**
 * Who can see what: a report goes to a family, so Print asks about the grades not returned yet. Where returning them doesn't go
 * through, nothing prints and no copy is kept. Print Without Them leaves every one a draft, and off the paper. On the new layer
 * the live site runs on. The browser test that held it runs on the old layer alone (e2e/new-print-reports-saves.spec.js,
 * "Print without the drafts").
 */
import { parseHTML } from 'linkedom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

/** The Confirm Box, which needs a browser: what it asked, and a way to answer. */
const question = vi.hoisted(() => ({ asked: null, answer: null }));
vi.mock('../ui/useQuestion.tsx', () => ({
  useQuestion: () => ({
    box: null,
    ask: asked => new Promise(answer => Object.assign(question, { asked, answer })),
  }),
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
    ...(await import('../data-api/reportCopies.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../features/print-reports/model/report.ts')),
    ...(await import('../features/print-reports/tests/made.ts')),
    ...(await import('../features/print-reports/web/ReportSheets.tsx')),
    ...(await import('../features/print-reports/web/usePrinting.tsx')),
  };
});

const REPORT = 1;
let root;
/** The Print box as it is now, and each paper printed. */
let printing;
let papers;
let kept;
beforeEach(() => {
  [papers, kept, printing] = [[], [], undefined];
  const { document } = parseHTML('<!DOCTYPE html><html><body></body></html>');
  vi.stubGlobal('document', Object.assign(document, { styleSheets: [] }));
  Object.assign(question, { asked: null, answer: null });
  vi.stubGlobal('reportError', error => {
    throw error;
  });
  const done = [];
  vi.stubGlobal('addEventListener', (name, hear) => name === 'afterprint' && done.push(hear));
  vi.stubGlobal('print', () => {
    papers.push(printing.paper.current.textContent);
    done.splice(0).forEach(hear => hear());
  });
});
afterEach(() => {
  root?.unmount();
  live.letAllGo();
  vi.unstubAllGlobals();
});

/** The page behind the box, as Print Reports has it: one student's report, drawn from what is kept now. */
function pageOf(classId, view) {
  const setup = { ...app.madeSetup('grades'), parts: ['header', 'assessments', 'course-grade'] };
  const paper = document.body.appendChild(document.createElement('div'));
  const [ash, elm] = [
    { id: 'ash', name: 'Ash Lake' },
    { id: 'elm', name: 'Elm Ray' },
  ];
  const picked = view === 'all' ? [ash] : [ash, elm];
  const fillNow = () => {
    const reports = picked.map(({ id }) => [id, app.readStudentReport(classId, id, REPORT, 'Fall', setup).report]);
    const drawn = report => app.renderToStaticMarkup(app.createElement(app.ReportToMeasure, { report }));
    paper.innerHTML = reports.map(([id, report]) => `<div data-student="${id}">${drawn(report)}</div>`).join('');
    return new Map(reports.map(([id, report]) => [id, { report, fit: { sheets: 1 } }]));
  };
  return {
    page: {
      ...{
        classId,
        report: REPORT,
        reportName: 'Fall',
        view,
        shown: view === 'all' ? null : ash,
        setup,
        paper: 'letter',
      },
      ...{ picked, inOrder: picked, isWhole: true, filled: fillNow(), fillNow },
    },
    paper,
  };
}

/** Draws the Print box, as the page does when it is opened. */
async function drawBox(classId, view = 'all') {
  const { page, paper } = pageOf(classId, view);
  root = app.createRoot(document.createElement('div'));
  const Box = () => {
    printing = app.usePrinting(
      page,
      printed => kept.push(printed),
      () => undefined,
    );
    return null;
  };
  printing = undefined;
  root.render(app.createElement(Box));
  await vi.waitFor(() => expect(printing).toBeDefined());
  printing.paper.current = paper;
}

/** Opens the Print box on a class with the Seed Lab returned, and the Root Lab graded and not returned. `view`: 'one' for a
    class of two, opened on the first. */
async function openBox(n, view) {
  const classId = `print-${n}`;
  const work = (id, title) => ['assessment', id, { title, assigned: '2026-10-05', category: 'labs', competencies: ['plan'], scoring: 'levels' }]; // prettier-ignore
  const { server, started } = await startLive([
    {
      id: classId,
      fields: {
        ...{ name: 'Science 8', grade: '8', gradingStyle: 'proficiency', studentPage: true, returns: 'on_return' },
        terms: [{ number: REPORT, name: 'Fall', starts: '2026-09-08', ends: '2027-06-25' }],
      },
      things: [
        ['category', 'labs', { name: 'Labs', weight: 100 }],
        ['competency', 'plan', { name: 'Planning' }],
        ...studentNamed('ash', 'Ash', 'Lake'),
        ...studentNamed('elm', 'Elm', 'Ray'),
        work('seed', 'Seed Lab'),
        work('root', 'Root Lab'),
      ],
    },
  ]);
  live = server;
  await started;
  const level = (work, put) =>
    app.layer().marks.give(classId, [{ student: 'ash', work, part: 'level', competency: 'plan', put }]);
  level('seed', { level: 2, sign: 0 });
  expect(app.returnGrades(classId, 'seed', ['ash'])).toBe(true);
  level('root', { level: 4, sign: 0 });
  await app.isUpToDate(classId);

  await drawBox(classId, view);
  printing.print();
  await vi.waitFor(() => expect(printing.asked).not.toBeNull());
  expect(printing.asked).toMatchObject({ count: 1, pieces: [{ title: 'Root Lab', students: ['ash'] }] });
  return { classId, server };
}
const rootStands = classId => app.readReturnState(classId, 'ash', 'root').stands;
const copies = classId => app.readCopies(classId, String(REPORT));

it('returns them, then prints them, and keeps the copy', async () => {
  const { classId } = await openBox('right');
  printing.answer('return');
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(rootStands(classId)).toBe('returned');
  expect(papers).toHaveLength(1);
  expect(papers[0]).toContain('Extending');
  expect(copies(classId)).toHaveLength(1);
});

const noReturn = ({ edits }) => (edits.some(({ part }) => part === 'return') ? 'not allowed' : '');

it('a Return the server refuses prints nothing, keeps no copy and says so', async () => {
  const { classId, server } = await openBox('refused');
  server.refuse(noReturn);
  printing.answer('return');
  await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
  expect(rootStands(classId)).toBe('draft');
  expect(printing.hasFailed).toBe(true);
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
});

it('Print Without Them leaves the draft waiting, and its grade off the paper', async () => {
  const { classId, server } = await openBox('without');
  const before = await server.read(classId);
  printing.answer('without');
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(papers).toHaveLength(1);
  expect(papers[0]).toContain('Developing');
  expect(papers[0]).not.toContain('Extending');
  expect(rootStands(classId)).toBe('draft');
  await app.isUpToDate(classId);
  const after = await server.read(classId);
  expect([after.marks, after.returns]).toEqual([before.marks, before.returns]);
});

it('with no internet it asks first, and No prints nothing', async () => {
  const { classId, server } = await openBox('offline');
  server.isOff = true;
  printing.answer('return');
  await vi.waitFor(() => expect(question.asked).not.toBeNull());
  expect(papers).toEqual([]);
  question.answer(false);
  await new Promise(done => setTimeout(done, 20));
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
});

it('with no internet the Return waits: Yes prints with those grades, and it goes when the internet is back', async () => {
  const { classId, server } = await openBox('offline-yes');
  server.isOff = true;
  printing.answer('return');
  await vi.waitFor(() => expect(question.asked).not.toBeNull());
  question.answer(true);
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(papers[0]).toContain('Extending');
  server.isOff = false;
  expect(await app.isUpToDate(classId)).toBe(true);
  expect(rootStands(classId)).toBe('returned');
  expect((await server.read(classId)).returns.filter(({ work, given }) => work === 'root' && given)).toHaveLength(1);
});

it('refused while the question is up: Yes prints nothing, keeps no copy and says so', async () => {
  const { classId, server } = await openBox('refused-late');
  server.isOff = true;
  printing.answer('return');
  await vi.waitFor(() => expect(question.asked).not.toBeNull());
  server.isOff = false;
  server.refuse(noReturn);
  await app.isUpToDate(classId); // as it is tried again by itself
  expect(rootStands(classId)).toBe('draft');
  question.answer(true);
  await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
  expect(printing.hasFailed).toBe(true);
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
});

it('with no answer in 15 seconds it asks, and No prints nothing', async () => {
  const { classId, server } = await openBox('late');
  const real = setTimeout;
  vi.stubGlobal('setTimeout', (does, wait) => real(does, wait === 15_000 ? 0 : wait));
  const answers = server.hold(classId);
  printing.answer('return');
  await vi.waitFor(() => expect(question.asked).not.toBeNull());
  expect(papers).toEqual([]);
  question.answer(false);
  answers();
  await vi.waitFor(() => expect(app.layer().changes.saving().waiting).toBe(0));
  expect(rootStands(classId)).toBe('returned');
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
});

it('Print pressed again before the server has answered is still that one print', async () => {
  const { classId, server } = await openBox('twice');
  server.refuse(noReturn);
  printing.answer('return');
  printing.print();
  await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
  await new Promise(done => setTimeout(done, 20));
  expect(printing.hasFailed).toBe(true);
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
});

it('the Mac app hears that the server refused it, before it prints', async () => {
  const { classId, server } = await openBox('mac');
  const { draftsReturned, isStillReturned, readDraftsLeftOut } =
    await import('../features/print-reports/mac/copies.ts');
  server.refuse(noReturn);
  readDraftsLeftOut(classId, REPORT, ['ash']);
  expect(draftsReturned()).toBe(true);
  await app.isUpToDate(classId);
  expect(isStillReturned()).toBe(false);
  // Print again asks again, and Print Without Them is not held up by the last one.
  expect(readDraftsLeftOut(classId, REPORT, ['ash'])).toMatchObject({ pieces: [{ title: 'Root Lab' }] });
  expect(isStillReturned()).toBe(true);
  server.refuse(() => '');
  expect(draftsReturned()).toBe(true);
  await app.isUpToDate(classId);
  expect(isStillReturned()).toBe(true);
  expect(rootStands(classId)).toBe('returned');
});

/** What an earlier press leaves: the Return on its way, and that print ended. Each answers with what lets the server answer. */
const ENDED = {
  'No to the saved copy': async (classId, server) => {
    server.isOff = true;
    printing.answer('return');
    await vi.waitFor(() => expect(question.asked).not.toBeNull());
    question.answer(false);
    await later();
    question.asked = null;
    const answers = server.hold(classId); // the internet is back, and the server slow
    server.isOff = false;
    return answers;
  },
  'a changed choice': async (classId, server) => {
    const answers = server.hold(classId);
    printing.answer('return');
    await later();
    printing.setWho('all');
    await vi.waitFor(() => expect([printing.who, printing.isWaiting]).toEqual(['all', false]));
    return answers;
  },
  'Cancel, and the box opened again': async (classId, server) => {
    const answers = server.hold(classId);
    printing.answer('return');
    await later();
    root.unmount();
    await drawBox(classId, 'one');
    return answers;
  },
};
const later = () => new Promise(done => setTimeout(done, 20));

it.each(Object.keys(ENDED))('Print again after %s: refused, it prints nothing and says so', async how => {
  const { classId, server } = await openBox(`again-${how.length}`, 'one');
  const answers = await ENDED[how](classId, server);
  server.refuse(noReturn);
  printing.print();
  await later();
  expect(printing.asked).toBeNull(); // the teacher has said to return it
  answers();
  await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
  expect(printing.hasFailed).toBe(true);
  expect(papers).toEqual([]);
  expect(copies(classId)).toEqual([]);
  // It is a draft again, so the next Print asks.
  printing.print();
  await vi.waitFor(() => expect(printing.asked).toMatchObject({ count: 1 }));
});

it.each(Object.keys(ENDED))('Print again after %s: returned, it prints once, with the grade on it', async how => {
  const { classId, server } = await openBox(`again-right-${how.length}`, 'one');
  const answers = await ENDED[how](classId, server);
  printing.print();
  await later();
  answers();
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  await later();
  expect(papers).toHaveLength(1);
  expect(papers[0]).toContain('Extending');
});

it('a grade returned elsewhere on this device, and not taken in yet: refused, nothing prints', async () => {
  const { classId, server } = await openBox('grader');
  printing.answer('cancel');
  const answers = server.hold(classId);
  app.returnGrades(classId, 'root', ['ash']);
  server.refuse(noReturn);
  await later();
  printing.print();
  answers();
  await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
  expect(printing.hasFailed).toBe(true);
  expect(papers).toEqual([]);
});

it.each([
  ['one', 'all'],
  ['all', 'one'],
])('pressed for %s and changed to %s while it waits: that print ends', async (from, to) => {
  const { classId, server } = await openBox(`choice-${from}`, 'one');
  printing.answer('return');
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  kept = [];
  papers = [];
  printing.setWho(from);
  await vi.waitFor(() => expect(printing.who).toBe(from));
  const answers = server.hold(classId);
  printing.print();
  await vi.waitFor(() => expect(printing.isWaiting).toBe(true));
  printing.setWho(to);
  await vi.waitFor(() => expect(printing.isWaiting).toBe(false));
  answers();
  await app.isUpToDate(classId);
  await later();
  expect(papers).toEqual([]);
  expect(copies(classId)).toHaveLength(1);
  // Pressed again, it is for the choice as it is now: the paper, the copy and who is marked printed.
  const chosen = to === 'all' ? ['ash', 'elm'] : ['ash'];
  printing.print();
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(kept[0].students).toEqual(chosen);
  expect(printing.onPaper.map(({ id }) => id)).toEqual(chosen);
  expect(copies(classId)).toHaveLength(2);
});

it('another class’s stuck save asks nothing', async () => {
  const { classId, server } = await openBox('stuck');
  const stuck = Object.assign(new Error('canceling statement'), { code: '57014' });
  await app.layer().changes.open('stuck-class');
  server.fault('stuck-class', stuck);
  app.layer().changes.add('stuck-class', [{ thing: 'class', id: 'stuck-class', part: 'name', put: 'Science 9' }]);
  expect(await app.isUpToDate(classId)).toBe(true);
  printing.answer('return');
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(question.asked).toBeNull();
});

it.each([true, false])(
  'the Mac app, Print again with the Return on its way: refused, nothing may print',
  async isAnswered => {
    const { classId, server } = await openBox(`mac-again-${isAnswered}`);
    const { draftsReturned, isStillReturned, readDraftsLeftOut } =
      await import('../features/print-reports/mac/copies.ts');
    server.isOff = true;
    readDraftsLeftOut(classId, REPORT, ['ash']);
    expect(draftsReturned()).toBe(true);
    expect(await app.isUpToDate(classId)).toBe(false); // No, another choice, or Cancel ended it here
    expect(readDraftsLeftOut(classId, REPORT, ['ash'])).toBeNull();
    if (isAnswered) {
      server.isOff = false;
      server.refuse(noReturn);
      expect(await app.isUpToDate(classId)).toBe(true);
    }
    expect(isStillReturned()).toBe(!isAnswered); // with no answer the teacher is asked
  },
);

it.each([
  ['returned', () => '', true],
  ['refused', noReturn, false],
])(
  'marked again with its Return on its way, Print Without Them: the new grade is never on it, and the first only once %s',
  async (how, refuse, isFirstOn) => {
    const { classId, server } = await openBox(`marked-again-${how}`);
    const { draftsReturned, isStillReturned, readDraftsLeftOut } =
      await import('../features/print-reports/mac/copies.ts');
    printing.answer('cancel');
    const answers = server.hold(classId);
    // Returned as Extending, and marked again as Emerging.
    app.returnGrades(classId, 'root', ['ash']);
    const put = { level: 1, sign: 0 };
    app.layer().marks.give(classId, [{ student: 'ash', work: 'root', part: 'level', competency: 'plan', put }]);
    server.refuse(refuse);
    await later();
    expect(readDraftsLeftOut(classId, REPORT, ['ash'])).not.toBeNull(); // the Mac app's press
    printing.print();
    await vi.waitFor(() => expect(printing.asked).toMatchObject({ count: 1 }));
    printing.answer('without');
    await later();
    expect(papers).toEqual([]);
    answers();
    await vi.waitFor(() => expect(printing.hasFailed || kept.length > 0).toBe(true));
    expect(printing.hasFailed).toBe(false);
    expect([papers[0].includes('Extending'), papers[0].includes('Emerging')]).toEqual([isFirstOn, false]);
    expect(rootStands(classId)).toBe('draft');
    expect(isStillReturned()).toBe(true);
    // Return Them, Then Print is still held to the server's answer.
    if (how === 'refused') {
      readDraftsLeftOut(classId, REPORT, ['ash']);
      expect(draftsReturned()).toBe(true);
      await app.isUpToDate(classId);
      expect(isStillReturned()).toBe(false);
    }
  },
);
