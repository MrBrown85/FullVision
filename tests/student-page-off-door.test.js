/**
 * Who can see what: Class Settings' Student Page tab, for a class whose page is off, only reads. Whatever the class holds for
 * Return Grades, opening it changes nothing, asks for no cards, and offers none of what students see. On the live layer. The
 * old app's was tests/cm-student-page-return-grades.test.js.
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { boxFor, draw, takeAway, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/classDetails.ts')),
    ...(await import('../features/class-settings/web/StudentPageTab.tsx')),
    ...(await import('../data-api/sending.ts')),
  };
});
afterEach(takeAway);

const level = { part: 'level', competency: 'plan', put: { level: 3, sign: 0 } };

it.each([
  ['no choice', {}],
  ['When I Return Them', { returns: 'on_return' }],
  ['As Soon As I Save', { returns: 'on_save' }],
])(
  'a class with its page off and %s: the tab has the one switch, and opening it changes nothing',
  async (what, holds) => {
    const id = `off-${Object.values(holds)[0] ?? 'none'}`;
    const { server, started } = await startLive([
      {
        id,
        fields: { name: 'Science 8', grade: '8', studentPage: false, ...holds },
        things: [
          ['competency', 'plan', { name: 'Planning' }],
          ...studentNamed('ash', 'Ash', 'Lake'),
          ['assessment', 'lab', { title: 'Lab', assigned: '2026-10-05', scoring: 'levels', competencies: ['plan'] }],
        ],
      },
    ]);
    await started;
    await server.elsewhere(id, [{ student: 'ash', work: 'lab', ...level }]);
    await app.sendNow(id);
    server.sent.length = 0;
    const before = await server.read(id);
    const ask = vi.spyOn(server, 'ask');

    const props = {
      site: 'https://fullvision.ca',
      ask: async () => true,
      say: () => undefined,
      onGuard: () => undefined,
    };
    await draw(app.createElement(app.StudentPageTab, { ...props, of: app.readClassDetails(id) }));
    expect(boxFor('Student Page').getAttribute('aria-checked')).toBe('false');
    expect(document.body.textContent).not.toMatch(/Return Grades|When I Return Them|Make and Print|Send Work/);
    // Anything it began by itself has had the time to go.
    await new Promise(done => setTimeout(done, 100));
    await app.sendNow(id);
    expect(server.sent).toEqual([]);
    expect(ask.mock.calls.map(([name]) => name).filter(name => name !== 'exchange')).toEqual([]);
    expect((await server.read(id)).returns).toEqual(before.returns);
  },
);
