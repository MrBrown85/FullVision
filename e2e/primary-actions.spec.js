import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* One primary action per screen, and the breadcrumb on the dashboard's child
   screens (docs/DECISIONS.md, "Buttons and breadcrumbs (2026-10-19)"). Runs
   in Demo Mode on Science 8 at desktop width. */

test.use({ viewport: { width: 1440, height: 900 } });

async function enterDemo(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
}

/* Labels of the visible buttons and links filled with the --active-fill blue,
   outside dialogs. Off-screen elements (the skip link) and ones drawn at
   opacity 0 until hovered (the + between the Sentences card's rows) don't
   count. */
async function solidPrimaries(page) {
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--active-fill)';
    document.body.appendChild(probe);
    const blue = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [...document.querySelectorAll('button, a, [role="button"]')]
      .filter(el => {
        if (el.closest('dialog, [role="dialog"], [aria-modal="true"]')) return false;
        // A chosen radio (a Work Habits rating) is a choice, not an action.
        if (el.getAttribute('role') === 'radio') return false;
        // A switch that is on (a part of the report) is a setting, not an action.
        if (el.getAttribute('role') === 'switch') return false;
        // A report part's icon tile is its drag handle, not an action.
        if (el.classList.contains('one-tint')) return false;
        // The ▾ joined to + New Assessment is the other half of that one button.
        if (el.classList.contains('atb-new-more')) return false;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom <= 0 || r.right <= 0) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.opacity !== '0' && cs.backgroundColor === blue;
      })
      .map(el => el.textContent.trim());
  });
}

test.describe('One primary action per screen', () => {
  const screens = [
    // The Inbox card of groups asking to work together draws its See 3 Groups button filled: artboard 73 (InboxAsk), on
    // by default since Dec 1 2026.
    { name: 'Dashboard', route: '/dashboard', ready: '.dash-toolbar', primary: ['See 3 Groups'] },
    {
      name: 'Assignments',
      route: '/assignments',
      ready: '[data-action="showNewForm"]',
      // The sample class's Draft quiz has its own Assign, the primary action of a Draft's card; so do the two pieces
      // that take a recording have their own Listen to All: artboard 49 (AssignAudio4) draws it filled on a recording
      // piece's card, with Grade Submissions beside it outlined. Two pieces take one in Demo Mode, one button each.
      primary: ['+ New Assessment', 'Assign', 'Listen to All', 'Listen to All'],
    },
    { name: 'Observations', route: '/observations', ready: '.obsc-add', primary: ['Add'] },
    { name: 'Gradebook', route: '/gradebook', ready: '.tb-action-btn', primary: ['+ New Assessment'] },
    // Write Comments has one solid action, Approve and Next; Generate Again
    // and the rest are quiet (docs/plans/write-comments-plan.md).
    {
      name: 'Write Comments',
      route: '/reports',
      ready: '#tq-approve-next',
      primary: [/^Approve and Next/],
    },
    {
      name: 'Student page',
      route: '/student?id=st23&course=sci8',
      ready: '.student-toolbar',
      primary: ['Write Comments'],
    },
  ];

  for (const s of screens) {
    test(s.name, async ({ page }) => {
      await enterDemo(page);
      await page.goto(s.route);
      await page.waitForSelector(s.ready);
      const found = await solidPrimaries(page);
      expect(found, JSON.stringify(found)).toHaveLength(s.primary.length);
      s.primary.forEach((label, i) => expect(found[i]).toMatch(label));
    });
  }

  test('Reports progress', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/reports');
    await page.locator('.report-seg-btn[data-tab="progress"]').click();
    await expect(page.locator('#tb-print-btn')).toBeVisible();
    expect(await solidPrimaries(page)).toEqual(['Print Reports']);
  });
});

test.describe('Breadcrumb on the dashboard child screens', () => {
  test('student page: Dashboard › student name, linking back', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/student?id=st23&course=sci8');
    const crumb = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumb).toBeVisible();
    await expect(crumb).toHaveText(/Dashboard\s*›?\s*Mei Wong/);
    await expect(crumb.locator('[aria-current="page"]')).toHaveText('Mei Wong');
    await expect(page.locator('.tb-seg-link.tb-seg-active')).toHaveText('Dashboard');
    await expect(page.locator('.tb-back-btn')).toHaveCount(0);

    const link = crumb.getByRole('link', { name: 'Dashboard' });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('.dash-toolbar [data-action="openClassManager"]')).toBeVisible();
  });

  test('Class Settings: Dashboard › Class Settings, linking back', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/dashboard');
    await page.locator('.dash-toolbar [data-action="openClassManager"]').click();
    const crumb = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumb).toBeVisible();
    await expect(crumb.locator('[aria-current="page"]')).toHaveText('Class Settings');
    await expect(page.locator('.tb-seg-link.tb-seg-active')).toHaveText('Dashboard');
    await expect(page.locator('.cm-layout')).toBeVisible();

    const link = crumb.getByRole('link', { name: 'Dashboard' });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.cm-layout')).toHaveCount(0);
    await expect(page.locator('.dash-toolbar [data-action="openClassManager"]')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
  });
});
