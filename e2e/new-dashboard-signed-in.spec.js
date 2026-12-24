// The rebuilt Dashboard (features/dashboard/) signed in, on a stand-in server: what it says while a class or its work is
// still to come, or didn't. Each test names the lines of docs/plans/dashboard-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP, NO_PAGE_OFFLINE } from './new-app.js';
import { CID, id, server, workSeed } from './work-stand-in.js';

const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const chosen = page => roster(page).getByLabel('Select course');

test('shows a class from its saved copy at once, while the server says nothing (A8)', async ({ page }) => {
  const other = id(2);
  await server(page, workSeed(2), 0);
  await page.addInitScript(
    ({ cid, student }) => {
      const courses = JSON.parse(localStorage.getItem('gb-courses'));
      if (!courses[cid]) {
        localStorage.setItem('gb-courses', JSON.stringify({ ...courses, [cid]: { id: cid, name: 'Art 9' } }));
        localStorage.setItem(`gb-students-${cid}`, JSON.stringify([student]));
      }
      const ask = window._supabase.rpc;
      window._supabase.rpc = async (name, params) => {
        if (name === 'list_course_feedback') return { data: { markup: [], reflections: [] }, error: null };
        const isSilent = name === 'get_class_bundle' && sessionStorage.getItem('e2e-silent') === params.p_course_id;
        return isSilent ? new Promise(() => {}) : ask(name, params);
      };
    },
    { cid: other, student: { id: id(21), firstName: 'Zed', lastName: 'Zane', sortName: 'Zane Zed' } },
  );
  await page.goto(NEW_APP + '/dashboard');
  await chosen(page).selectOption('Art 9');
  await expect(roster(page).getByRole('listitem')).toHaveText([/Zane/]);
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await chosen(page).selectOption('Science 8');
  await expect(card(page, 'To Grade')).toContainText('To Grade4');

  // Its copy is kept a moment after it shows, and a slow computer can be reloaded before then.
  await expect.poll(() => page.evaluate(cid => window._savedCopyUsable(cid), other)).toBe(true);
  await page.evaluate(cid => sessionStorage.setItem('e2e-silent', cid), other);
  await page.reload();
  await expect(card(page, 'To Grade')).toContainText('To Grade4');
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  // What is on screen each time it changes, until the page stops waiting for the server.
  await page.evaluate(() => {
    window.__seen = [];
    new MutationObserver(() => {
      const [main, list] = ['main', 'aside'].map(each => document.querySelector(each));
      window.__seen.push([main.inert, main.textContent.includes('To Grade4'), list.textContent.includes('Zane')]);
    }).observe(document.body, { attributes: true, childList: true, subtree: true });
  });
  await chosen(page).selectOption('Art 9');
  await expect(roster(page).getByRole('listitem')).toHaveText([/Zane/]);
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  const seen = await page.evaluate(() => window.__seen);
  // It was there before the wait ended, the page and the list together.
  expect(seen.some(([isWaiting, hasOld, hasNew]) => isWaiting && !hasOld && hasNew)).toBe(true);
  expect(seen.every(([, hasOld, hasNew]) => hasOld !== hasNew)).toBe(true);

  // The same by an address, and from another page. Afresh each time: a second pick waits for the first one's answer.
  const ways = [
    () =>
      page.evaluate(cid => {
        history.pushState(null, '', `/dashboard?course=${cid}`);
        dispatchEvent(new PopStateEvent('popstate'));
      }, other),
    async () => {
      await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
      await chosen(page).selectOption('Art 9');
      await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
    },
  ];
  for (const open of ways) {
    await chosen(page).selectOption('Science 8');
    await expect(card(page, 'To Grade')).toContainText('To Grade4');
    await page.reload();
    await expect(card(page, 'To Grade')).toContainText('To Grade4');
    await open();
    await expect(page.locator('main a[href*="manage=details"]')).toHaveAttribute(
      'href',
      new RegExp(`course=${other}$`),
    );
    await expect(roster(page).getByRole('listitem')).toHaveText([/Zane/]);
    expect(await page.locator('main').evaluate(main => main.inert)).toBe(true);
  }
});

test('a class whose load is refused says it didn’t load, and comes once it is asked for again', async ({ page }) => {
  await server(page, workSeed(2), 0);
  await page.addInitScript(cid => {
    const courses = JSON.parse(localStorage.getItem('gb-courses'));
    localStorage.setItem('gb-courses', JSON.stringify({ ...courses, [cid]: { id: cid, name: 'Art 9' } }));
    const ask = window._supabase.rpc;
    window._supabase.rpc = (name, params) => {
      if (name === 'get_class_bundle' && params.p_course_id === cid && !window.__isUp)
        throw new TypeError('Load failed');
      return ask(name, params);
    };
  }, id(2));
  await page.goto(NEW_APP + '/dashboard');
  await expect(card(page, 'Missing and Late')).toBeVisible();
  await chosen(page).selectOption('Art 9');
  const title = page.locator('main').getByRole('heading', { level: 2 });
  await expect(title).toHaveText('This Class Didn’t Load');
  // The press alone brings it: not the retry FullVision makes by itself after 15 seconds.
  await page.evaluate(() => {
    clearTimeout(window._loadRetryTimer);
    window.__isUp = true;
  });
  const box = page
    .locator('main section')
    .filter({ has: page.getByRole('heading', { name: 'This Class Didn’t Load' }) });
  await box.getByRole('button', { name: 'Try Again' }).click({ timeout: 5000 });
  await expect(page.getByText('This Class Didn’t Load')).toHaveCount(0);
  await expect(card(page, 'Missing and Late')).toContainText('Nothing is missing or late.');
});

test('Send Work turned on shows To Grade, never as work that didn’t load (C1 C9)', async ({ page }) => {
  await server(page, workSeed(2), 0);
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = async (name, params) => {
      if (name === 'list_course_feedback') return { data: { markup: [], reflections: [] }, error: null };
      const answer = await ask(name, params);
      if (window.__isOn) return answer;
      if (name === 'get_class_bundle' && answer.data?.gradebook) answer.data.gradebook.course.send_work = false;
      if (name === 'list_course_submissions_since') answer.data.course.send_work = false;
      return answer;
    };
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect(card(page, 'Missing and Late')).toBeVisible();
  await expect.poll(() => page.evaluate(cid => window.GraderWork.workOnInClass(cid), CID)).toBe(false);
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await expect(cards(page)).not.toContainText('To Grade');
  await page.evaluate(cid => {
    window.__seen = [];
    new MutationObserver(() => window.__seen.push(document.querySelector('main').textContent)).observe(document.body, {
      ...{ characterData: true, childList: true, subtree: true },
    });
    window.__isOn = true;
    window.setCourseSendWork(cid, { send_work: true });
  }, CID);
  await expect(card(page, 'To Grade')).toContainText('To Grade4');
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(words => words.includes('Didn’t Load'))).toEqual([]);
});

test('signed in: says the work didn’t load, never All Caught Up, and tries again (A11 A12 C9)', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  await server(page, workSeed(2), 0);
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = (name, ...rest) => {
      if (name === 'list_course_feedback')
        return Promise.resolve({ data: { markup: [], reflections: [] }, error: null });
      const isWork = name === 'list_course_submissions_since' && !sessionStorage.getItem('e2e-works');
      if (isWork || !navigator.onLine) return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      const wait = name === 'list_course_submissions_since' && window.__wait;
      return Promise.resolve(wait).then(() => ask(name, ...rest));
    };
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect(cards(page).getByText('The Work Didn’t Load')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('All Caught Up');
  await page.evaluate(() => {
    sessionStorage.setItem('e2e-works', '1');
    window.__wait = new Promise(done => (window.__answer = done));
  });
  const again = page.getByRole('button', { name: 'Try Again' });
  await again.focus();
  await page.keyboard.press('Enter');
  // It stays under the teacher's finger while it reads, and the card takes its place.
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await expect(again).toBeFocused();
  await page.evaluate(() => window.__answer());
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned/);
  await expect(card(page, 'To Grade')).toBeFocused();

  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(roster(page).getByRole('listitem')).toHaveCount(2);
  await expect(card(page, 'Class Average')).toContainText('No scores yet.');
  await expect(page.locator('main')).not.toContainText('All Caught Up');
  await context.setOffline(false);
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned/);
  expect(await page.evaluate(id => window.getActiveCourse() === id, CID)).toBe(true);
});

test('one quiz that never loads leaves the count so far, says so, and can be tried again (C8 C9)', async ({ page }) => {
  const seed = workSeed(2);
  const piece = { ...seed.assessments[0], id: 'cccccccc-0000-4000-8000-0000000000aa', title: 'Exit Quiz' };
  await server(page, { ...seed, assessments: [...seed.assessments, piece] }, 0);
  await page.addInitScript(id => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = async (name, params) => {
      if (name === 'list_course_feedback') return { data: { markup: [], reflections: [] }, error: null };
      if (name === 'list_quiz') await window.__wait;
      if (name === 'list_quiz')
        return params.p_assessment_id === id && !window.__works
          ? { data: null, error: { message: 'Failed to fetch' } }
          : { data: { quiz: null, questions: [] }, error: null };
      const answer = await ask(name, params);
      if (name === 'list_course_submissions_since')
        answer.data.assessments.find(each => each.id === id).students_send = 'nothing';
      return answer;
    };
  }, piece.id);
  await page.goto(NEW_APP + '/dashboard');
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned · Oldest \d+ Days$/);
  // In amber (C8).
  const colours = await cards(page).evaluate(all => {
    const colour = el => getComputedStyle(el).color;
    const amber = Object.assign(document.createElement('i'), { style: 'color: var(--notice-text)' });
    all.append(amber);
    const old = [...all.querySelectorAll('span')].filter(el => /^Oldest/.test(el.textContent)).map(colour);
    const said = [old, [colour(amber)], colour(all)];
    amber.remove();
    return said;
  });
  expect(colours[0]).toEqual(colours[1]);
  expect(colours[0]).not.toContain(colours[2]);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade so far, /);
  await expect(cards(page).getByRole('status')).toHaveText('Some quiz answers didn’t load. Try Again');
  // Failing again, it stays under the teacher's finger, while it reads and after.
  const again = page.getByRole('button', { name: 'Try Again' });
  await page.evaluate(() => {
    window.__wait = new Promise(done => (window.__answer = done));
  });
  await again.focus();
  await page.keyboard.press('Enter');
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await expect(again).toBeFocused();
  await page.evaluate(() => window.__answer());
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade so far, /);
  await expect(again).toBeFocused();
  await page.evaluate(() => (window.__works = true));
  await again.click();
  await expect(cards(page).getByRole('status')).toHaveCount(0);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
  await expect(card(page, 'To Grade')).toBeFocused();
});
/* Which class is picked, one after another, and how each load answers: `!` fails. */
const LATE = [
  ['the one before it comes first', ['art', 'band'], ['art', 'band']],
  ['the one before it comes after', ['art', 'band'], ['band', 'art']],
  ['the one before it fails after', ['art', 'band'], ['band', 'art!']],
  ['its own first load comes late', ['art', 'band', 'art'], ['art', 'art', 'band']],
];
for (const [when, picks, answers] of LATE)
  test(`of classes picked quickly the last is shown: ${when} (A8)`, async ({ page }) => {
    const made = {
      art: { cid: id(2), name: 'Art 9', student: { id: id(21), firstName: 'Zed', lastName: 'Zane' } },
      band: { cid: id(3), name: 'Band 9', student: { id: id(31), firstName: 'Zed', lastName: 'Young' } },
    };
    const last = made[picks.at(-1)];
    await server(page, workSeed(2), 0);
    await page.addInitScript(
      ([made, picks]) => {
        const courses = JSON.parse(localStorage.getItem('gb-courses'));
        window.__loads = {};
        for (const [key, { cid, name, student }] of Object.entries(made)) {
          courses[cid] = { id: cid, name };
          localStorage.setItem(`gb-students-${cid}`, JSON.stringify([student]));
          window.__loads[key] = picks.filter(pick => pick === key).map(() => Promise.withResolvers());
        }
        localStorage.setItem('gb-courses', JSON.stringify(courses));
        const [asked, ask] = [{}, window._supabase.rpc];
        window._supabase.rpc = async (name, params) => {
          if (name === 'list_course_feedback') return { data: { markup: [], reflections: [] }, error: null };
          const key = name === 'get_class_bundle' && Object.keys(made).find(k => made[k].cid === params.p_course_id);
          if (!key) return ask(name, params);
          const nth = (asked[key] = (asked[key] ?? -1) + 1);
          const isLost = await (window.__loads[key][nth] ?? window.__loads[key].at(-1)).promise;
          return isLost ? { data: null, error: { message: 'Load failed' } } : ask(name, params);
        };
      },
      [made, picks],
    );
    const opened = [];
    await page.route('https://fullvision.ca/**', route => {
      opened.push(route.request().url());
      return route.fulfill({ status: 204 }); // stays on this page
    });
    const [list, main] = [roster(page), page.locator('main')];
    await page.goto(NEW_APP + '/dashboard');
    await expect(card(page, 'To Grade')).toContainText('To Grade4');
    for (const pick of picks) await chosen(page).selectOption(made[pick].name);
    await expect(main).toHaveAttribute('inert');
    await page.evaluate(() => {
      window.__seen = [];
      new MutationObserver(() => window.__seen.push(document.body.innerText)).observe(document.body, {
        ...{ characterData: true, childList: true, subtree: true },
      });
    });
    const presses = [
      list.getByRole('button', { name: /^Sort:/ }),
      list.getByRole('button', { name: /^Grades beside/ }),
      list.getByRole('link').first(),
    ];
    const saved = () => page.evaluate(() => window.getDashboardPrefs().view ?? {});
    const isShown = async () => {
      await expect(list.getByRole('listitem')).toHaveText([new RegExp(last.student.lastName)]);
      await expect(chosen(page)).toHaveValue(last.cid);
      await expect(main.locator('a[href^="/class-settings"]')).toHaveAttribute(
        'href',
        new RegExp(`course=${last.cid}$`),
      );
    };
    const comesAt = answers.lastIndexOf(picks.at(-1));
    const nth = {};
    for (const [i, answer] of answers.entries()) {
      const [key, isLost] = [answer.replace('!', ''), answer.endsWith('!')];
      nth[key] = (nth[key] ?? -1) + 1;
      await page.evaluate(([k, n, lost]) => window.__loads[k][n].resolve(lost), [key, nth[key], isLost]);
      await page.waitForTimeout(500);
      if (i < comesAt) await expect(list.getByRole('listitem')).toHaveText([/Anderson/, /Baker/]);
      else await isShown();
      if (i === answers.length - 1) continue;
      // Until every class has answered, the page and the list take no press, as today's don't.
      await expect(main).toHaveAttribute('inert');
      for (const press of presses) await press.click({ force: true });
      await expect(page.getByRole('menuitemradio')).toHaveCount(0);
      expect([await saved(), opened]).toEqual([{}, []]);
    }
    await expect(main).not.toHaveAttribute('inert');
    const seen = await page.evaluate(() => window.__seen);
    const other = made[picks.at(-2)].student.lastName;
    expect(seen.filter(words => new RegExp(`${other}|Didn’t Load|could not be loaded`).test(words))).toEqual([]);

    for (const [i, choice] of ['First Name', 'None'].entries()) {
      await presses[i].click();
      await page.getByRole('menuitemradio', { name: choice }).click();
    }
    expect(await saved()).toEqual({
      [`gb-roster-sort-${last.cid}`]: 'firstName',
      [`gb-roster-show-${last.cid}`]: 'none',
    });
    await presses[2].click();
    // The student's page is in the new app: nothing opens in today's.
    await expect(page).toHaveURL(`${NEW_APP}/student?id=${last.student.id}&course=${last.cid}`);
    expect(opened).toEqual([]);
  });
