// The rebuilt Dashboard's row under the cards (features/dashboard/web/MiddleRow.tsx), signed in on a stand-in server: the
// Inbox, Bulletins and Competencies. Each test names the lines of docs/plans/dashboard-parity.md it holds.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { NEW_APP } from './new-app.js';
import { ALICE, CID, id, server, workSeed } from './work-stand-in.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const PHOTO = 'assets/sample-work/cell-lab-cece-1.jpg';
const inbox = page => page.getByRole('region', { name: 'Inbox' });
const bulletins = page => page.getByRole('region', { name: 'Bulletins' });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const flags = page => page.getByRole('button', { name: /^(Flag|Unflag).*: / });
const inDays = days => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const NOTE = {
  id: '00000000-0000-4000-8000-00000000c001',
  kind: 'announcement',
  body: 'Bring a calculator tomorrow.',
  ...{ seen: 1, can_see: 2, posted_at: '2026-12-01T18:00:00Z', created_at: '2026-12-01T18:00:00Z' },
};
const QUESTION = {
  ...{ id: id(9001), assessment_id: id(1000), enrollment_id: ALICE, makes_sense: 'not_sure' },
  ...{ question: 'What is a phase change?', sent_at: '2026-11-20T18:00:00Z', sense_now: null, answer: null },
};

/** The page on four assessments, with this work in and these questions asked. `stopped`: those that take no work after
    their due date. */
async function open(page, { submissions = [], questions = [], stopped = [], change = seed => seed } = {}) {
  await server(page, change({ ...workSeed(4), submissions }), 0);
  await page.addInitScript(
    ([questions, note, stopped]) => {
      window.__bulletins = { bulletins: [note], can_see: 2, no_card: 0, paused: 0, page_on: true, more: false };
      window.__asks = [];
      window.__flags = [];
      const onPaper = []; // kept, as the server keeps them, for every later read
      const ask = window._supabase.rpc;
      window._supabase.rpc = async (name, params) => {
        window.__asks.push(name);
        if (name === 'update_enrollment') window.__flags.push(params.p_patch.is_flagged);
        if (name === 'list_course_feedback')
          return { data: { course: { reflect_on_feedback: true }, markup: [], reflections: questions }, error: null };
        if (name === 'list_bulletins') return { data: structuredClone(window.__bulletins), error: null };
        if (name === 'mark_handed_in_paper') {
          const { p_assessment_id: assessment_id, p_enrollment_ids: ids } = params;
          const [sent_at, version] = [new Date().toISOString(), 1];
          const made = ids.map(enrollment_id => ({
            ...{ id: crypto.randomUUID(), assessment_id, enrollment_id, version, state: 'sent', sent_by: 'teacher' },
            ...{ on_paper: true, is_late: false, note: null, created_at: sent_at, sent_at, files: [] },
          }));
          onPaper.push(...made);
          return { data: { result: 'sent', marked: made.length, submissions: made }, error: null };
        }
        const answer = await ask(name, params);
        if (name !== 'list_course_submissions_since') return answer;
        answer.data.submissions = [...answer.data.submissions, ...onPaper];
        for (const at of JSON.parse(sessionStorage.getItem('e2e-stopped')) ?? stopped)
          answer.data.assessments[at].after_due = 'stop';
        return answer;
      };
    },
    [questions, NOTE, stopped],
  );
  await page.goto(NEW_APP + '/dashboard');
  await expect(inbox(page)).toBeVisible();
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await expect(bulletins(page)).toContainText(NOTE.body);
}
/** Whatever breaks on the page. */
let broke = [];
test.beforeEach(({ page }) => {
  broke = [];
  page.on('pageerror', error => broke.push(String(error)));
});
test.afterEach(() => expect(broke).toEqual([]));
const asksFor = (page, name) => page.evaluate(name => window.__asks.filter(each => each === name).length, name);

/** One step of a drag from the computer: these files, or a folder of them. False when the page left it to the browser. */
const drag = (onto, what, names, folder = '') =>
  onto.evaluate(
    (element, [what, names, folder, photo]) => {
      const bytes = Uint8Array.from(atob(photo), each => each.charCodeAt(0));
      const files = names.map(name => new File([bytes], name, { type: 'image/jpeg' }));
      const data = new DataTransfer();
      for (const file of files) data.items.add(file);
      const event = new DragEvent(what, { bubbles: true, cancelable: true, dataTransfer: data });
      if (folder) {
        const inside = files.map(file => ({ isFile: true, name: file.name, file: give => give(file) }));
        let isRead = false;
        const readEntries = give => (give(isRead ? [] : inside), (isRead = true));
        const entry = { isDirectory: true, name: folder, createReader: () => ({ readEntries }) };
        const items = [{ kind: 'file', webkitGetAsEntry: () => entry }];
        Object.defineProperty(data, 'items', { value: items });
        Object.defineProperty(event, 'dataTransfer', { value: data });
      }
      return !element.dispatchEvent(event);
    },
    [what, names, folder, readFileSync(PHOTO).toString('base64')],
  );
const addWorkFile = (page, student, file) =>
  page.locator('[data-student]').filter({ hasText: student }).getByText(file);

test('a picture that could not load is asked for again by itself at the next change (E10)', async ({ page }) => {
  await server(page, workSeed(1), 0);
  let isDown = true;
  let refused = 0;
  await page.route('https://e2e-test.supabase.co/storage/sign/**', route => {
    if (!isDown) return route.fallback();
    refused += 1;
    return route.fulfill({ status: 500, body: '' });
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect.poll(() => refused).toBeGreaterThan(1); // the small one, then the whole one
  await expect(inbox(page).locator('img')).toHaveCount(0);
  isDown = false;
  await flags(page).first().click();
  await expect(inbox(page).locator('img').first()).toBeVisible();
});

test('files held over Roll Call: where they go, or that nothing takes them, and never that when others do (N5 N6)', async ({
  page,
}) => {
  // Past its due date a piece takes work until the class says it stops there. Piece 4 has, with work in.
  const late = seed => {
    for (const each of seed.assessments) each.dueDate = '2026-11-10';
    return seed;
  };
  await open(page, { submissions: workSeed(4).submissions, change: late, stopped: [3] });
  await button(inbox(page), 'Roll Call').click();
  const cover = inbox(page).getByText(/^Drop to Add to|have nowhere to go|isn’t taking work/);
  const show = async title => {
    await inbox(page)
      .getByRole('button', { name: /^Assessment: / })
      .click();
    await page.getByRole('menuitemradio', { name: new RegExp(`^${title}`) }).click();
  };
  await show('Piece 2');
  expect(await drag(inbox(page), 'dragover', ['a.jpg'])).toBe(true);
  await expect(cover).toHaveText('Drop to Add to Piece 2');
  await page.mouse.move(5, 5);
  await expect(cover).toHaveCount(0);

  await show('Piece 4');
  expect(await drag(inbox(page), 'dragover', ['a.jpg'])).toBe(true);
  // Colin's list, Dec 24 2026, pick 12.
  await expect(cover).toHaveText('This assessment isn’t taking work. Pick one that is.');
  expect(await drag(inbox(page), 'drop', ['a.jpg'])).toBe(true); // refused, not opened by the browser
  await expect(page).toHaveURL(/dashboard/);

  await page.evaluate(() => sessionStorage.setItem('e2e-stopped', '[0,1,2,3]'));
  await page.reload();
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await drag(inbox(page), 'dragover', ['a.jpg']);
  await expect(cover).toHaveText('No assessment is taking work, so these files have nowhere to go.');
});

test('a folder dropped on Roll Call brings all its files, and nothing is saved before Add Work is pressed there (N8)', async ({
  page,
}) => {
  await open(page);
  await button(inbox(page), 'Roll Call').click();
  const names = ['Alice Anderson.jpg', 'Bob Baker.jpg'];
  await drag(inbox(page), 'dragover', names, 'Period 2');
  await drag(inbox(page), 'drop', names, 'Period 2');
  await expect(page).toHaveURL(/add-work\?/);
  await expect(addWorkFile(page, 'Anderson', names[0])).toBeVisible();
  await expect(addWorkFile(page, 'Baker', names[1])).toBeVisible();
  const saved = () =>
    page.evaluate(
      cid => [getCourseSubmissions(cid).submissions.length, window.__asks.filter(n => /^(add|save|create)_/.test(n))],
      CID,
    );
  expect(await saved()).toEqual([0, []]);
});

test('with only a question waiting, files are chosen for one of three, the next one due picked (M6 M7)', async ({
  page,
}) => {
  const due = seed => {
    seed.assessments[2].dueDate = inDays(3);
    seed.assessments[3].dueDate = inDays(9);
    return seed;
  };
  await open(page, { questions: [QUESTION], change: due });
  await expect(inbox(page)).toContainText('What is a phase change?');
  await expect(inbox(page).getByText('All Caught Up')).toBeVisible();
  const places = inbox(page).getByRole('group', { name: 'Add Work For' }).getByRole('radio');
  await expect(places).toHaveCount(3);
  await expect(inbox(page).getByRole('radio', { name: 'Piece 3' })).toBeChecked();
  await expect(inbox(page)).toContainText('Next taking work: Piece 3');
  for (const words of ['Choose a Folder…', 'Split a Scan…']) await expect(button(inbox(page), words)).toBeVisible();

  await inbox(page).getByRole('radio', { name: 'Piece 4' }).check();
  const chooser = page.waitForEvent('filechooser');
  await button(inbox(page), 'Choose Files…').click();
  await (await chooser).setFiles([{ name: 'Bob Baker.jpg', mimeType: 'image/jpeg', buffer: readFileSync(PHOTO) }]);
  await expect(page).toHaveURL(new RegExp(`add-work\\?.*assessment=${id(1003)}`));
  await expect(addWorkFile(page, 'Baker', 'Bob Baker.jpg')).toBeVisible();
});

test('Handed In on Paper from an open stack takes the name out of Not In and adds a page (G11)', async ({ page }) => {
  const [first] = workSeed(4).submissions;
  await open(page, { submissions: [first] });
  await inbox(page)
    .getByRole('button', { name: /^Piece 1, .*Open this stack\.$/ })
    .click();
  const pages = inbox(page).getByRole('button', { name: /Open in the grader\.$/ });
  await expect(pages).toHaveCount(1);
  await button(inbox(page), 'Bob Baker').click();
  await page.getByRole('menuitem', { name: 'Handed In on Paper' }).click();
  await expect(pages).toHaveCount(2);
  await expect(button(inbox(page), 'Bob Baker')).toHaveCount(0);
  // From the server's own list, with nothing left here to send.
  await expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued)).toBe(0);
  const kept = await page.evaluate(
    async ([cid, sid, aid]) => {
      await window.refreshStudentWork(cid, { force: true });
      return getStudentSubmission(cid, sid, aid)?.on_paper;
    },
    [CID, id(12), id(1000)],
  );
  expect(kept).toBe(true);
});

test('Cards or Grid goes to the account, and a flag is saved with one press (X2 Y9)', async ({ page }) => {
  await open(page);
  const flag = flags(page).first();
  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  const sent = () => page.evaluate(() => window.__flags);
  await expect.poll(sent).toEqual([true]);
  await flag.click();
  await expect.poll(sent).toEqual([true, false]);
  await button(page, 'Grid').click();
  const held = () => page.evaluate(() => sessionStorage.getItem('e2e-server-dashboard-prefs'));
  await expect.poll(held).toContain('"studentView":"grid"');
  // Another computer has only what the account holds.
  await page.evaluate(() =>
    Object.keys(localStorage)
      .filter(key => /pref|config|view/i.test(key))
      .forEach(key => localStorage.removeItem(key)),
  );
  await page.reload();
  await expect(page.getByRole('columnheader').first()).toBeVisible();
});
