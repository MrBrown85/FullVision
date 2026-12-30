/**
 * Who can see what: what the server sends late is never under the wrong name. The teacher has gone on to another class, or
 * another quiz, by the time the answer comes. On the new layer the live site runs on. The browser tests that held it run on
 * the old layer alone (e2e/new-quizzes.spec.js and e2e/new-bulletins.spec.js, "late").
 */
import { parseHTML } from 'linkedom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

const [SCIENCE, MATH] = ['science', 'math'];
const SENT = '2026-11-02T18:00:00.000Z';
let app;
let root;
let shown;
const faults = [];

beforeAll(async () => {
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('react-dom/client')),
    ...(await import('../door/open.ts')),
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/assessments.ts')),
    ...(await import('../features/bulletins/web/useBulletins.ts')),
    ...(await import('../features/quizzes/web/useQuiz.ts')),
  };
});
beforeEach(() => {
  vi.stubGlobal('reportError', error => void faults.push(error));
  vi.stubGlobal('document', parseHTML('<!DOCTYPE html><html><body></body></html>').document);
});
afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.unstubAllGlobals();
  expect(faults.splice(0)).toEqual([]);
});

/** Puts a page up that reads with `hook`, or gives the one that is up a new address. */
const Page = ({ hook, at }) => {
  shown = hook(...at);
  return null;
};
function look(hook, ...at) {
  root ??= app.createRoot(document.createElement('div'), { onUncaughtError: error => void faults.push(error) });
  root.render(app.createElement(Page, { key: hook.name, hook, at }));
}

/** A quiz with one written question, and what Ash said on it. */
const quiz = (id, title, said) => [
  [
    'assessment',
    id,
    {
      ...{ title, kind: 'quiz', assigned: '2026-11-01', scoring: 'points', outOf: 2 },
      quiz: { tries: 1, counts: 'best', shows: 'answers', corrections: 'nothing' },
    },
  ],
  ['question', `${id}-q`, { work: id, kind: 'short', prompt: `Asked on ${title}`, points: 2, answer: {} }],
  [
    'try',
    `${id}-t`,
    {
      ...{ student: 'ash', work: id, place: 1, startedAt: SENT, sentAt: SENT, answers: { [`${id}-q`]: said } },
      asked: { questions: [`${id}-q`], choices: {} },
    },
  ],
];
const bulletin = (id, words) => ['bulletin', id, { kind: 'announcement', words, postedAt: SENT }];
const FIELDS = { grade: '8', gradingStyle: 'proficiency', studentPage: true };
const CLASSES = [
  {
    id: SCIENCE,
    fields: { ...FIELDS, name: 'Science 8' },
    things: [
      ...studentNamed('ash', 'Ash', 'Lake'),
      ...quiz('plates', 'Plate Quiz', 'Said on plates'),
      ...quiz('waves', 'Wave Quiz', 'Said on waves'),
      bulletin('b-science', 'For Science 8'),
    ],
  },
  { id: MATH, fields: { ...FIELDS, name: 'Math 9' }, things: [...studentNamed('bo', 'Bo', 'Ray'), bulletin('b-math', 'For Math 9')] }, // prettier-ignore
];

/** Every test has classes of its own: what one brought is still here in the next. */
const classes = n => CLASSES.map(each => ({ ...each, id: `${each.id}-${n}`, things: each.things.map(([thing, id, put]) => [thing, `${id}`, put]) })); // prettier-ignore
/** Everything the page has to show, in words. */
const page = () => JSON.stringify(shown);
const isUp = has => vi.waitFor(() => expect(page()).toContain(has));

it('a class’s bulletins that come late are not on the page of the class picked since', async () => {
  const [science, math] = classes(1);
  let land;
  const { server, started } = await startLive([science, math], late => (land = late.hold(science.id)));
  // The first class is on its way, and the teacher doesn't wait for it.
  look(app.useBulletins, science.id);
  await vi.waitFor(() => expect(server.asked).toContain(science.id));
  const picked = app.openClass(math.id);
  look(app.useBulletins, math.id);
  expect(shown.state).toBe('coming');
  land();
  await vi.waitFor(() => expect(app.readClassState(science.id)).toBe('here'));
  expect(page()).not.toContain('For Science 8');
  await picked;
  await started;
  await isUp('For Math 9');
  expect(page()).not.toContain('For Science 8');
  expect(app.openClassId()).toBe(math.id);
});
it('a quiz’s answers that come late are not under the next quiz, nor under one asked for in another class', async () => {
  const [science, math] = classes(2);
  const { server, started } = await startLive([science, math]);
  await started;
  await app.openClass(math.id);
  await app.openClass(science.id);
  // Made and sent on another device since this one last heard.
  server.bring(science.id, quiz('tides', 'Tide Quiz', 'Said on tides'));
  const land = server.hold(science.id);

  look(app.useQuiz, science.id, 'tides');
  await vi.waitFor(() => expect(shown).toMatchObject({ quiz: null, came: null }));
  look(app.useQuiz, science.id, 'waves');
  await isUp('Said on waves');
  land();
  await vi.waitFor(() => expect(app.readAssessment(science.id, 'tides')).not.toBeNull());
  await vi.waitFor(() => expect(shown.came).toBe('here'));
  expect(page()).toContain('Said on waves');
  expect(page()).not.toContain('Said on tides');

  look(app.useQuiz, math.id, 'waves');
  await vi.waitFor(() => expect(shown).toMatchObject({ quiz: null, came: 'not in class' }));
  expect(page()).not.toContain('Said on');

  // They were only late: the quiz's own page has them.
  look(app.useQuiz, science.id, 'tides');
  await isUp('Said on tides');
});
