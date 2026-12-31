/**
 * Who can see what: what the server sends late is never under the wrong name. The teacher has gone on to another class, or
 * another quiz or student, by the time the answer comes. On the new layer the live site runs on. The browser tests that held it run on
 * the old layer alone (e2e/new-quizzes.spec.js and e2e/new-bulletins.spec.js, "late"; e2e/new-grader-work-signed-in.spec.js, "after ›").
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
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/assessments.ts')),
    ...(await import('../features/bulletins/web/useBulletins.ts')),
    ...(await import('../features/quizzes/web/useQuiz.ts')),
    ...(await import('../features/grader/web/pictures.ts')),
    ...(await import('../features/grader/web/pane/Sheet.tsx')),
    ...(await import('../features/student/web/usePicture.ts')),
    ...(await import('../data-api/workPictures.ts')),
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

/** A photo a student handed in on the Plate Lab. */
const photo = student => [
  ['handin', `in-${student}`, { student, work: 'lab', isByStudent: true }],
  [
    'file',
    `photo-${student}`,
    {
      ...{ handin: `in-${student}`, kind: 'page', type: 'image/jpeg', bytes: 9, smallBytes: 3, width: 3, height: 4 },
      ...{ isByStudent: true, arrivedAt: SENT },
    },
  ],
];
const LAB = ['assessment', 'lab', { title: 'Plate Lab', assigned: '2026-11-01', takes: ['photo'], scoring: 'levels' }];
const cellOf = (classId, studentId) => ({ classId, studentId, assessmentId: 'lab' });

/** A class where Ash and Bo each have a photo in, and Ash's can be held back. A picture's address says whose it is. */
async function openPhotos(n) {
  const things = [LAB, ...studentNamed('ash', 'Ash', 'Lake'), ...studentNamed('bo', 'Bo', 'Ray'), ...photo('ash'), ...photo('bo')]; // prettier-ignore
  const { server, started } = await startLive([{ id: `photos-${n}`, fields: { ...FIELDS, sendWork: true }, things }]);
  await started;
  const whose = new WeakMap();
  let land;
  const held = new Promise(done => (land = done));
  server.get = async name => {
    if (name.includes('photo-ash')) await held;
    const picture = new Blob(['a picture']);
    whose.set(picture, name);
    return picture;
  };
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: blob => `blob:${whose.get(blob)}`, revokeObjectURL: () => {} })); // prettier-ignore
  return { classId: `photos-${n}`, land };
}
const srcs = () => [...document.querySelectorAll('img')].map(img => img.getAttribute('src'));

it('in the Grader, a picture that comes after the next student is opened is not under their name', async () => {
  const { classId, land } = await openPhotos(1);
  const pictures = app.makePictures();
  const place = document.body.appendChild(document.createElement('div'));
  root = app.createRoot(place);
  const show = student =>
    root.render(
      app.createElement(app.Sheet, {
        ...{ cell: cellOf(classId, student), page: { id: `photo-${student}`, name: 'Page 1 of 1' }, pictures },
        ...{ size: { sheet: {}, page: {} }, turn: 0, tile: null, onShape: () => undefined },
      }),
    );
  show('ash');
  await vi.waitFor(() => expect(document.querySelectorAll('figure')).toHaveLength(1));
  show('bo');
  await vi.waitFor(() => expect(srcs()).toEqual([`blob:${classId}/photo-bo`]));
  land();
  await vi.waitFor(() => expect(pictures.read(cellOf(classId, 'ash'), 'photo-ash', 'page').state).toBe('here'));
  expect(srcs()).toEqual([`blob:${classId}/photo-bo`]);
  // It was only late.
  show('ash');
  await vi.waitFor(() => expect(srcs()).toEqual([`blob:${classId}/photo-ash`]));
});

it('nor on a student’s page, nor on the phone', async () => {
  const { classId, land } = await openPhotos(2);
  look(app.usePicture, cellOf(classId, 'ash'), 'photo-ash', 'page');
  await vi.waitFor(() => expect(shown).toBeUndefined());
  const phone = app.holdPictures();
  const img = document.body.appendChild(document.createElement('img'));
  img.setAttribute('data-work-pic', '');
  img.setAttribute('data-work-which', 'page');
  const showOnPhone = student =>
    phone.show(document, classId, () => ({ cell: cellOf(classId, student), pageId: `photo-${student}` }));
  showOnPhone('ash');

  look(app.usePicture, cellOf(classId, 'bo'), 'photo-bo', 'page');
  showOnPhone('bo');
  await vi.waitFor(() => expect([shown, ...srcs()]).toEqual(Array(2).fill(`blob:${classId}/photo-bo`)));
  land();
  await app.askForPicture(cellOf(classId, 'ash'), 'photo-ash', 'page').asked;
  await new Promise(done => setTimeout(done, 20));
  expect([shown, ...srcs()]).toEqual(Array(2).fill(`blob:${classId}/photo-bo`));
});
