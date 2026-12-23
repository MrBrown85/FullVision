import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* Comments pinned to passages of a student's writing, in the grader (Write Your Work, W6; teacher/writing-comments.ts,
   the artboard "Pinned Comments on Student Writing"), in Demo Mode with the build flag studentWriting on: Fatima's
   KMT lab report (shared/seed-data.js). Select words and press Comment; or press Comment on the bar with nothing
   selected and click a sentence; the card opens level with the words; From the Bank fills its field; Enter saves;
   a click lights a card and its words; Edit and Delete; the column only while there are comments; Return gives
   them. Nothing is asked of the server. */

const KMT = 'sci8a4';
const FATIMA = 'st8';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function demo(page) {
  const posts = [];
  page.on('request', r => {
    if (/\/rest\/v1\/|functions\/v1\//.test(r.url())) posts.push(r.url());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('fv-build-studentWriting', '1'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a4'));
  const cid = await page.evaluate(() => {
    const cid = getActiveCourse();
    // Holds grades until Return, so comments wait for it.
    setStudentPageSwitch(cid, true, 'on_return');
    // The sample's two comments on Fatima's report taken away: each test starts with none.
    localStorage.removeItem('gb-student-writing-' + cid);
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return cid;
  });
  return { cid, posts, errors };
}

async function openGrader(page) {
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + FATIMA + '"][data-aid="' + KMT + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-work-writing h1')).toBeVisible();
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
  await page.waitForTimeout(300);
  return dialog;
}

// Select the words of the writing from `from` to `to` (inclusive), as a drag would.
async function select(page, from, to) {
  await page.evaluate(
    ({ from, to }) => {
      const box = document.querySelector('#grader-overlay .grader-work-writing');
      const find = text => {
        const walk = document.createTreeWalker(box, 4);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          const i = t.data.indexOf(text);
          if (i >= 0) return [t, i];
        }
        throw new Error('not found: ' + text);
      };
      const [a, i] = find(from);
      const [b, j] = find(to);
      const r = document.createRange();
      r.setStart(a, i);
      r.setEnd(b, j + to.length);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    },
    { from, to },
  );
}

const stored = (page, cid) =>
  page.evaluate(
    cid => JSON.parse(localStorage.getItem('gb-student-writing-' + cid) || '{}')['demo-sub-st8-sci8a4'] || null,
    cid,
  );

test.use({ viewport: { width: 1366, height: 657 } });

test('select words, Comment, type, Enter: pinned, numbered, saved; a click lights card and words', async ({ page }) => {
  const { cid, posts, errors } = await demo(page);
  const dialog = await openGrader(page);
  const sheet = dialog.locator('.grader-work-sheet.is-writing');
  const before = await sheet.evaluate(s => s.getBoundingClientRect().width);
  // No comments: no column, the sheet at its whole fit.
  await expect(dialog.locator('.wc-col')).toHaveCount(0);
  await select(page, 'The temperature stayed at', 'even though the hot plate was on.');
  const float = dialog.locator('.wc-float [data-wc="float"]');
  await expect(float).toBeVisible();
  await expect(float).toHaveAccessibleName('Comment on These Words');
  await float.click();
  const field = dialog.locator('.wc-card.is-editing .wc-field');
  await expect(field).toBeFocused();
  // The column takes its room: the sheet narrows, the words keep their size.
  await expect.poll(() => sheet.evaluate(s => s.getBoundingClientRect().width)).toBeLessThan(before - 200);
  await expect(dialog.locator('.wc-mark').first()).toHaveClass(/is-lit/);
  await field.fill('The words are here.');
  await field.press('Enter');
  const card = dialog.locator('.wc-card[data-id]');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.wc-card-text')).toHaveText('The words are here.');
  await expect(card.locator('.wc-card-num')).toHaveText('1');
  await expect(dialog.locator('.wc-num')).toHaveText(['1']);
  const marked = await dialog.locator('.wc-mark').evaluateAll(ms => ms.map(m => m.textContent).join(''));
  expect(marked).toBe(
    'The temperature stayed at 0 °C the whole time the ice was melting, even though the hot plate was on.',
  );
  // Saved as Mark Up saves: the working list, waiting for Return in a class that holds grades.
  const kept = await stored(page, cid);
  expect(kept.rev).toBe(1);
  expect(kept.comments).toEqual([
    { id: expect.any(String), start: expect.any(Number), end: expect.any(Number), text: 'The words are here.' },
  ]);
  expect(kept.given_rev == null).toBe(true);
  // The card sits level with its words.
  const gap = await dialog.evaluate(d => {
    const m = d.querySelector('.wc-mark').getBoundingClientRect().top;
    const c = d.querySelector('.wc-card').getBoundingClientRect().top;
    return Math.abs(c - m);
  });
  expect(gap).toBeLessThan(16);
  // Just saved, the card and its words are lit, with Edit, Delete and Add to Bank on it; a click lets them go, and
  // another lights them again.
  await expect(card).toHaveClass(/is-lit/);
  await expect(dialog.locator('.wc-mark').first()).toHaveClass(/is-lit/);
  await card.click();
  await expect(card).not.toHaveClass(/is-lit/);
  await expect(dialog.locator('.wc-mark').first()).not.toHaveClass(/is-lit/);
  await dialog.locator('.wc-mark').first().click();
  await expect(card).toHaveClass(/is-lit/);
  await expect(card.getByRole('button', { name: 'Edit Comment 1' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Add to Bank' })).toBeVisible();
  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
});

test('Comment with nothing selected: the sentence under the pointer lights up, and a click pins to it; Escape and ✕ close', async ({
  page,
}) => {
  await demo(page);
  const dialog = await openGrader(page);
  const pick = dialog.locator('[data-wc="pick"]');
  await expect(pick).toHaveAccessibleName('Comment');
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  const words = dialog.locator('.grader-work-writing');
  const target = words.locator('p', { hasText: 'The energy was going' });
  await target.scrollIntoViewIfNeeded();
  // The pointer on the second sentence of the conclusion.
  const at = await target.evaluate(p => {
    const walk = document.createTreeWalker(p, 4);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const i = t.data.indexOf('The energy was going');
      if (i >= 0) {
        const r = document.createRange();
        r.setStart(t, i + 4);
        r.setEnd(t, i + 5);
        const b = r.getBoundingClientRect();
        return { x: b.left + 1, y: b.top + b.height / 2 };
      }
    }
  });
  await page.mouse.move(at.x, at.y);
  await expect(dialog.locator('.wc-hover').first()).toBeVisible();
  await page.mouse.click(at.x, at.y);
  await expect(dialog.locator('.wc-card.is-editing .wc-field')).toBeFocused();
  const marked = await dialog.locator('.wc-mark').evaluateAll(ms => ms.map(m => m.textContent).join(''));
  expect(marked).toBe(
    'The energy was going into breaking the attractions between the particles, not into making them move faster.',
  );
  // Escape closes the empty card, and nothing is kept.
  await page.keyboard.press('Escape');
  await expect(dialog.locator('.wc-card')).toHaveCount(0);
  await expect(dialog.locator('.wc-mark')).toHaveCount(0);
  await expect(dialog.locator('.wc-col')).toHaveCount(0);
  // ✕ closes too.
  await select(page, 'What happens to the temperature', 'melts and boils?');
  await dialog.locator('[data-wc="float"]').click();
  await dialog.locator('.wc-card.is-editing [data-wc="close"]').click();
  await expect(dialog.locator('.wc-card')).toHaveCount(0);
});

test('From the Bank fills the field to edit, most used first; Edit and Delete; Return gives the comments', async ({
  page,
}) => {
  const { cid } = await demo(page);
  const dialog = await openGrader(page);
  await select(page, 'What happens to the temperature', 'melts and boils?');
  await dialog.locator('[data-wc="float"]').click();
  await dialog.locator('[data-wc="bank"]').click();
  const items = dialog.locator('.wc-bank-item');
  await expect(items.first()).toBeVisible();
  const bankText = 'Your question was testable and you kept the other variables the same.';
  await dialog.locator('.wc-bank-item', { hasText: bankText }).click();
  const field = dialog.locator('.wc-card.is-editing .wc-field');
  await expect(field).toHaveValue(bankText);
  await expect(field).toBeFocused();
  await field.press('Enter');
  await expect(dialog.locator('.wc-card[data-id] .wc-card-text')).toHaveText(bankText);
  // In the bank already: no Add to Bank on it (just saved, it is lit).
  await expect(dialog.locator('.wc-card[data-id]')).toHaveClass(/is-lit/);
  await expect(dialog.locator('[data-wc="addbank"]')).toHaveCount(0);
  // Edit: the field holds it; a change saved.
  await dialog.getByRole('button', { name: 'Edit Comment 1' }).click();
  await dialog.locator('.wc-field').fill(bankText + ' Well done.');
  await dialog.locator('[data-wc="save"]').click();
  await expect(dialog.locator('.wc-card-text')).toHaveText(bankText + ' Well done.');
  expect((await stored(page, cid)).rev).toBe(2);
  // Return gives it: the student's copy is the working list.
  expect(await page.evaluate(cid => studentMarkupWaiting(cid, 'st8', 'sci8a4'), cid)).toBe(true);
  await page.evaluate(cid => returnWork(cid, 'sci8a4', ['st8']), cid);
  const given = await stored(page, cid);
  expect(given.given).toEqual(given.comments);
  expect(await page.evaluate(cid => studentMarkupWaiting(cid, 'st8', 'sci8a4'), cid)).toBe(false);
  // Delete: gone, and the column with it.
  await expect(dialog.locator('.wc-card[data-id]')).toHaveClass(/is-lit/);
  await dialog.getByRole('button', { name: 'Delete Comment 1' }).click();
  await expect(dialog.locator('.wc-card')).toHaveCount(0);
  await expect(dialog.locator('.wc-col')).toHaveCount(0);
});

test('a group’s writing and kept file show on every member’s Grader, and a comment is saved on the writer’s own', async ({
  page,
}) => {
  const { cid, errors } = await demo(page);
  // Fatima's report, a second report from st11 and st12's older Word file, in one group with st10, who sent nothing.
  await page.evaluate(cid => {
    const work = getCourseSubmissions(cid);
    const fatima = work.submissions.find(s => s.id === 'demo-sub-st8-sci8a4');
    const kept = { ...fatima, id: 'kept-st12', enrollment_id: 'st12', writing: null, kept: { kind: 'doc', bytes: 9 } };
    work.submissions = work.submissions.filter(
      s => s.assessment_id !== 'sci8a4' || !['st10', 'st11', 'st12'].includes(s.enrollment_id),
    );
    work.submissions.push(kept, { ...fatima, id: 'second-st11', enrollment_id: 'st11' });
    work.assessments.find(a => a.id === 'sci8a4').group_work = 'group';
    saveDemoStudentWork(cid, work);
    const list = getAssessments(cid);
    Object.assign(
      list.find(a => a.id === 'sci8a4'),
      { collaboration: 'group', groups: [['st8', 'st10', 'st11', 'st12']] },
    );
    saveAssessments(cid, list);
  }, cid);
  await page.evaluate(() => PageAssignments.openGrader(getActiveCourse(), 'sci8a4', 'st10'));
  const dialog = page.locator('#grader-overlay .grader-dialog');
  const writing = dialog.locator('.grader-work-writing');
  await expect(writing.locator('h1')).toHaveCount(2);
  await expect(dialog.locator('[data-kept-sub="kept-st12"]')).toHaveText('Download the Word File');
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute(
    'title',
    /for the group.* · Writing · Older Word File$/,
  );
  await expect(dialog.getByText('Handed in on paper')).toHaveCount(0);
  // Opened from st10, a comment is saved on Fatima's own submission.
  await dialog.locator('[data-wc="pick"]').click();
  await writing.first().locator('h1').click();
  await dialog.locator('.wc-field').fill('Clear title.');
  await dialog.locator('.wc-field').press('Enter');
  await expect(writing.first().locator('.wc-num')).toHaveText('1');
  expect((await stored(page, cid)).comments.map(c => c.text)).toEqual(['Clear title.']);
  expect(errors).toEqual([]);
});

test('a half-typed comment is kept: another student, an earlier comment’s save, a second comment begun', async ({
  page,
}) => {
  await demo(page);
  const dialog = await openGrader(page);
  const field = dialog.locator('.wc-field');
  const cards = dialog.locator('.wc-card[data-id] .wc-card-text');
  const comment = async (from, to) => {
    await select(page, from, to);
    await dialog.locator('[data-wc="pick"]').click();
    await expect(field).toBeFocused();
  };
  // The first comment's save answers while the second is being typed: the words, the caret and the keys stay.
  await page.evaluate(() => {
    const save = window.saveWritingComments;
    window.saveWritingComments = (...args) =>
      save(...args).then(res => new Promise(done => (window.answerSave = () => done(res))));
  });
  await comment('What happens to the temperature', 'melts and boils?');
  await field.fill('First.');
  await field.press('Enter');
  await comment('The temperature stayed at', 'even though the hot plate was on.');
  await field.pressSequentially('Half ped');
  for (let i = 0; i < 3; i++) await field.press('ArrowLeft');
  await page.evaluate(() => window.answerSave());
  await page.waitForTimeout(100);
  await page.keyboard.type('ty');
  await expect(field).toHaveValue('Half typed');
  // To another student and back.
  await dialog.locator('[data-grader="next"]').click();
  await expect(field).toHaveCount(0);
  await dialog.locator('[data-grader="prev"]').click();
  await expect(field).toHaveValue('Half typed');
  await expect(cards).toHaveText(['First.']);
  // A comment begun on other words saves it, as Comment does.
  await comment('The energy was going into', 'not into making them move faster.');
  await expect(field).toHaveValue('');
  await expect(cards).toHaveText(['First.', 'Half typed']);
});

test('Escape on another student closes the Grader and keeps the half-typed comment', async ({ page }) => {
  await demo(page);
  const dialog = await openGrader(page);
  await select(page, 'What happens to the temperature', 'melts and boils?');
  await dialog.locator('[data-wc="pick"]').click();
  await dialog.locator('.wc-field').fill('Half typed');
  await dialog.locator('[data-grader="next"]').click();
  await expect(dialog.locator('.grader-work-writing')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await openGrader(page);
  await expect(dialog.locator('.wc-field')).toHaveValue('Half typed');
});

test('two members’ writing: each named, each with its own comments, and a half-typed one kept on both', async ({
  page,
}) => {
  const { cid, errors } = await demo(page);
  // st11 is listed first in the group; only Fatima has sent hers.
  await page.evaluate(cid => {
    const work = getCourseSubmissions(cid);
    work.submissions = work.submissions.filter(s => s.assessment_id !== 'sci8a4' || s.enrollment_id !== 'st11');
    work.assessments.find(a => a.id === 'sci8a4').group_work = 'group';
    saveDemoStudentWork(cid, work);
    const list = getAssessments(cid);
    const piece = list.find(a => a.id === 'sci8a4');
    Object.assign(piece, { collaboration: 'pair', pairs: [['st11', 'st8']] });
    saveAssessments(cid, list);
  }, cid);
  const open = () => page.evaluate(cid => PageAssignments.openGrader(cid, 'sci8a4', 'st11'), cid);
  const dialog = page.locator('#grader-overlay .grader-dialog');
  const sheets = dialog.locator('.grader-work-sheet.is-writing');
  const comment = async (sheet, words) => {
    await dialog.locator('[data-wc="pick"]').click();
    await sheet.locator('h1').click();
    await dialog.locator('.wc-field:focus').fill(words);
  };
  await open();
  await expect(sheets).toHaveAccessibleName('Writing');
  await comment(sheets, 'Clear title.');
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.wc-card-text')).toHaveText('Clear title.');
  // Then st11 sends: that writing comes first, and Fatima's still has its comment.
  await page.evaluate(cid => {
    PageAssignments.closeGrader();
    const work = getCourseSubmissions(cid);
    const fatima = work.submissions.find(s => s.id === 'demo-sub-st8-sci8a4');
    work.submissions.push({ ...fatima, id: 'second-st11', enrollment_id: 'st11' });
    saveDemoStudentWork(cid, work);
  }, cid);
  await open();
  await expect(sheets).toHaveCount(2);
  await expect(dialog.locator('.wc-card-text')).toHaveText('Clear title.');
  const [first, fatimas] = [sheets.first(), sheets.last()];
  const names = await page.evaluate(
    cid => ['st11', 'st8'].map(id => displayNameWithLast(getStudents(cid).find(s => s.id === id)) + '’s Writing'),
    cid,
  );
  await expect(sheets.locator('.grader-writing-by')).toHaveText(names);
  await expect(first.locator('.wc-card')).toHaveCount(0);
  await expect(fatimas.locator('.wc-card-text')).toHaveText('Clear title.');
  // A comment half typed on each: the other's stays, there and after another student.
  await comment(first, 'On the first');
  await comment(fatimas, 'On Fatima’s');
  await expect(first.locator('.wc-field')).toHaveValue('On the first');
  await dialog.locator('[data-grader="next"]').click();
  await expect(sheets).toHaveCount(0);
  await dialog.locator('[data-grader="prev"]').click();
  await expect(first.locator('.wc-field')).toHaveValue('On the first');
  await expect(fatimas.locator('.wc-field')).toHaveValue('On Fatima’s');
  // Each is saved on its writer's own.
  await first.locator('.wc-field').press('Enter');
  await fatimas.locator('.wc-field').press('Enter');
  const saved = await page.evaluate(cid => JSON.parse(localStorage.getItem('gb-student-writing-' + cid)), cid);
  const words = id => saved[id].comments.map(c => c.text).sort();
  expect(words('second-st11')).toEqual(['On the first']);
  expect(words('demo-sub-st8-sci8a4')).toEqual(['Clear title.', 'On Fatima’s']);
  expect(errors).toEqual([]);
});

for (const [size, viewport] of [
  ['a Dell', { width: 1366, height: 657 }],
  ['an iPad', { width: 1024, height: 768 }],
]) {
  for (const wide of [false, true]) {
    test(`the column and its cards fit on ${size}${wide ? ' in a wide font' : ''}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await demo(page);
      if (wide) await page.addStyleTag({ content: WIDE });
      const dialog = await openGrader(page);
      await select(page, 'The temperature stayed at', 'even though the hot plate was on.');
      await dialog.locator('[data-wc="float"]').click();
      await dialog.locator('[data-wc="bank"]').click();
      const fit = await dialog.evaluate(d => {
        const pane = d.querySelector('.grader-work-scroll').getBoundingClientRect();
        const card = d.querySelector('.wc-card').getBoundingClientRect();
        const row = d.querySelector('.wc-row');
        const btns = [...row.children].every(b => b.getBoundingClientRect().height <= 40);
        return { inPane: card.right <= pane.right + 1, oneLine: btns };
      });
      expect(fit).toEqual({ inPane: true, oneLine: true });
    });
  }
}

test('under a 4× slower CPU, a quick comment lands on its words and its card beside them', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'the slowdown is Chromium’s (CDP)');
  await demo(page);
  const dialog = await openGrader(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await select(page, 'The temperature stayed at', 'even though the hot plate was on.');
  await dialog.locator('[data-wc="float"]').click();
  await dialog.locator('.wc-field').pressSequentially('Quick one', { delay: 10 });
  await dialog.locator('.wc-field').press('Enter');
  await expect(dialog.locator('.wc-card-text')).toHaveText('Quick one');
  await page.waitForTimeout(600);
  const gap = await dialog.evaluate(d => {
    const m = d.querySelector('.wc-mark').getBoundingClientRect().top;
    const c = d.querySelector('.wc-card').getBoundingClientRect().top;
    return Math.abs(c - m);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(gap).toBeLessThan(16);
});
