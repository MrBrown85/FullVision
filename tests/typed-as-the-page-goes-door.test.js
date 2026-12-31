/**
 * A save: a comment still being typed when the page goes, by Back or a closed window, with no blur. It is stored, for the
 * student it was typed for, and once. On the new layer the live site runs on.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { boxFor, draw, takeAway, type, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

const WORK = 'essay';
const hears = new Set();
let app;
beforeAll(async () => {
  usePage();
  useLive();
  globalThis.addEventListener = (name, does, how) => name === 'pagehide' && how?.capture && hears.add(does);
  globalThis.removeEventListener = (_, does) => hears.delete(does);
  app = {
    ...(await import('react')),
    ...(await import('../data-api/marks.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/grader/model/act.ts')),
    ...(await import('../features/grader/web/useTyped.ts')),
    ...(await import('../features/quizzes/web/OverallComment.tsx')),
  };
});
afterEach(takeAway);

/** The page is told, and is still drawn. */
const closeWindow = () => [...hears].forEach(does => does());

const BOXES = {
  'the Grader': cell => () => {
    const { boxOf } = app.useTyped(() => undefined);
    const save = text => app.commentLeft(cell, text);
    return app.createElement('textarea', {
      'aria-label': 'Overall Comment',
      ...boxOf('overall', app.readMark(cell).comment, save, app.SAVES_AFTER),
    });
  },
  'a quiz': cell => () => {
    const grading = { classId: cell.classId, assessmentId: WORK, act: async work => void work() };
    return app.createElement(app.OverallComment, { grading, student: { id: cell.studentId, first: 'Ash' } });
  },
};

async function openOn(page) {
  const id = `goes-${crypto.randomUUID()}`;
  const things = [
    ...studentNamed('ash', 'Ash', 'Lake'),
    ...studentNamed('elm', 'Elm', 'Ray'),
    ['assessment', WORK, { title: 'Essay', assigned: '2026-11-01', scoring: 'points', outOf: 10 }],
  ];
  const { server, started } = await startLive([{ id, fields: { name: 'Science 8', grade: '8' }, things }]);
  await started;
  await app.sendNow(id);
  const cell = studentId => ({ classId: id, studentId, assessmentId: WORK });
  const drawFor = student => draw(app.createElement(BOXES[page](cell(student)), { key: student }));
  await drawFor('ash');
  await vi.waitFor(() => expect(boxFor('Overall Comment')).toBeDefined());
  return {
    drawFor,
    now: () => ['ash', 'elm'].map(student => app.readMark(cell(student)).comment),
    /** What another device is given, and how many saves it took. */
    kept: async () => {
      await app.sendNow(id);
      const { marks } = await server.read(id);
      const words = marks.map(({ student, parts }) => [student, parts.map(({ put }) => put)]);
      return { words, saves: server.sent.length };
    },
  };
}

describe.each(Object.keys(BOXES))('in %s', page => {
  it('when the window closes', async () => {
    const { now, kept } = await openOn(page);
    type(boxFor('Overall Comment'), 'Cite two sources. ');
    expect(now()).toEqual(['', '']);
    closeWindow();
    expect(now()).toEqual(['Cite two sources.', '']);
    takeAway();
    expect(await kept()).toEqual({ words: [['ash', ['Cite two sources.']]], saves: 1 });
  });

  it('when Back or another student takes the box away', async () => {
    const { now, kept, drawFor } = await openOn(page);
    type(boxFor('Overall Comment'), 'Name the ');
    type(boxFor('Overall Comment'), 'Name the author. ');
    await drawFor('elm');
    expect(now()).toEqual(['Name the author.', '']);
    takeAway();
    expect(now()).toEqual(['Name the author.', '']);
    expect(await kept()).toEqual({ words: [['ash', ['Name the author.']]], saves: 1 });
  });
});
