/**
 * A save: Return for Revision that doesn't go through (features/grader/web/ReviseBox.tsx). It says so, keeps what was typed,
 * and asks the student for nothing: the work stays as it was, not returned. On the new layer the live site runs on. The browser
 * test that held it runs on the old layer alone (e2e/new-grader-revision.spec.js, "asks for another try").
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { boxFor, draw, takeAway, type, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

// The dialog's frame needs a browser. What is in it, and its two answers, are the app's own.
vi.mock('../ui/Box.tsx', async () => {
  const { createElement: h } = await import('react');
  const InPlace = ({ children }) => h('div', null, children);
  const Answers = ({ yes, no, onAnswer }) => [
    h('button', { key: 'yes', onClick: () => onAnswer(true) }, yes),
    h('button', { key: 'no', onClick: () => onAnswer(false) }, no),
  ];
  return { Box: InPlace, Foot: InPlace, Answers };
});

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/access.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/revisions.ts')),
    ...(await import('../data-api/saving.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/grader/web/ReviseBox.tsx')),
  };
});
afterEach(takeAway);

const at = { student: 'noor', work: 'lab' };
/** A lab Noor has handed in and has a level on, not returned yet, in a class that takes work and holds grades. */
async function openLab(n) {
  const classId = `revise-${n}`;
  const { server, started } = await startLive([
    {
      id: classId,
      fields: { name: 'Science 8', grade: '8', studentPage: true, sendWork: true, returns: 'on_return' },
      things: [
        ['competency', 'plan', { name: 'Planning' }],
        [
          'assessment',
          'lab',
          { title: 'Lab', assigned: '2026-10-05', competencies: ['plan'], scoring: 'levels', takes: ['photo'] },
        ],
        ...studentNamed('noor', 'Noor', 'Reed'),
        ['handin', 'in-1', { ...at, isByStudent: true, version: 1 }],
      ],
      marks: [{ ...at, parts: [{ part: 'level', competency: 'plan', put: { level: 4, sign: 0 } }] }],
    },
  ]);
  await started;
  await app.sendNow(classId);
  const cell = { classId, studentId: 'noor', assessmentId: 'lab' };
  const onClose = vi.fn();
  await draw(app.createElement(app.ReviseBox, { cell, whatToFix: '', onClose }));
  return { classId, server, cell, onClose };
}
const stands = ({ classId }) => app.readReturnState(classId, 'noor', 'lab')?.stands;

const said = () => document.querySelector('[role="status"]').textContent;
const press = name => {
  const button = [...document.querySelectorAll('button')].find(each => each.textContent === name);
  button.dispatchEvent(new Event('click', { bubbles: true }));
};
/** What the server has of the lab's returns and requests. */
const onServer = async ({ server, classId }) => {
  const { marks, returns } = await server.read(classId);
  const parts = marks.flatMap(each => each.parts);
  return { parts: parts.map(({ part }) => part), returns, asked: parts.find(({ part }) => part === 'revision')?.put };
};
const NOT_ASKED = { parts: ['level'], returns: [], asked: undefined };

it('one that goes through returns the work and asks for another try', async () => {
  const lab = await openLab('right');
  type(boxFor('What to Fix'), 'Label the parts.');
  press('Return for Revision');
  await vi.waitFor(() => expect(lab.onClose).toHaveBeenCalledOnce());
  await app.sendNow(lab.classId);
  expect(stands(lab)).toBe('revising');
  expect(app.readRevision(lab.classId, 'noor', 'lab')).toMatchObject({ asked: 'Label the parts.' });
  expect((await onServer(lab)).asked).toMatchObject({ whatToFix: 'Label the parts.' });
  expect((await onServer(lab)).returns).toMatchObject([at]);
});

it('one that can’t be made says so, keeps the words, and asks for nothing', async () => {
  const lab = await openLab('failed');
  type(boxFor('What to Fix'), 'Label the axes.');
  lab.server.role = 'view';
  app.startSending(); // which asks for the class list again
  await vi.waitFor(() => expect(app.may(lab.classId, 'edit')).toBe(false));
  press('Return for Revision');
  await vi.waitFor(() => expect(said()).toBe('This couldn’t be returned for revision. Try again.'));
  expect(lab.onClose).not.toHaveBeenCalled();
  expect(boxFor('What to Fix').value).toBe('Label the axes.');
  await app.sendNow(lab.classId);
  expect(lab.server.sent).toEqual([]);
  expect(stands(lab)).toBe('draft');
  expect(await onServer(lab)).toEqual(NOT_ASKED);
});

it('one the server refuses leaves the work as it was, a draft that can be asked about again, and the sync dot says so', async () => {
  const lab = await openLab('refused');
  lab.server.refuse(() => 'not possible');
  type(boxFor('What to Fix'), 'Label the axes.');
  press('Return for Revision');
  await app.sendNow(lab.classId);
  await vi.waitFor(() => expect(stands(lab)).toBe('draft'));
  expect(app.readRevision(lab.classId, 'noor', 'lab')).toBeNull();
  expect(app.mayRevise(lab.classId, 'noor', 'lab')).toBe(true);
  expect(app.readSaving().state).toBe('problem');
  expect(await onServer(lab)).toEqual(NOT_ASKED);
});

it('Cancel sends nothing', async () => {
  const lab = await openLab('cancel');
  type(boxFor('What to Fix'), 'Never mind.');
  press('Cancel');
  expect(lab.onClose).toHaveBeenCalledOnce();
  await app.sendNow(lab.classId);
  expect(lab.server.sent).toEqual([]);
  expect(stands(lab)).toBe('draft');
});
