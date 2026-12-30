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
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('react-dom/client')),
    ...(await import('react-dom/server')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/reportCopies.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../door/parts.ts')),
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
  vi.unstubAllGlobals();
});

/** The page behind the box, as Print Reports has it: one student's report, drawn from what is kept now. */
function pageOf(classId) {
  const setup = { ...app.madeSetup('grades'), parts: ['header', 'assessments', 'course-grade'] };
  const paper = document.body.appendChild(document.createElement('div'));
  const ash = { id: 'ash', name: 'Ash Lake' };
  const fillNow = () => {
    const { report } = app.readStudentReport(classId, 'ash', REPORT, 'Fall', setup);
    paper.innerHTML = `<div data-student="ash">${app.renderToStaticMarkup(app.createElement(app.ReportToMeasure, { report }))}</div>`;
    return new Map([['ash', { report, fit: { sheets: 1 } }]]);
  };
  return {
    page: {
      ...{ classId, report: REPORT, reportName: 'Fall', view: 'all', shown: null, setup, paper: 'letter' },
      ...{ picked: [ash], inOrder: [ash], isWhole: true, filled: fillNow(), fillNow },
    },
    paper,
  };
}

/** Opens the Print box on a class with the Seed Lab returned, and the Root Lab graded and not returned. */
async function openBox(n) {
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
        work('seed', 'Seed Lab'),
        work('root', 'Root Lab'),
      ],
    },
  ]);
  await started;
  const level = (work, put) =>
    app.layer().marks.give(classId, [{ student: 'ash', work, part: 'level', competency: 'plan', put }]);
  level('seed', { level: 2, sign: 0 });
  expect(app.returnGrades(classId, 'seed', ['ash'])).toBe(true);
  level('root', { level: 4, sign: 0 });
  await app.isUpToDate(classId);

  const { page, paper } = pageOf(classId);
  root = app.createRoot(document.createElement('div'));
  const Box = () => {
    printing = app.usePrinting(
      page,
      printed => kept.push(printed),
      () => undefined,
    );
    return null;
  };
  root.render(app.createElement(Box));
  await vi.waitFor(() => expect(printing).toBeDefined());
  printing.paper.current = paper;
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
