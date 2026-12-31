// Who can see what: signing out with a grade on its way back, which could still be undone. It is taken back first, so it is
// sent with everything else (data-api/account.ts; docs/plans/settings-parity.md, B7).
import './setup.js';
import { expect, it, vi } from 'vitest';
import { signOut } from '../data-api/account.ts';
import { openFullVision } from '../data-api/open.ts';
import { returnGrades, takeBackSoon } from '../data-api/returns.ts';
import { setPoints } from '../data-api/marks.ts';
import { sendNow } from '../data-api/sending.ts';
import { standFor } from '../data-api/session.ts';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({
  browserStore: async () => memoryStore('dev'),
  forgetAccount: async () => undefined,
  forgetClasses: async () => undefined,
}));

const things = [
  { thing: 'class', id: 'art', fields: { name: 'Art', studentPage: true, returns: 'on_return' } },
  { thing: 'person', id: 'p1', fields: { firstName: 'Ana', lastName: 'Made' } },
  { thing: 'student', id: 's1', fields: { person: 'p1', position: 0 } },
  { thing: 'assessment', id: 'a1', fields: { title: 'Essay', scoring: 'points', outOf: 10, assigned: '2026-10-01' } },
];

it('takes the grade back before it leaves', async () => {
  vi.stubGlobal('indexedDB', createFakeIndexedDB().indexedDB);
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => ['art'],
    classOf: id => (id === 'art' ? { things } : id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  const read = async () => {
    const all = await answers.exchange({ device: 'other', classId: 'art', since: 0, changes: [] });
    return all.returns.find(({ student, work }) => student === 's1' && work === 'a1');
  };
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
  let hadWhenItLeft = 'never left';
  vi.stubGlobal('signOut', async () => void (hadWhenItLeft = (await read())?.given ?? null));
  await openFullVision();
  setPoints({ classId: 'art', assessmentId: 'a1', studentId: 's1' }, 7);
  returnGrades('art', 'a1', ['s1']);
  await sendNow();
  expect((await read())?.given).toBeTruthy();

  takeBackSoon('art', 'a1', 's1');
  expect((await read())?.given).toBeTruthy(); // it can still be undone
  expect(await signOut(false)).toBeNull();
  expect(hadWhenItLeft).toBeNull();
});
