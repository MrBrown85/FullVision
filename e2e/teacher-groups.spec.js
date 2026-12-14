import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

/* Work Together on the teacher's desktop (docs/plans/audio-submissions-plan.md, G3; artboards 58, 71, 73): Change
   Groups from the assignment card's ⋯ menu, Groups Asking from the card's "3 Groups Asking" and the Dashboard
   Inbox's card. Demo Mode, Science 8's Light Refraction Lab, with three groups asking. */

test.use({ viewport: { width: 1440, height: 900 } });

const AID = 'sci8a21';
const ON = () => localStorage.setItem('fv-build-workTogether', '1');
const OFF = () => localStorage.setItem('fv-build-workTogether', '0');

async function setUp(page, { flag = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(flag ? ON : OFF);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0, null, { timeout: 15000 });
  return errors;
}

async function openCard(page) {
  await page.goto('/assignments?course=sci8');
  const card = page.locator(`#ac-${AID}`);
  // Not in the middle of the header, where the card's own button sits.
  await card
    .locator('[data-action="toggleAssess"]')
    .first()
    .click({ position: { x: 24, y: 8 } });
  await expect(card).toHaveClass(/open/);
  return card;
}

async function openChange(page, card) {
  await card.locator('.assess-more-btn').click();
  await card.getByRole('menuitem', { name: 'Change Groups' }).click();
  const dlg = page.getByRole('dialog', { name: 'Change Groups' });
  await expect(dlg).toBeVisible();
  return dlg;
}

// Drag events dispatched straight to the elements, as the other drag specs do (a mouse drag can miss while the dialog settles).
async function drag(page, sid, drop) {
  const dt = await page.evaluateHandle(() => new DataTransfer());
  await page.locator(`#team-change [data-team-sid="${sid}"]`).dispatchEvent('dragstart', { dataTransfer: dt });
  const target = page.locator(`#team-change [data-team-drop="${drop}"]`);
  await target.dispatchEvent('dragover', { dataTransfer: dt });
  await target.dispatchEvent('drop', { dataTransfer: dt });
}

const groupsOf = page => page.evaluate(id => getAssessments('sci8').find(a => a.id === id).groups, AID);

test('flag off: no menu item, no card button, no Inbox card', async ({ page }) => {
  const errors = await setUp(page, { flag: false });
  const card = await openCard(page);
  await card.locator('.assess-more-btn').click();
  await expect(card.getByRole('menuitem', { name: 'Change Groups' })).toHaveCount(0);
  await expect(page.locator('.team-ask-btn')).toHaveCount(0);
  await page.goto('/dashboard');
  await expect(page.locator('.tt-ask-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Groups Asking: OK one, say no to one, OK All; the card button goes', async ({ page }) => {
  const errors = await setUp(page);
  const card = await openCard(page);
  const btn = card.getByRole('button', { name: '3 Groups Asking' });
  await expect(btn).toBeVisible();
  await btn.click();
  const dlg = page.getByRole('dialog', { name: '3 Groups Asking to Work Together' });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.team-ask-row')).toHaveCount(3);
  // The button does not also close the card it sits in.
  await expect(card).toHaveClass(/open/);
  await expect(dlg.locator('.team-ask-row').first()).toContainText('Priya');
  await expect(dlg.locator('.team-ask-note').first()).toContainText(/^Asked \w{3} \d{1,2}:\d{2} · /);
  await dlg.locator('.team-ask-row').first().getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '2 Groups Asking to Work Together' })).toBeVisible();
  const second = page.locator('.team-ask-row').first();
  await expect(second).toContainText('Noor');
  await second.getByRole('button', { name: 'Say No' }).click();
  await expect(page.getByRole('dialog', { name: '1 Group Asking to Work Together' })).toBeVisible();
  // The group that was told no is off the piece's groups; the OK'd one is on.
  const kept = (await groupsOf(page)).map(g => g.join());
  expect(kept).toContain('st9,st10,st4');
  expect(kept).not.toContain('st2,st3');
  await page.getByRole('button', { name: 'OK', exact: true }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.team-ask-btn')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('OK All closes the list and the card button and the Inbox card go', async ({ page }) => {
  const errors = await setUp(page);
  await page.goto('/dashboard');
  const inbox = page.locator('.tt-ask-card');
  await expect(inbox).toHaveCount(1);
  await expect(inbox).toContainText('Asking to Work Together');
  await expect(inbox.getByRole('button', { name: 'See 3 Groups' })).toBeVisible();
  await inbox.getByRole('button', { name: 'See 3 Groups' }).click();
  await page.getByRole('button', { name: 'OK All 3' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.tt-ask-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Change Groups: move by drag and by menu, a graded student cannot move, Save', async ({ page }) => {
  const errors = await setUp(page);
  // One student of the first group has been graded.
  await page.evaluate(aid => {
    const sc = getScores('sci8');
    sc.st4 = (sc.st4 || [])
      .filter(e => e.assessmentId !== aid)
      .concat([{ assessmentId: aid, score: 3, type: 'summative' }]);
    saveScores('sci8', sc);
  }, AID);
  const card = await openCard(page);
  const dlg = await openChange(page, card);
  await expect(dlg.getByText('Made by Students')).toHaveCount(3);
  // The first group is graded together, so none of its three students can move.
  for (const sid of ['st9', 'st10', 'st4']) {
    const row = dlg.locator(`[data-team-sid="${sid}"]`);
    await expect(row).toContainText('Graded');
    await expect(row).not.toHaveAttribute('draggable', 'true');
    await expect(row.getByRole('button', { name: /Move/ })).toHaveCount(0);
  }
  // By drag: a student out of the five-student group.
  await drag(page, 'st7', 'none');
  await expect(dlg.locator('[data-team-drop="none"] [data-team-sid="st7"]')).toBeVisible();
  // By menu: Sam out of Noor's pair, into a new group.
  await dlg.locator('[data-team-sid="st3"]').getByRole('button', { name: /Move/ }).click();
  await page.getByRole('menuitem', { name: 'New Group' }).click();
  await expect(dlg.locator('[data-team-sid="st3"]')).toBeVisible();
  await dlg.getByRole('button', { name: 'Save Groups' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const groups = (await groupsOf(page)).map(g => g.join());
  // The graded group stays as it was; the two students moved are out of their groups.
  expect(groups).toContain('st9,st10,st4');
  expect(groups.join(' ')).not.toContain('st7');
  expect(groups.join(' ')).not.toContain('st3');
  expect(errors).toEqual([]);
});

test('Change Groups: Cancel changes nothing; Change on a group asking opens it', async ({ page }) => {
  const errors = await setUp(page);
  const before = await page.evaluate(id => getAssessments('sci8').find(a => a.id === id).groups, AID);
  const card = await openCard(page);
  const dlg = await openChange(page, card);
  await drag(page, 'st2', 'none');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  expect(await groupsOf(page)).toEqual(before);
  await card.getByRole('button', { name: '3 Groups Asking' }).click();
  await page.locator('.team-ask-row').nth(1).getByRole('button', { name: 'Change' }).click();
  const change = page.getByRole('dialog', { name: 'Change Groups' });
  await expect(change.locator('.team-col.is-focus')).toContainText('Noor');
  await change.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog', { name: '3 Groups Asking to Work Together' })).toBeVisible();
  expect(errors).toEqual([]);
});

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

// Both dialogs fit the window they open in, in the page's own font and in the wide stand-in: inside the
// window, the foot's buttons in reach, and no word spilling out of its box.
for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    test(`dialogs fit at ${w} x ${h}${wide ? ' in the wide font' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const errors = await setUp(page);
      const card = await openCard(page);
      if (wide) await page.addStyleTag({ content: WIDE });
      const check = async name => {
        const dlg = page.getByRole('dialog', { name });
        await expect(dlg).toBeVisible();
        const bad = await page.evaluate(() => {
          const box = document.querySelector('.team-dialog').getBoundingClientRect();
          const out = [];
          if (box.top < 0 || box.left < 0 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1)
            out.push('outside');
          document.querySelectorAll('.team-dialog button, .team-member-name, .team-title').forEach(el => {
            if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'hidden')
              out.push(el.textContent);
          });
          document.querySelectorAll('.team-foot button').forEach(b => {
            const r = b.getBoundingClientRect();
            if (r.bottom > innerHeight || r.right > innerWidth) out.push('foot ' + b.textContent);
          });
          return out;
        });
        expect(bad).toEqual([]);
      };
      await card.getByRole('button', { name: '3 Groups Asking' }).click();
      await check('3 Groups Asking to Work Together');
      await page.getByRole('button', { name: 'Later' }).click();
      await openChange(page, card);
      await check('Change Groups');
      expect(errors).toEqual([]);
    });
  }
}

// Work Together is never offered on a quiz (Colin's ruling): a quiz is the piece with a quiz saved on it.
test('a quiz has no Change Groups and no Groups Asking', async ({ page }) => {
  const errors = await setUp(page);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  await page.evaluate(aid => {
    const real = window.getQuiz;
    window.getQuiz = (cid, id) =>
      id === aid ? { quiz: { assessment_id: id }, questions: [], archived: [] } : real(cid, id);
    PageAssignments.render();
  }, AID);
  const card = page.locator(`#ac-${AID}`);
  await expect(card).toBeVisible();
  await expect(page.locator('.team-ask-btn')).toHaveCount(0);
  await card.locator('.assess-more-btn').click({ force: true });
  await expect(card.getByRole('menuitem', { name: 'Change Groups' })).toHaveCount(0);
  await page.evaluate(aid => {
    window.getQuiz = (cid, id) => (id === aid ? { quiz: { assessment_id: id }, questions: [], archived: [] } : null);
  }, AID);
  expect(await page.evaluate(aid => TeamTeacherModel.isQuiz('sci8', aid), AID)).toBe(true);
  expect(await page.evaluate(aid => TeamHooks.inboxCards('sci8'), AID)).toBe('');
  expect(errors).toEqual([]);
});

// Three groups waiting and nothing to grade: the Inbox still shows the card, and it goes once they are answered.
test('the Inbox card shows with nothing to grade', async ({ page }) => {
  // The sample class's questions need its student page; this one starts with it off, as the empty Inbox spec does.
  await demoStudentPageOff(page);
  const errors = await setUp(page);
  await page.goto('/dashboard');
  await page.locator('.dash-glance').waitFor();
  await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    const ids = getStudents(cid).map(s => s.id);
    getAssessments(cid).forEach(a =>
      GraderWork.workCounts(cid, a.id, ids).ids.tograde.forEach(sid =>
        Grader.setOverallComment(cid, sid, a.id, 'Seen.'),
      ),
    );
    getAssessments(cid).forEach(a => {
      const back = GraderWork.workCounts(cid, a.id, ids).ids.toreturn;
      if (back.length) Grader.returnGrades(cid, a.id, back);
    });
    PageDashboard.render();
  });
  const card = page.locator('.tt-ask-card');
  await expect(card).toBeVisible();
  await expect(page.locator('#dash-inbox')).not.toHaveClass(/is-quiet/);
  await expect(page.locator('.dash-inbox-caught-up')).toHaveCount(0);
  await card.getByRole('button', { name: 'See 3 Groups' }).click();
  await page.getByRole('button', { name: 'OK All 3' }).click();
  await expect(page.locator('.tt-ask-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});
