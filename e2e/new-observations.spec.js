// The rebuilt Observations page (features/observations/), what it lists and adding to it. Each test names the lines of
// docs/plans/observations-bulletins-parity.md it holds. The box itself is new-add-observation.spec.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP, NO_PAGE_OFFLINE } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const box = page => page.getByRole('dialog', { name: 'Add Observation' });
const note = page => box(page).getByRole('textbox', { name: 'Observation note' });
const days = page => page.getByRole('heading', { level: 2 });
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });

async function openBox(page) {
  await button(page, '+ Add Observation').click();
  await expect(note(page)).toBeFocused();
}

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Observations').click();
    await expect(cards(page).first()).toBeVisible();
  });

  /** The class's notes, in place of its own. Each is about the first student unless it says who. */
  async function openWith(page, notes) {
    await page.evaluate(all => {
      const { id } = JSON.parse(localStorage.getItem('gb-students-sci8'))[0];
      const made = all.map((each, i) => ({ id: `made${i}`, dims: [], sentiment: null, context: null, ...each }));
      localStorage.setItem('gb-quick-obs-sci8', JSON.stringify({ [id]: made }));
    }, notes);
    await page.reload();
  }

  test('opens at the top, under its own tab, with the class list beside it (A1 A2 A3 A8 E4 E8 F1)', async ({
    page,
  }) => {
    await expect(page).toHaveTitle('FullVision — Observations');
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
    const names = await page.getByRole('navigation').getByRole('link').allTextContents();
    expect(names.indexOf('Observations')).toBe(names.indexOf('Bulletins') + 1);
    expect(names.indexOf('Gradebook')).toBe(names.indexOf('Observations') + 1);

    const boxes = await cards(page).evaluateAll(all =>
      all.map(each => [each.getBoundingClientRect(), each.querySelector('h3').getBoundingClientRect().left]),
    );
    expect(Math.max(...boxes.map(([{ width }]) => width))).toBeLessThanOrEqual(860);
    expect(new Set(boxes.map(([, left]) => left)).size).toBe(1);
    const add = await button(page, '+ Add Observation').boundingBox();
    expect(add.x).toBe(boxes[0][0].x);
    const apart = await page
      .locator('section:has(article + article)')
      .first()
      .locator('article')
      .evaluateAll(([one, two]) => two.getBoundingClientRect().top - one.getBoundingClientRect().bottom);
    expect(apart).toBe(12);

    await cards(page).last().scrollIntoViewIfNeeded();
    await tab(page, 'Gradebook').click();
    await expect(page.getByRole('grid')).toBeVisible();
    await tab(page, 'Observations').click();
    await expect(button(page, '+ Add Observation')).toBeInViewport();
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
  });

  test('keeps private words off the page until Show, on that one note, until the page is left (F5 F6)', async ({
    page,
  }) => {
    const created = '2026-10-16T19:00:00.000Z';
    await openWith(page, [
      { text: 'Secret concern', sentiment: 'concern', created },
      { text: 'Secret note', sentiment: 'note', created },
      { text: 'Secret reflection', sentiment: 'strength', context: 'reflection', created },
      { text: 'Open to all', sentiment: 'strength', created },
    ]);
    await expect(cards(page)).toHaveCount(4);
    await expect(card(page, 'Open to all')).not.toContainText('Private');
    expect(await page.content()).not.toContain('Secret');
    await expect(card(page, 'From a reflection. Not used in reports.')).toHaveCount(1);

    const concern = cards(page).filter({ has: page.locator('[data-type="concern"]') });
    await expect(concern.getByTitle('Private: never printed or sent home')).toHaveText('Private');
    await concern.getByRole('button', { name: /^Show/ }).click();
    await expect(concern).toContainText('Secret concern');
    await expect(page.getByText(/^Secret/)).toHaveCount(1);
    await expect(concern.getByRole('button', { name: /^Hide/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^Secret/)).toHaveCount(0);

    await page.keyboard.press('Enter');
    await expect(concern).toContainText('Secret concern');
    await tab(page, 'Bulletins').click();
    await tab(page, 'Observations').click();
    await expect(cards(page)).toHaveCount(4);
    await expect(page.getByText(/^Secret/)).toHaveCount(0);
  });

  test('one note for two students, from + Add Observation, is here at once (C2 C3 C4 C5 C6 C8 C14 F3)', async ({
    page,
  }) => {
    // One of the class's own tags.
    await page.evaluate(() => localStorage.setItem('gb-custom-tags-sci8', JSON.stringify(['Lab Helper'])));
    await page.reload();
    await openBox(page);
    const add = button(box(page), 'Add observation');
    await expect(add).toBeDisabled();
    await page.keyboard.type('Shared the last kit');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('with the next table');
    await expect(add).toBeDisabled();
    await page.keyboard.press('Enter');
    const list = box(page).getByRole('listbox', { name: 'Students' });
    await expect(list.getByRole('option')).toHaveCount(27);
    await list.getByRole('option', { name: 'Mateo Cruz' }).click({ modifiers: ['Shift'] });
    await list.getByRole('option', { name: 'Hannah Berg' }).click();
    await button(box(page), '+ Add Tag')
      .or(button(box(page), 'Add Tag'))
      .first()
      .click();
    for (const name of ['Learning dispositions', 'Relational and identity', 'Core competencies', 'Lab Helper'])
      await expect(box(page).getByText(name, { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await note(page).focus();
    await page.keyboard.press('Enter');
    await expect(box(page)).toBeHidden();
    await expect(button(page, '+ Add Observation')).toBeFocused();

    await expect(days(page).first()).toHaveText('Today');
    const made = card(page, 'Shared the last kit');
    await expect(made).toHaveCount(2);
    await expect(made.first().getByText(/kit\nwith the/)).toBeVisible(); // the new line
    await expect(made.filter({ hasText: 'with Hannah Berg' })).toHaveAttribute('aria-label', 'Mateo Cruz');
    await expect(made.filter({ hasText: 'with Mateo Cruz' })).toHaveAttribute('aria-label', 'Hannah Berg');

    await openBox(page);
    await expect(note(page)).toHaveValue('');
    await expect(box(page).getByRole('button', { name: /^Remove/ })).toHaveCount(0);
    await page.keyboard.type('@Mateo !concern Left without a word');
    await page.keyboard.press('Enter');
    await button(box(page), 'Not Now').click();
    await page.keyboard.press('Escape');
    await expect(cards(page).first()).toContainText('Hidden on screen.');
    await expect(page.getByText('Left without a word')).toHaveCount(0);
  });

  test('taking a student, a tag or a link off leaves the keyboard on the button that adds one, and × is 24 px to press', async ({
    page,
  }) => {
    await openBox(page);
    await page.keyboard.type('@Mateo ');
    const off = name => box(page).getByRole('button', { name: `Remove ${name}` });
    await expect(off('Mateo Cruz')).toBeVisible();
    const area = await off('Mateo Cruz').evaluate(each => {
      const { left, top, width, height } = each.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      // The four sides of a square of 24, just inside it.
      const sides = [[-11.9, 0], [11.9, 0], [0, -11.9], [0, 11.9]]; // prettier-ignore
      return {
        drawn: [width, height],
        hits: sides.every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) === each),
      };
    });
    expect(area).toEqual({ drawn: [22, 22], hits: true });
    await off('Mateo Cruz').press('Enter');
    await expect(off('Mateo Cruz')).toHaveCount(0);
    await expect(button(box(page), 'Select students')).toBeFocused();

    await button(box(page), '+ Add Tag').click();
    await box(page).getByRole('option', { name: 'Resilience' }).click();
    await off('Resilience').press('Enter');
    await expect(off('Resilience')).toHaveCount(0);
    await expect(button(box(page), '+ Add Tag')).toBeFocused();

    await button(box(page), /^\+ Link/).click();
    await box(page).getByRole('option').first().click();
    await box(page).getByRole('option').first().click();
    const link = box(page).getByRole('button', { name: /^Remove (Assessment|Competency)/ });
    await link.press('Enter');
    await expect(link).toHaveCount(0);
    await expect(button(box(page), /^\+ Link/)).toBeFocused();
  });

  test('marks a blank note wrong, and keeps words not yet added through another page (C3 C10)', async ({ page }) => {
    await openBox(page);
    await page.keyboard.type('@Mateo ');
    await page.keyboard.press('Enter');
    await expect(note(page)).toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.type('Half a thought');
    await page.keyboard.press('Escape');
    await expect(box(page)).toBeHidden();
    await tab(page, 'Bulletins').click();
    await tab(page, 'Observations').click();
    await openBox(page);
    await expect(note(page)).toHaveValue('Half a thought');
  });

  test('shows the newest 50, and 50 more with the keyboard on the first of them (E1 E2 E5)', async ({ page }) => {
    const at = i => new Date(Date.UTC(2026, 9, 16, 19) - i * 60_000).toISOString();
    await openWith(
      page,
      Array.from({ length: 120 }, (_, i) => ({ text: `Note ${i + 1}.`, created: at(i) })),
    );
    await expect(page.getByText('120 Observations')).toBeVisible();
    await expect(cards(page)).toHaveCount(50);
    await expect(page.getByText('Showing the newest 50 of 120.')).toBeVisible();
    await button(page, 'Show More').click();
    await expect(cards(page)).toHaveCount(100);
    await expect(card(page, 'Note 51.')).toBeFocused();
    await button(page, 'Show More').click();
    await expect(cards(page)).toHaveCount(120);
    await expect(button(page, 'Show More')).toHaveCount(0);
  });

  test('draws what goes with a note, and the reports that quote it (F7 F8)', async ({ page }) => {
    const competency = await page.evaluate(() => {
      const { id } = JSON.parse(localStorage.getItem('gb-students-sci8'))[0];
      const ratings = JSON.parse(localStorage.getItem('gb-term-ratings-sci8')) ?? {};
      ratings[id] = { ...ratings[id], 'term-1': { ...ratings[id]?.['term-1'], mentionObs: ['made0'] } };
      localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(ratings));
      const line = getSections('sci8')[0].tags[0];
      return { id: line.id, name: line.label };
    });
    const created = '2026-10-16T19:00:00.000Z';
    const about = { context: 'small-group', dims: ['respect'], competencyId: competency.id };
    await openWith(page, [
      { text: 'With it all', created, ...about, assignmentContext: { assessmentId: 'sci8q1', assessmentTitle: '' } },
      { text: 'Bare', created },
    ]);
    const full = card(page, 'With it all');
    for (const words of ['Small group', 'Cell Structure Quiz', competency.name, 'Respect', 'Quoted in Report 1'])
      await expect(full.getByText(words, { exact: true })).toBeVisible();
    await expect(card(page, 'Bare')).not.toContainText(/Quoted|Small group|Respect/);
  });

  test('says so when there are none (E6)', async ({ page }) => {
    await openWith(page, []);
    await expect(page.getByText('No Observations Yet')).toBeVisible();
    await expect(page.getByText('Select a student and capture what you notice.')).toBeVisible();
  });

  test('See All in Class Results opens it, and a half-written note is still there (A7 C10)', async ({ page }) => {
    await openBox(page);
    await page.keyboard.type('Half a thought');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 3600, height: 900 }); // every column drawn
    await tab(page, 'Gradebook').click();
    await page.getByRole('button', { name: /^Class Results for Cell Structure Quiz/ }).click();
    await page.getByRole('link', { name: 'See All' }).click();
    await expect(page).toHaveURL(NEW_APP + '/observations');
    await expect(cards(page).first()).toBeVisible();
    await openBox(page);
    await expect(note(page)).toHaveValue('Half a thought');
  });

  test('Class Results keeps private words off the page until Show too (F5 F6)', async ({ page }) => {
    const about = { created: '2026-10-16T19:00:00.000Z', assignmentContext: { assessmentId: 'sci8q1' } };
    await openWith(page, [
      { text: 'Secret concern', sentiment: 'concern', ...about },
      { text: 'Secret reflection', sentiment: 'strength', context: 'reflection', ...about },
      { text: 'Open to all', sentiment: 'strength', ...about },
    ]);
    await page.setViewportSize({ width: 3600, height: 900 }); // every column drawn
    await tab(page, 'Gradebook').click();
    await page.getByRole('button', { name: /^Class Results for Cell Structure Quiz/ }).click();
    await expect(page.getByText('Open to all')).toBeVisible();
    await expect(page.getByText('Hidden on screen.')).toHaveCount(2);
    expect(await page.content()).not.toContain('Secret');
    await page
      .getByRole('button', { name: /^Show Note About/ })
      .first()
      .click();
    await expect(page.getByText('Secret concern')).toBeVisible();
    await expect(page.getByText('Secret reflection')).toHaveCount(0);
    await page.getByRole('button', { name: /^Hide Note About/ }).click();
    await expect(page.getByText('Secret concern')).toHaveCount(0);
  });

  test('passes the accessibility check, but for the colours that wait on the owner', async ({ page }) => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast')
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  });
});

test.describe('signed in', () => {
  // Server ids: only those are sent.
  const [CID, SID] = [1, 2].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  const ALICE = { ...TEST_STUDENTS[0], id: SID };
  const LATE = [{ id: 'one', text: 'From the server', created: '2026-10-17T04:00:00.000Z' }];

  /** The page of a teacher whose class has these notes at the server, and none on this device. */
  async function openSignedIn(page, notes, failing = false) {
    await mockAuth(page);
    await page.addInitScript(
      ([cid, course, student, all, isFailing]) => {
        window.__e2eFailReads = isFailing;
        localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { ...course, id: cid } }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
        localStorage.setItem('gb-students-' + cid, JSON.stringify([student]));
        localStorage.setItem('gb-observations-' + cid, JSON.stringify({ [student.id]: all }));
      },
      [CID, TEST_COURSE, ALICE, notes, failing],
    );
    await page.goto(NEW_APP + '/observations');
  }

  test('has the class’s own day for a note, whatever the device’s (E4 F2)', async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: 'Asia/Tokyo' });
    const page = await context.newPage();
    await openSignedIn(page, LATE);
    await expect(days(page)).toHaveText('Friday, Oct 16');
    await expect(cards(page)).toContainText('9:00 p.m.');
    await context.close();
  });

  test('never calls notes that did not load none, and Try Again brings them (E6)', async ({ page }) => {
    await openSignedIn(page, LATE, true);
    await expect(page.getByRole('alert')).toContainText('Didn’t Load');
    await expect(page.getByText('No Observations Yet')).toHaveCount(0);
    await page.evaluate(() => (window.__e2eFailReads = false));
    await button(page, 'Try Again').click();
    await expect(cards(page)).toContainText('From the server');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  /** A class saved here before its copy said whether it has every note. The older ones come once `olderIs` is told. */
  async function openLackingOlder(page) {
    await openSignedIn(page, LATE);
    await expect(cards(page)).toHaveCount(1);
    await page.addInitScript(() => {
      const { rpc } = window._supabase;
      window._supabase.rpc = async (name, params) => {
        if (!navigator.onLine) return { data: null, error: { message: 'Failed to fetch' } };
        const rows = JSON.parse(localStorage.getItem('older'));
        if (name !== 'get_observations') {
          // The real server says this only to a version it knows. Said here to any, so the class brings nothing.
          if (name === 'get_class_bundle' && localStorage.getItem('unchanged'))
            return { data: { not_modified: true, version: params.p_if_version ?? 1 } };
          const answer = await rpc(name, params);
          // A class that comes again says how many notes it has, these with them.
          if (name === 'get_class_bundle' && answer.data?.observations)
            answer.data.observations.total += rows?.length ?? 0;
          return answer;
        }
        localStorage.setItem('asked', Number(localStorage.getItem('asked')) + 1);
        return rows ? { data: { observations: rows, has_more: false } } : { error: { message: 'no answer' } };
      };
    });
    await page.evaluate(cid => {
      const { olderFrom: _, ...meta } = JSON.parse(localStorage.getItem('gb-bundle-meta-' + cid));
      localStorage.setItem('gb-bundle-meta-' + cid, JSON.stringify(meta));
    }, CID);
  }
  const olderIs = (page, body) =>
    page.evaluate(row => localStorage.setItem('older', JSON.stringify([row])), {
      id: 'old',
      body,
      created_at: '2026-09-10T17:00:00Z',
      enrollment_ids: [SID],
    });
  const asked = page => page.evaluate(() => Number(localStorage.getItem('asked')));
  async function leaveAndComeBack(page) {
    await tab(page, 'Gradebook').click();
    await expect(page.getByRole('heading', { name: 'Observations', level: 1 })).toHaveCount(0);
    await tab(page, 'Observations').click();
  }

  test('asks once each visit for older notes a saved class may lack, until they are in (E1 E6)', async ({ page }) => {
    await openLackingOlder(page);
    await page.reload();
    await expect.poll(() => asked(page)).toBe(1);
    await page.getByRole('textbox', { name: 'Search observations' }).fill('Long ago');
    await expect(page.getByRole('alert')).toContainText('Didn’t Load'); // not that none match
    expect(await asked(page)).toBe(1);

    await olderIs(page, 'Long ago');
    await leaveAndComeBack(page);
    await expect(card(page, 'Long ago')).toBeVisible();
    expect(await asked(page)).toBe(2);
    await page.reload();
    await expect(card(page, 'Long ago')).toBeVisible();
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
    expect(await asked(page)).toBe(2);
  });

  test('opened with no internet, asks for them when it comes back, with the page still open (E1 E6)', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
    await openLackingOlder(page);
    await olderIs(page, 'Long ago');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(card(page, 'From the server')).toBeVisible();
    expect(await asked(page)).toBe(0);
    await context.setOffline(false);
    await expect(card(page, 'Long ago')).toBeVisible({ timeout: 15_000 });
    expect(await asked(page)).toBe(1);
  });

  /** Opens the page it is on again with no internet, and with an older note waiting at the server. */
  async function reopenOffline(page, context) {
    await olderIs(page, 'Long ago');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.reload();
  }

  // The older notes can come back in two ways. The test before this one takes either; each of these two has one alone.
  test('back online, asks for them itself when the class has not changed (E1 E6)', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
    await openLackingOlder(page);
    await page.evaluate(() => localStorage.setItem('unchanged', 'yes')); // so the class brings no notes and no total
    await reopenOffline(page, context);
    await expect(card(page, 'From the server')).toBeVisible();
    await context.setOffline(false);
    await expect(card(page, 'Long ago')).toBeVisible({ timeout: 15_000 });
    expect(await asked(page)).toBe(1);
  });

  test('back online, the class brings them when it comes again, with this page not open (E1 E6)', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
    await openLackingOlder(page);
    await tab(page, 'Gradebook').click(); // which never asks for notes
    await expect(page).toHaveURL(/gradebook/);
    await reopenOffline(page, context);
    await expect(tab(page, 'Gradebook')).toHaveAttribute('aria-current', 'page');
    expect(await asked(page)).toBe(0);
    await context.setOffline(false);
    await expect.poll(() => asked(page), { timeout: 15_000 }).toBe(1);
    await tab(page, 'Observations').click();
    await expect(card(page, 'Long ago')).toBeVisible();
    expect(await asked(page)).toBe(1);
  });

  test('having asked before the internet went, asks again at the next visit (E1 E6)', async ({ page, context }) => {
    await openLackingOlder(page);
    await page.reload();
    await expect.poll(() => asked(page)).toBe(1);
    const checks = () =>
      page.evaluate(() => window.__e2eRpcLog.filter(({ name }) => name === 'get_class_bundle').length);
    const before = await checks();
    await context.setOffline(true);
    await olderIs(page, 'Long ago');
    await context.setOffline(false);
    await expect.poll(checks, { timeout: 15_000 }).toBeGreaterThan(before); // it has looked at the class again
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
    expect(await asked(page)).toBe(1);
    await leaveAndComeBack(page);
    await expect(card(page, 'Long ago')).toBeVisible();
    expect(await asked(page)).toBe(2);
  });

  test('adds a note with no internet, and keeps its time once it is sent (C8)', async ({ page, context }) => {
    await openSignedIn(page, []);
    await expect(page.getByText('No Observations Yet')).toBeVisible();
    await context.setOffline(true);
    await openBox(page);
    await page.keyboard.type(`@${ALICE.firstName} Written on the bus`);
    await page.keyboard.press('Enter');
    await expect(days(page)).toHaveText('Today');
    const made = card(page, 'Written on the bus');
    const time = await made.locator('time').textContent();
    await expect(page.getByRole('button', { name: 'Offline — changes are saved on this device' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await context.setOffline(false);
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible({ timeout: 15_000 });
    await expect(made.locator('time')).toHaveText(time);
  });

  test('a private note being shown stays shown when its save finishes', async ({ page }) => {
    await openSignedIn(page, []);
    await expect(page.getByText('No Observations Yet')).toBeVisible();
    await page.evaluate(() => {
      const { rpc } = window._supabase;
      window._supabase.rpc = (name, params) =>
        name === 'create_observation'
          ? new Promise(resolve => (window.__land = data => resolve({ data, error: null })))
          : rpc(name, params);
      document.addEventListener('fv:id-rekeyed', ({ detail }) => (window.__named = detail.to));
    });
    await openBox(page);
    await page.keyboard.type(`@${ALICE.firstName} !concern Left without a word`);
    await page.keyboard.press('Enter');
    await button(box(page), 'Not Now').click();
    await page.keyboard.press('Escape');
    await cards(page).getByRole('button', { name: /^Show/ }).click();
    await expect(cards(page)).toContainText('Left without a word');
    await page.waitForFunction(() => window.__land);
    const id = 'e2e00000-0000-4000-8000-000000000009';
    await page.evaluate(to => window.__land(to), id);
    await expect.poll(() => page.evaluate(() => window.__named)).toBe(id);
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
    await expect(cards(page)).toContainText('Left without a word');
  });

  test('a student picked before the server names them stays picked once it has (B9)', async ({ page }) => {
    await openSignedIn(page, LATE);
    await expect(cards(page)).toHaveCount(1);
    await page.evaluate(cid => {
      const { rpc } = window._supabase;
      window._supabase.rpc = (name, params) =>
        name === 'create_student_and_enroll'
          ? new Promise(resolve => (window.__land = data => resolve({ data, error: null })))
          : rpc(name, params);
      const added = { id: 'cnew1', firstName: 'Noor', lastName: 'Haddad' };
      window.saveStudents(cid, [...window.getStudents(cid), added]);
    }, CID);
    const noor = page.getByRole('complementary', { name: 'Student roster' }).getByRole('link', { name: 'Noor Haddad' });
    const chip = page.getByRole('button', { name: 'Remove Filter: Noor Haddad' });
    await noor.click();
    await expect(chip).toBeVisible();
    await page.waitForFunction(() => window.__land);
    const id = 'e2e00000-0000-4000-8000-000000000008';
    await page.evaluate(to => window.__land({ enrollment_id: to }), id);
    await expect(noor).toHaveAttribute('href', new RegExp(id));
    await expect(noor).toHaveAttribute('aria-current', 'true');
    await expect(chip).toBeVisible();
    await noor.click({ modifiers: ['Shift'] }); // and Shift takes them off, not adds them twice
    await expect(chip).toHaveCount(0);
    await expect(cards(page)).toHaveCount(1);
  });
});
