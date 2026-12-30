import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* The observation card redesign (docs/DECISIONS.md, "Observation cards,
   2026-10-19"), in Demo Mode on desktop and phone. */

async function enterDemo(page, { phone = false } = {}) {
  await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(phone ? /teacher-mobile\// : /\/dashboard/);
  await appBooted(page);
}

test.describe('Observation cards, desktop', () => {
  test('a type block leads each card and names line up', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/observations');
    const cards = page.locator('.obs-card');
    await expect(cards.first()).toBeVisible();
    await expect(cards.first().locator('.obs-type')).toHaveText(/^(Strength|Growth|Concern|Note)$/);
    const xs = await page
      .locator('.obs-card-student')
      .evaluateAll(els => els.slice(0, 6).map(e => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(1);
    await expect(page.locator('.obs-pill')).toHaveCount(0);
  });
});

test.describe('Observation editor (D3), desktop', () => {
  async function openFirst(page) {
    await enterDemo(page);
    await page.goto('/observations');
    const card = page.locator('.obs-card').first();
    await expect(card).toBeVisible();
    const obId = await card.getAttribute('data-obid');
    await card.click();
    const ed = page.locator('#obs-focus-card');
    await expect(ed).toBeVisible();
    return { ed, obId };
  }

  test('type tabs: the chosen one is filled; clicking it again clears it', async ({ page }) => {
    const { ed } = await openFirst(page);
    const tabs = ed.locator('.obs-band-tab');
    await expect(tabs).toHaveText(['Strength', 'Growth', 'Concern', 'Note']);
    await ed.getByRole('button', { name: 'Concern' }).click();
    await expect(ed.locator('.obs-band-tab.on')).toHaveText('Concern');
    await expect(ed.getByRole('button', { name: 'Concern' })).toHaveAttribute('aria-pressed', 'true');
    await ed.getByRole('button', { name: 'Concern' }).click();
    await expect(ed.locator('.obs-band-tab.on')).toHaveCount(0);
    await expect(ed.locator('.obs-focus-close, [aria-label="Close"]')).toHaveCount(0);
  });

  test('the context menu lists five contexts with None last, and Save writes it', async ({ page }) => {
    const { ed, obId } = await openFirst(page);
    const btn = ed.locator('.obs-menu-btn');
    await btn.click();
    const items = ed.locator('.obs-menu .obs-menu-item');
    await expect(items).toHaveText(['Whole class', 'Small group', 'Independent', 'Presentation', 'Discussion', 'None']);
    await items.filter({ hasText: 'Discussion' }).click();
    await expect(btn).toHaveText(/Discussion/);
    await btn.click();
    await ed.locator('.obs-menu-item', { hasText: 'None' }).click();
    await expect(btn).toHaveText(/\+ Context/);
    await expect(btn).toHaveClass(/empty/);
    await btn.click();
    await ed.locator('.obs-menu-item', { hasText: 'Small group' }).click();
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#obs-focus-card')).toHaveCount(0);
    await expect(page.locator('.obs-card[data-obid="' + obId + '"] .obs-card-context')).toHaveText('Small group');
  });

  test('Cancel and Esc leave the note as it was; Enter saves', async ({ page }) => {
    const { ed, obId } = await openFirst(page);
    const card = page.locator('.obs-card[data-obid="' + obId + '"]');
    const before = await card.locator('.obs-card-text').textContent();
    await ed.locator('#focus-textarea').fill('A changed note');
    await ed.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('#obs-focus-card')).toHaveCount(0);
    await expect(card.locator('.obs-card-text')).toHaveText(before);

    await card.click();
    await page.locator('#focus-textarea').fill('Another change');
    await page.keyboard.press('Escape');
    await expect(page.locator('#obs-focus-card')).toHaveCount(0);
    await expect(card.locator('.obs-card-text')).toHaveText(before);

    await card.click();
    await page.locator('#focus-textarea').fill('Saved with Enter');
    await page.keyboard.press('Enter');
    await expect(page.locator('#obs-focus-card')).toHaveCount(0);
    await expect(card.locator('.obs-card-text')).toHaveText('Saved with Enter');
  });

  test('a quoted note warns that changes show in the report', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/observations');
    const quoted = page.locator('.obs-card', { has: page.locator('.obs-card-quoted') }).first();
    await quoted.click();
    await expect(page.locator('#obs-focus-card .obs-notice')).toHaveText(
      /^Quoted in Reports? [\d, and]+\. Changes here show in th(at|ose) reports?\.$/,
    );
  });

  test('Delete in the editor removes the note with Undo', async ({ page }) => {
    const { ed, obId } = await openFirst(page);
    await ed.getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('#obs-focus-card')).toHaveCount(0);
    await expect(page.locator('.obs-card[data-obid="' + obId + '"]')).toHaveCount(0);
    await expect(page.getByText('Observation deleted')).toBeVisible();
  });
});

test.describe('Capture strip (D4), desktop', () => {
  test('type chips start unpicked beside the student; Context menu with None, + Link, Add waits', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/observations');
    const strip = page.locator('#obs-capture');
    await expect(strip.locator('.obs-band')).toHaveCount(0);
    await expect(strip.locator('[data-part="who"] .obsc-chip-type')).toHaveText([
      'Strength',
      'Growth',
      'Concern',
      'Note',
    ]);
    await expect(strip.locator('.obsc-chip-type.is-on')).toHaveCount(0);
    await expect(strip.locator('[data-part="who"]')).toContainText('Student');
    await expect(strip.locator('[data-part="who"]')).toContainText('or type @name');
    const add = strip.locator('#capture-add-btn');
    await expect(add).toBeDisabled();

    await strip.getByRole('button', { name: 'Growth' }).click();
    await expect(strip.locator('.obsc-chip-type.is-on')).toHaveText('Growth');

    await strip.locator('#context-btn').click();
    await expect(strip.locator('.obs-menu .obs-menu-item')).toHaveText([
      'Whole class',
      'Small group',
      'Independent',
      'Presentation',
      'Discussion',
      'None',
    ]);
    await strip.locator('.obs-menu-item', { hasText: 'Presentation' }).click();
    await expect(strip.locator('#context-btn')).toHaveText(/Presentation/);
    await strip.locator('#context-btn').click();
    await strip.locator('.obs-menu-item', { hasText: 'None' }).click();
    await expect(strip.locator('#context-btn')).toHaveText(/\+ Context/);

    // Nothing is linked by default.
    await expect(strip.locator('.obsc-chip-assessment')).toHaveCount(0);
    await strip.locator('#link-btn').click();
    await expect(strip.locator('#link-dropdown .obsc-item-label')).toHaveText(['+ Assessment', '+ Competency']);
    await strip.locator('#assessment-btn').click();
    await strip.locator('[data-menu="assessment"] .obsc-item').first().click();
    await expect(strip.locator('.obsc-chip-assessment')).toBeVisible();

    await strip.locator('#student-btn').click();
    await strip.locator('#student-dropdown .obsc-item', { hasText: 'Cece' }).click();
    await strip.locator('#capture-input').click();
    await expect(strip.locator('.obsc-chip-student .obsc-av')).toHaveText('CA');
    await expect(add).toBeDisabled();
    await strip.locator('#capture-input').fill('Presented the lab results clearly');
    await expect(add).toBeEnabled();
    await add.click();
    const card = page.locator('.obs-card', { hasText: 'Presented the lab results clearly' });
    await expect(card.locator('.obs-type')).toHaveText('Growth');
    await expect(card.locator('.obs-card-assessment')).toBeVisible();
  });

  test('the starter menu shows each starter with its type block and what it sets', async ({ page }) => {
    await enterDemo(page);
    await page.goto('/observations');
    await page.locator('#starter-btn').click();
    const first = page.locator('#starter-dropdown .obsc-starter').first();
    await expect(first.locator('.obs-type')).toHaveText(/^(Strength|Growth|Concern|Note)$/);
    await expect(first.locator('.obsc-starter-sets')).not.toBeEmpty();
    await expect(page.locator('#starter-dropdown')).toContainText('Edit My Starters…');
    await expect(page.locator('#starter-dropdown')).toContainText('A starter fills the type, context and tags');
  });
});
