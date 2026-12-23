// The door (data-api/, docs/data-api.md) in a real browser, through the real Supabase library: open a class, enter a mark,
// and see it saved, using nothing else. tests/door.test.js has the rest of what the door promises.
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { syntheticClass } from '../tests/eval-fixture.js';

const TEACHER = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 'teacher@example.ca' };
const SERVER = 'https://e2e-test.supabase.co';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

let door;
test.beforeAll(() => {
  door = execFileSync('node', ['scripts/build-door-pack.mjs', '--browser'], { maxBuffer: 64 * 1024 * 1024 });
});

/* A page with the library, the door and a teacher signed in, and a server that answers for one class. Gives the saves
   the server was sent. */
async function openPage(page) {
  const bundle = syntheticClass();
  const answers = {
    bootstrap_teacher: TEACHER,
    list_teacher_courses: [bundle.gradebook.course],
    get_class_bundle: bundle,
  };
  const saves = [];
  await page.routeWebSocket(/e2e-test\.supabase\.co/, () => {});
  await page.route(SERVER + '/**', route => {
    const name = new URL(route.request().url()).pathname.replace('/rest/v1/rpc/', '');
    if (name === 'upsert_tag_score' && route.request().method() === 'POST') saves.push(route.request().postDataJSON());
    return route.fulfill({ json: answers[name] ?? null, headers: CORS });
  });
  await page.route('**/door-files/door.js', route =>
    route.fulfill({ body: door, contentType: 'text/javascript; charset=utf-8' }),
  );
  await page.route('**/door-files/', route =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><title>Door</title><script src="/vendor/supabase.min.js"></script><script src="door.js"></script>`,
    }),
  );
  await page.addInitScript(
    ([server, user]) => {
      window.__ENV = { SUPABASE_URL: server, SUPABASE_KEY: 'key' };
      const session = {
        access_token: 'token',
        refresh_token: 'refresh',
        token_type: 'bearer',
        expires_in: 36000,
        user,
      };
      session.expires_at = Math.floor(Date.now() / 1000) + 36000;
      localStorage.setItem('sb-e2e-test-auth-token', JSON.stringify(session));
    },
    [SERVER, TEACHER],
  );
  await page.goto('/door-files/');
  return saves;
}

test('a mark entered through the door is saved, and is there after a reload', async ({ page }) => {
  const saves = await openPage(page);
  const entered = await page.evaluate(async () => {
    const d = window.FullVisionDoor;
    const classId = await d.openFullVision();
    const piece = d.readAssessments(classId)[0];
    const cell = { classId, studentId: d.readStudents(classId, 'lastName')[0].id, assessmentId: piece.id };
    const rowId = piece.rows[0].id;
    const saved = new Promise(done => d.onChange(() => d.readSaving().state === 'saved' && saves() && done(true)));
    const saves = () => d.readMark(cell).levels[rowId].level === 2;
    const answer = d.setLevel(cell, rowId, { level: 2, plusMinus: 1 });
    const during = d.readSaving().state;
    return { cell, rowId, answer, during, told: await saved };
  });
  expect(entered).toMatchObject({ answer: { saved: true }, during: 'saving', told: true });
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ p_enrollment_id: entered.cell.studentId, p_tag_id: entered.rowId, p_value: 2 });

  // With the server gone, the class opens from this device with the mark on it.
  await page.route(SERVER + '/**', route => route.abort());
  await page.reload();
  const kept = await page.evaluate(async ({ cell, rowId }) => {
    await window.FullVisionDoor.openFullVision(Promise.resolve());
    return window.FullVisionDoor.readMark(cell).levels[rowId];
  }, entered);
  expect(kept).toEqual({ level: 2, plusMinus: 1 });
});
