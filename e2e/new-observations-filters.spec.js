// Finding notes on the rebuilt Observations page (features/observations/): its search, Show, the Filter panel, the chips,
// the class list and a card's own filter buttons. Each test names the lines of
// docs/plans/observations-bulletins-parity.md it holds. Which notes each filter lets through, set against today's page,
// is tests/observations-filters-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP, tabKey } from './new-app.js';
import { openDemo } from './new-app-demo.js';

/** Wednesday the 18th of November 2026, 10 in the morning where the class is. */
const NOW = Date.parse('2026-11-18T18:00:00.000Z');
/** 11 in the morning, so many days before. */
const at = daysBack => new Date(NOW + 3_600_000 - daysBack * 86_400_000).toISOString();

/** Seven notes: `who` is the student's place in the class list. Two concerns are open, and one of them is resolved. */
const NOTES = [
  { who: 0, text: 'Led the lab clean-up', sentiment: 'strength', dims: ['engagement'], context: 'small-group' },
  { who: 1, text: 'Asked for extra practice', sentiment: 'growth', dims: ['engagement', 'resilience'], days: 1 },
  { who: 1, text: 'Left early twice', sentiment: 'concern', dims: ['respect'], days: 2 },
  { who: 2, text: 'Forgot her goggles', sentiment: 'concern', context: 'whole-class', days: 9 },
  {
    who: 2,
    text: 'Missed the quiz',
    sentiment: 'concern',
    followUps: [{ id: 'fu', kind: 'resolved', text: '' }],
    days: 20,
  },
  { who: 2, text: 'Presented her model', sentiment: 'strength', context: 'presentation', work: 'Cell Model', days: 30 },
  { who: 0, text: 'Kept a tidy bench', sentiment: 'strength', dims: ['tag:Lab Safety'], days: 44 },
].map(({ days = 0, work, ...note }, i) => ({
  id: `made${i}`,
  dims: [],
  context: null,
  created: at(days),
  ...(work ? { assignmentContext: { assessmentTitle: work } } : {}),
  ...note,
}));

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const search = page => page.getByRole('textbox', { name: 'Search observations' });
const filter = page => button(page, 'Filter');
const panel = page => page.getByRole('group', { name: 'Filter', exact: true });
const list = (page, name) => panel(page).getByRole('group', { name, exact: true });
const tick = (page, name) => panel(page).getByRole('checkbox', { name, exact: true });
const date = (page, name) => panel(page).getByRole('radio', { name, exact: true });
const show = (page, name) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name });
const chips = page => page.getByRole('button', { name: /^Remove Filter: / });
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const box = locator => locator.evaluate(each => each.getBoundingClientRect().toJSON());

/** Demo Mode's first class with `notes` in place of its own, at 10 on Wednesday morning. Gives the students' names. */
async function openWith(page, notes = NOTES) {
  await page.clock.install({ time: NOW });
  await openDemo(page);
  const names = await page.evaluate(all => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const byStudent = {};
    for (const { who, ...note } of all) (byStudent[students[who].id] ??= []).push(note);
    localStorage.setItem('gb-quick-obs-sci8', JSON.stringify(byStudent));
    localStorage.setItem('gb-custom-tags-sci8', JSON.stringify(['Lab Safety']));
    return students.map(({ firstName, lastName }) => `${firstName} ${lastName}`);
  }, notes);
  await page.goto(NEW_APP + '/observations');
  await expect(cards(page)).toHaveCount(Math.min(notes.length, 50));
  return names;
}

test.describe('the bar', () => {
  test('is one row of Search, Show and chips, each the size it should be, and a press moves nothing (D1 D4 D10)', async ({
    page,
  }) => {
    await openWith(page);
    const [find, all, concerns] = [search(page), show(page, 'All'), show(page, /^Open Concerns/)];
    const whole = find.locator('xpath=ancestor::*[.//button][1]'); // Search with Filter in it
    const rows = async () =>
      Promise.all([whole, filter(page), page.getByRole('group', { name: 'Show' }), all].map(box));
    const before = await rows();
    expect(before.slice(0, 3).map(({ height }) => height)).toEqual([32, 32, 32]);
    expect(new Set(before.slice(0, 3).map(({ top }) => top)).size).toBe(1);
    expect(before[0].width).toBe(280);
    // Filter sits inside the right end of Search.
    expect(before[1].right).toBe(before[0].right);

    // Blue for a filter or a student, not for a search or Open Concerns.
    await find.fill('lab');
    await concerns.click();
    await expect(concerns).toHaveAttribute('aria-pressed', 'true');
    await expect(filter(page)).not.toHaveAttribute('data-on');
    await filter(page).click();
    await tick(page, 'Strength').click();
    await expect(filter(page)).toHaveAttribute('data-on');
    expect((await box(chips(page))).height).toBe(24);
    expect(await rows()).toEqual(before);

    // With little room Search gives way first, down to 160 px, and then the row wraps.
    await page.setViewportSize({ width: 440, height: 800 });
    const narrow = await rows();
    expect(narrow[0].width).toBeGreaterThanOrEqual(160);
    expect(narrow[0].width).toBeLessThan(280);
    expect(narrow[2].top).toBe(narrow[0].top);
    await page.setViewportSize({ width: 380, height: 800 });
    const wrapped = await rows();
    expect(wrapped[2].top).toBeGreaterThan(wrapped[0].bottom);
    expect(wrapped[0].width).toBeGreaterThanOrEqual(160);
  });

  test('starts with no search, no filter and nobody picked, on each visit (A4 B12)', async ({ page }) => {
    const names = await openWith(page);
    await search(page).fill('lab');
    await filter(page).click();
    await tick(page, 'Strength').click();
    await roster(page).getByRole('link', { name: names[0] }).click();
    await expect(cards(page)).toHaveCount(2); // "lab" is in one's words and in the other's Lab Safety tag

    await tab(page, 'Gradebook').click();
    await expect(page.getByRole('grid')).toBeVisible();
    // Away from Observations a name opens its student again.
    await expect(roster(page).locator('[aria-current]')).toHaveCount(0);
    await tab(page, 'Observations').click();
    await expect(cards(page)).toHaveCount(NOTES.length);
    await expect(search(page)).toHaveValue('');
    await expect(chips(page)).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(roster(page).locator('[aria-current]')).toHaveCount(0);
    await expect(show(page, 'All')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('search', () => {
  test('looks in the note, the name, the tags, the context and the linked work, whatever the capitals (D2 E7)', async ({
    page,
  }) => {
    const names = await openWith(page);
    for (const [typed, found] of [
      ['TIDY BENCH', ['Kept a tidy bench']],
      [names[2].toUpperCase(), ['Forgot her goggles', 'Missed the quiz', 'Presented her model']],
      ['resilience', ['Asked for extra practice']],
      ['lab safety', ['Kept a tidy bench']],
      ['small group', ['Led the lab clean-up']],
      ['cell model', ['Presented her model']],
    ]) {
      await search(page).fill(typed);
      await expect(cards(page), typed).toHaveCount(found.length);
    }
    // A space at either end does not count.
    await search(page).fill(' bench ');
    await expect(cards(page)).toHaveCount(1);
    await search(page).fill('nothing like this');
    await expect(page.getByText('No Matching Observations')).toBeVisible();
    await expect(page.getByText('Try adjusting your search or filters.')).toBeVisible();
    await button(page, 'Clear Search').click();
    await expect(cards(page)).toHaveCount(NOTES.length);
  });

  test('follows an eighth of a second after typing stops (D3)', async ({ page }) => {
    await openWith(page);
    await page.clock.pauseAt(NOW + 60_000);
    await search(page).pressSequentially('bench');
    await page.clock.runFor(100);
    await expect(cards(page)).toHaveCount(NOTES.length);
    await page.clock.runFor(30);
    await expect(cards(page)).toHaveCount(1);
  });

  test('does not find a private note by words still hidden, nor say that it did; Show lets it (D2 F5 F6)', async ({
    page,
  }) => {
    await openWith(page);
    await search(page).fill('left early');
    await expect(page.getByRole('status').filter({ hasText: 'No Matching Observations' })).toBeVisible();
    expect(await page.content()).not.toContain('Left early twice');
    // What the covered card shows is searched: its tag.
    await search(page).fill('respect');
    await expect(cards(page)).toHaveCount(1);
    await cards(page).getByRole('button', { name: /^Show/ }).click();
    await search(page).fill('nothing like this');
    await expect(cards(page)).toHaveCount(0); // so the next card is there for its words, not its tag
    await search(page).fill('left early');
    await expect(cards(page)).toContainText('Left early twice');
    // Hidden again it is no longer found, and the keyboard does not go with its card.
    await cards(page).getByRole('button', { name: /^Hide/ }).click();
    await expect(cards(page)).toHaveCount(0);
    await expect(filter(page)).toBeFocused();
  });
});

test.describe('Show', () => {
  test('has All and Open Concerns, one on at a time, and says what each press will do (D5 D6 D7 L4)', async ({
    page,
  }) => {
    await openWith(page);
    const [all, concerns] = [show(page, 'All'), show(page, /^Open Concerns/)];
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(concerns).toHaveAttribute('aria-pressed', 'false');
    await expect(concerns).toHaveAttribute('title', 'Show only the concerns with no Resolved follow-up.');
    await concerns.click();
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    await expect(concerns).toHaveAttribute('title', 'Showing only the open concerns. Click to show everything.');
    // The one with a Resolved follow-up is not open.
    await expect(cards(page)).toHaveCount(2);
    await concerns.click();
    await expect(cards(page)).toHaveCount(NOTES.length);
    await concerns.click();
    await all.click();
    await expect(cards(page)).toHaveCount(NOTES.length);
  });

  test('counts the class’s open concerns on an amber badge, whatever the filters, and keeps its room at none (D8)', async ({
    page,
  }) => {
    await openWith(page);
    const badge = show(page, /^Open Concerns/).locator('[data-look="amber"]');
    await expect(badge).toHaveText('2');
    await search(page).fill('nothing like this');
    await expect(page.getByText('No Matching Observations')).toBeVisible();
    await expect(badge).toHaveText('2');
    const { width } = await box(badge);

    await openWith(page, NOTES.slice(0, 2));
    await expect(badge).toBeHidden();
    expect((await box(badge)).width).toBeGreaterThan(0);
    expect((await box(badge)).width).toBe(width);
  });
  test('resting on Open Concerns, or reaching it by keyboard, fades the cards that are not open concerns (D9)', async ({
    page,
    browserName,
  }) => {
    await openWith(page);
    await page.emulateMedia({ reducedMotion: 'reduce' }); // the fade is still eased
    const faded = () =>
      cards(page).evaluateAll(all => all.filter(each => getComputedStyle(each).opacity !== '1').length);
    const open = card(page, 'Whole class'); // the open concern of the 9th
    expect(
      await cards(page)
        .first()
        .evaluate(each => getComputedStyle(each).transitionDuration),
    ).toBe('0.15s');
    await show(page, /^Open Concerns/).hover();
    await expect.poll(faded).toBe(NOTES.length - 2);
    await expect(cards(page).first()).toHaveCSS('opacity', '0.35');
    await expect(open).toHaveCSS('opacity', '1');
    await page.mouse.move(600, 500);
    await expect.poll(faded).toBe(0);
    await search(page).focus();
    await page.keyboard.press(tabKey(browserName)); // Filter
    await page.keyboard.press(tabKey(browserName)); // All
    await page.keyboard.press(tabKey(browserName)); // Open Concerns
    await expect(show(page, /^Open Concerns/)).toBeFocused();
    await expect.poll(faded).toBe(NOTES.length - 2);
    await page.keyboard.press(tabKey(browserName).replace('Tab', 'Shift+Tab'));
    await expect.poll(faded).toBe(0);
  });
});

test.describe('the Filter panel', () => {
  test('opens under Search with Tag, Type, then Date over Context, in rows 34 px tall (D11 D13 D14 D15 D16 L4)', async ({
    page,
  }) => {
    await openWith(page);
    await filter(page).click();
    await expect(filter(page)).toHaveAttribute('aria-expanded', 'true');
    const [tags, types, dates] = await Promise.all(
      ['Tag', 'Type', 'Date and Context'].map(name => box(list(page, name))),
    );
    expect((await box(panel(page))).top).toBeGreaterThanOrEqual((await box(search(page))).bottom);
    expect(tags.left).toBeLessThan(types.left);
    expect(types.left).toBeLessThan(dates.left);
    const [week, whole] = [await box(date(page, 'This Week')), await box(tick(page, 'Whole Class'))];
    expect(week.left).toBe(whole.left);
    expect(week.top).toBeLessThan(whole.top);
    expect([week.height, whole.height, (await box(tick(page, 'Strength'))).height]).toEqual([34, 34, 34]);

    await expect(list(page, 'Tag').getByRole('textbox')).toHaveAttribute('placeholder', 'Search Tags…');
    for (const heading of ['Learning Dispositions', 'Relational and Identity', 'Core Competencies', 'Custom Tags'])
      await expect(list(page, 'Tag').getByText(heading, { exact: true })).toBeVisible();
    await expect(list(page, 'Type').getByRole('checkbox')).toHaveText(['Strength', 'Growth', 'Concern', 'Note']);
    const dots = await list(page, 'Type')
      .getByRole('checkbox')
      .evaluateAll(rows => rows.map(row => getComputedStyle(row.children[1]).backgroundColor));
    expect(new Set(dots).size).toBe(4);
    await expect(list(page, 'Date and Context').getByRole('radio')).toHaveText([
      'This Week',
      'This Term',
      'Custom Dates',
    ]);
    await expect(list(page, 'Date and Context').getByRole('checkbox')).toHaveText([
      'Whole Class',
      'Small Group',
      'Independent',
      'Presentation',
      'Discussion',
    ]);
  });

  test('Search Tags… narrows the tags, and a heading with no match goes (D13)', async ({ page }) => {
    await openWith(page);
    await filter(page).click();
    await list(page, 'Tag').getByRole('textbox').fill('lab');
    await expect(list(page, 'Tag').getByRole('checkbox')).toHaveText(['Collaboration', 'Collaborating', 'Lab Safety']);
    await expect(list(page, 'Tag').getByText('Learning Dispositions')).toHaveCount(0);
    await expect(list(page, 'Tag').getByText('Custom Tags')).toBeVisible();
  });

  test('a note needs one choice of each kind that is on; a tick keeps the panel open and the keyboard there (D20 D21)', async ({
    page,
  }) => {
    await openWith(page);
    await filter(page).click();
    await tick(page, 'Strength').click();
    await expect(tick(page, 'Strength')).toBeFocused();
    await expect(tick(page, 'Strength')).toHaveAttribute('aria-checked', 'true');
    await expect(cards(page)).toHaveCount(3);
    await tick(page, 'Growth').click();
    await expect(cards(page)).toHaveCount(4); // either type
    await tick(page, 'Engagement').click();
    await expect(cards(page)).toHaveCount(2); // and that tag
    await tick(page, 'Small Group').click();
    await expect(cards(page)).toHaveText([/Led the lab clean-up/]);
    await expect(panel(page)).toBeVisible();
  });

  test('↑ and ↓ go round a column, Escape shuts it and goes back to Filter, and so does a click elsewhere (D27 D28)', async ({
    page,
  }) => {
    await openWith(page);
    await filter(page).click();
    await tick(page, 'Strength').focus();
    await page.keyboard.press('ArrowUp');
    await expect(tick(page, 'Note')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(tick(page, 'Strength')).toBeFocused();
    await list(page, 'Tag').getByRole('textbox').focus();
    await page.keyboard.press('ArrowDown');
    await expect(tick(page, 'Engagement')).toBeFocused();
    await list(page, 'Tag').getByRole('textbox').focus();
    await page.keyboard.press('ArrowUp');
    await expect(tick(page, 'Lab Safety')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(filter(page)).toBeFocused();
    await filter(page).click();
    await page.mouse.click(1200, 600);
    await expect(panel(page)).toHaveCount(0);
  });

  test('stays inside the window, and scrolls inside itself when the window is short (D12)', async ({ page }) => {
    await openWith(page);
    for (const [width, height] of [
      [1280, 720],
      [760, 520],
    ]) {
      await page.setViewportSize({ width, height });
      await filter(page).click();
      const { left, right, bottom } = await box(panel(page));
      expect(left, `${width}`).toBeGreaterThanOrEqual(0);
      expect(right, `${width}`).toBeLessThanOrEqual(width);
      expect(bottom, `${height}`).toBeLessThanOrEqual(height);
      await page.keyboard.press('Escape');
    }
    await filter(page).click();
    await tick(page, 'Lab Safety').scrollIntoViewIfNeeded();
    await expect(tick(page, 'Lab Safety')).toBeInViewport();
  });
});

test.describe('dates and chips', () => {
  test('one date at a time: This Week, This Term or Custom Dates with From and To (D16 D17 D18 D19 D23)', async ({
    page,
  }) => {
    await openWith(page);
    await filter(page).click();
    await date(page, 'This Week').click();
    await expect(cards(page)).toHaveCount(3); // Monday the 16th to today
    await expect(chips(page)).toHaveText(['This Week']);
    await date(page, 'This Term').click();
    await expect(date(page, 'This Week')).toHaveAttribute('aria-checked', 'false');
    await expect(chips(page)).toHaveText(['This Term']);
    await date(page, 'This Term').click(); // the one that is on lets go
    await expect(chips(page)).toHaveCount(0);

    await date(page, 'Custom Dates').click();
    const [from, to] = [panel(page).getByLabel('From'), panel(page).getByLabel('To')];
    await expect(from).toBeFocused();
    await expect(chips(page)).toHaveText(['Custom Dates']);
    await expect(cards(page)).toHaveCount(NOTES.length);
    await from.fill('2026-11-02');
    await expect(chips(page)).toHaveText(['From Nov 2']);
    await expect(cards(page)).toHaveCount(4);
    await to.fill('2026-11-09');
    await expect(chips(page)).toHaveText(['Nov 2 – Nov 9']);
    await expect(cards(page)).toHaveText([/Whole class/]); // the 9th's, a concern whose words stay hidden
    await from.fill('');
    await expect(chips(page)).toHaveText(['Until Nov 9']);
    await expect(cards(page)).toHaveCount(4);
    // Another date clears both.
    await date(page, 'This Week').click();
    await expect(from).toHaveCount(0);
    await date(page, 'Custom Dates').click();
    await expect(to).toHaveValue('');
  });

  test('This Term is offered only where the class has terms (D18)', async ({ page }) => {
    await openWith(page);
    await page.evaluate(() => {
      const config = JSON.parse(localStorage.getItem('gb-courseconfig-sci8') ?? '{}');
      localStorage.setItem('gb-courseconfig-sci8', JSON.stringify({ ...config, reportingTerms: [] }));
    });
    await page.reload();
    await filter(page).click();
    await expect(list(page, 'Date and Context').getByRole('radio')).toHaveText(['This Week', 'Custom Dates']);
  });

  test('each kind that is on has one chip, and its × takes it off and goes to Filter (D22 D24 D25)', async ({
    page,
  }) => {
    const names = await openWith(page);
    await filter(page).click();
    for (const name of ['Engagement', 'Strength', 'Small Group']) await tick(page, name).click();
    await date(page, 'This Week').click();
    await roster(page).getByRole('link', { name: names[0] }).click();
    await expect(chips(page)).toHaveText([names[0], 'Engagement', 'Strength', 'Small Group', 'This Week']);
    await expect(chips(page).first()).toHaveAttribute('title', 'Remove Filter');

    await filter(page).click();
    for (const name of ['Resilience', 'Growth', 'Independent']) await tick(page, name).click();
    await roster(page)
      .getByRole('link', { name: names[1] })
      .click({ modifiers: ['Shift'] });
    await expect(chips(page)).toHaveText(['2 students', '2 tags', '2 types', '2 contexts', 'This Week']);

    // With too little room a chip is left off whole, never cut.
    await page.setViewportSize({ width: 900, height: 800 });
    const { right } = await box(chips(page).first().locator('xpath=..'));
    const inRoom = await chips(page).evaluateAll(
      (all, edge) =>
        all.filter(chip => chip.offsetTop === all[0].offsetTop && chip.getBoundingClientRect().right <= edge),
      right,
    );
    expect(inRoom.length).toBeGreaterThan(0);
    expect(inRoom.length).toBeLessThan(5);
    const firstLine = await chips(page).evaluateAll(
      all => all.filter(chip => chip.offsetTop === all[0].offsetTop).length,
    );
    expect(firstLine).toBe(inRoom.length);
    await page.setViewportSize({ width: 1280, height: 800 });

    await button(page, 'Remove Filter: 2 students').click();
    await expect(filter(page)).toBeFocused();
    await expect(chips(page)).toHaveText(['2 tags', '2 types', '2 contexts', 'This Week']);
    await expect(roster(page).locator('[aria-current]')).toHaveCount(0);
    await button(page, 'Remove Filter: This Week').click();
    await expect(chips(page)).toHaveText(['2 tags', '2 types', '2 contexts']);
  });

  test('Clear Filters takes off the filters and the students, keeps the search and Open Concerns, and is grey at none (D26)', async ({
    page,
  }) => {
    const names = await openWith(page);
    await filter(page).click();
    await expect(button(panel(page), 'Clear Filters')).toBeDisabled();
    await search(page).fill('e');
    await show(page, /^Open Concerns/).click();
    await roster(page).getByRole('link', { name: names[2] }).click();
    await filter(page).click();
    await tick(page, 'Whole Class').click();
    await expect(cards(page)).toHaveCount(1);
    await button(panel(page), 'Clear Filters').click();
    await expect(chips(page)).toHaveCount(0);
    await expect(roster(page).locator('[aria-current]')).toHaveCount(0);
    await expect(search(page)).toHaveValue('e');
    await expect(show(page, /^Open Concerns/)).toHaveAttribute('aria-pressed', 'true');
    await expect(cards(page)).toHaveCount(2);
    await expect(button(panel(page), 'Clear Filters')).toBeDisabled();
  });
});

test.describe('the cards and the class list', () => {
  test('a card’s type and tags are buttons that filter by them, and keep the keyboard (F9 F10)', async ({ page }) => {
    await openWith(page);
    const type = button(card(page, 'Asked for extra practice'), 'Filter by Growth');
    await expect(type).toHaveAttribute('title', 'Filter by Growth');
    await type.click();
    await expect(chips(page)).toHaveText(['Growth']);
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0); // the card did not open
    await expect(type).toBeFocused();
    await type.click();
    await expect(chips(page)).toHaveCount(0);

    const tag = card(page, 'Asked for extra practice').getByRole('button', { name: 'Resilience' });
    await expect(tag).toHaveAttribute('title', 'Filter by this tag');
    await tag.click();
    await expect(chips(page)).toHaveText(['Resilience']);
    await expect(tag).toBeFocused();

    // Strength and Growth on; a Strength card's own block takes Strength off, and the card with it: Filter has the keys.
    await tag.click();
    await type.click();
    await filter(page).click();
    await tick(page, 'Strength').click();
    await page.keyboard.press('Escape');
    await button(card(page, 'Kept a tidy bench'), 'Filter by Strength').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(filter(page)).toBeFocused();
  });

  test('only this page’s cards have those buttons (F11)', async ({ page }) => {
    const about = { created: at(1), assignmentContext: { assessmentId: 'sci8q1' } };
    await openWith(page, [
      { who: 0, text: 'Open to all', sentiment: 'strength', dims: ['respect'], ...about, id: 'q' },
    ]);
    const byTitle = page.locator('button[title^="Filter by"]');
    await expect(byTitle).toHaveCount(2);
    await page.setViewportSize({ width: 3600, height: 900 }); // every column drawn
    await tab(page, 'Gradebook').click();
    await page.getByRole('button', { name: /^Class Results for Cell Structure Quiz/ }).click();
    await expect(page.getByText('Open to all')).toBeVisible();
    await expect(byTitle).toHaveCount(0);
  });

  test('a name in the class list narrows the page to that student, Shift adds or takes off, and each looks picked (B9 B10 B11)', async ({
    page,
  }) => {
    const names = await openWith(page);
    const row = name => roster(page).getByRole('link', { name });
    await row(names[2]).click();
    await expect(page).toHaveURL(NEW_APP + '/observations'); // their page did not open
    await expect(cards(page)).toHaveCount(3);
    await expect(row(names[2])).toHaveAttribute('aria-current', 'true');
    await expect(chips(page)).toHaveText([names[2]]);

    await row(names[0]).click({ modifiers: ['Shift'] });
    await expect(cards(page)).toHaveCount(5);
    await expect(roster(page).locator('[aria-current]')).toHaveCount(2);
    await expect(chips(page)).toHaveText(['2 students']);
    await row(names[2]).click({ modifiers: ['Shift'] });
    await expect(cards(page)).toHaveCount(2);
    await expect(roster(page).locator('[aria-current]')).toHaveText([new RegExp(names[0])]);
    // Without Shift, that student alone.
    await row(names[1]).click();
    await expect(chips(page)).toHaveText([names[1]]);
    const picked = await row(names[1]).evaluate(each => getComputedStyle(each).backgroundColor);
    expect(picked).not.toBe(await row(names[0]).evaluate(each => getComputedStyle(each).backgroundColor));
  });
});

test('a card’s linked work says its whole name when it is cut short (F7)', async ({ page }) => {
  await openWith(page);
  await expect(cards(page).getByTitle('Cell Model')).toHaveText('Cell Model');
});

test.describe('picked students and observed days', () => {
  test('the box takes the students picked in the class list, keeps the feed on them after Add, and keeps them when the chip goes (B9 B11 C7 D24)', async ({
    page,
  }) => {
    const names = await openWith(page);
    const noteBox = page.getByRole('region', { name: 'Add Observation' });
    const inBox = name => noteBox.getByText(name, { exact: true });
    await roster(page).getByRole('link', { name: names[1] }).click();
    await roster(page)
      .getByRole('link', { name: names[2] })
      .click({ modifiers: ['Shift'] });
    for (const name of names.slice(1, 3)) await expect(inBox(name)).toBeVisible();
    await expect(inBox(names[0])).toHaveCount(0);
    await noteBox.getByRole('textbox', { name: 'Observation note' }).fill('Seen today');
    await page.keyboard.press('Enter');
    await expect(inBox(names[1])).toHaveCount(0);
    await expect(chips(page)).toHaveText(['2 students']);
    await expect(cards(page).filter({ hasText: 'Seen today' })).toHaveCount(2);

    await roster(page).getByRole('link', { name: names[1] }).click();
    await button(page, `Remove Filter: ${names[1]}`).click();
    await expect(chips(page)).toHaveCount(0);
    await expect(inBox(names[1])).toBeVisible();
  });

  test('a note written up later sits under the day it was observed, and the dates go by that day (D17 D19 E4)', async ({
    page,
  }) => {
    const made = { who: 0, dims: [], context: null, sentiment: 'strength', created: at(0) };
    await openWith(page, [
      { ...made, id: 'late', text: 'Written up late', date: '2026-11-03' },
      { ...made, id: 'now', text: 'Written this morning', date: '2026-11-18' },
    ]);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Today', 'Tuesday, Nov 3']);
    await filter(page).click();
    await date(page, 'This Week').click();
    await expect(cards(page)).toHaveText([/Written this morning/]);
    await date(page, 'Custom Dates').click();
    await panel(page).getByLabel('From').fill('2026-11-03');
    await panel(page).getByLabel('To').fill('2026-11-03');
    await expect(cards(page)).toHaveText([/Written up late/]);
  });
});

test.describe('another class', () => {
  /** Demo Mode has one class: a second is made beside it, with one note of its own, and the first is opened. */
  async function openTwo(page) {
    const names = await openWith(page);
    await page.evaluate(() => {
      const [student] = JSON.parse(localStorage.getItem('gb-students-sci8'));
      const made = { id: 'other', text: 'Explained her proof', dims: [], sentiment: 'strength', context: null };
      const course = { gradingSystem: 'proficiency', calcMethod: 'average', levelOrder: 'asc' };
      const courses = {
        sci8: { ...course, id: 'sci8', name: 'Science 8' },
        math8: { ...course, id: 'math8', name: 'Math 8' },
      };
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: 'sci8' }));
      localStorage.setItem('gb-students-math8', JSON.stringify([student]));
      const notes = { [student.id]: [{ ...made, created: new Date().toISOString() }] };
      localStorage.setItem('gb-quick-obs-math8', JSON.stringify(notes));
    });
    await page.reload();
    await expect(cards(page)).toHaveCount(NOTES.length);
    return names;
  }
  const otherClass = page => page.getByRole('combobox', { name: 'Select course' }).selectOption('math8');

  test('empties the search, the filters and the students, shuts the panel, and shows only its own notes (A9)', async ({
    page,
  }) => {
    const names = await openTwo(page);
    await search(page).fill('bench');
    await roster(page).getByRole('link', { name: names[0] }).click();
    await filter(page).click();
    await tick(page, 'Strength').click();
    await expect(cards(page)).toHaveCount(1);
    await otherClass(page);
    await expect(search(page)).toHaveValue('');
    await expect(chips(page)).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(roster(page).locator('[aria-current]')).toHaveCount(0);
    await expect(filter(page)).not.toHaveAttribute('data-on');
    await expect(cards(page)).toHaveText([/Explained her proof/]);
    for (const { text } of NOTES) await expect(page.getByText(text)).toHaveCount(0);
  });

  test('never shows one class’s picked students in the next, even for a moment (A9)', async ({ page }) => {
    const names = await openTwo(page);
    await roster(page).getByRole('link', { name: names[0] }).click(); // who is in both classes
    await expect(chips(page)).toHaveCount(1);
    await page.evaluate(() => {
      window.__seen = [];
      const look = () => {
        const isNext = document.querySelector('select[aria-label="Select course"]')?.value === 'math8';
        window.__seen.push({
          isNext,
          picked: document.querySelectorAll('aside [aria-current], [title="Remove Filter"]').length,
        });
      };
      look();
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    await otherClass(page);
    await expect(cards(page)).toHaveText([/Explained her proof/]);
    const seen = await page.evaluate(() => window.__seen);
    expect(seen[0]).toEqual({ isNext: false, picked: 2 });
    expect(seen.filter(({ isNext }) => isNext).length).toBeGreaterThan(0);
    expect(seen.filter(({ isNext, picked }) => isNext && picked)).toEqual([]);
  });

  test('a search still on its way when the class changes never reaches the new class (A9)', async ({ page }) => {
    await openTwo(page);
    await page.clock.pauseAt(NOW + 60_000);
    await search(page).pressSequentially('bench');
    await otherClass(page);
    await page.clock.runFor(500);
    await expect(search(page)).toHaveValue('');
    await expect(cards(page)).toHaveText([/Explained her proof/]);
    for (const { text } of NOTES) await expect(page.getByText(text)).toHaveCount(0);
  });
});

test.describe('many notes', () => {
  const MANY = Array.from({ length: 130 }, (_, i) => ({
    who: i % 3,
    id: `many${i}`,
    text: i < 120 ? `Read aloud ${i}` : `Sang ${i}`,
    dims: [],
    sentiment: i % 2 ? 'strength' : 'growth',
    context: null,
    created: new Date(NOW - i * 3_600_000).toISOString(),
  }));

  test('shows the newest 50 of those that match, and a new search or filter starts again at 50 (E1 E3)', async ({
    page,
  }) => {
    await openWith(page, MANY);
    await expect(page.getByText('Showing the newest 50 of 130.')).toBeVisible();
    await button(page, 'Show More').click();
    await expect(cards(page)).toHaveCount(100);
    await search(page).fill('read');
    await expect(page.getByText('Showing the newest 50 of 120.')).toBeVisible();
    await expect(cards(page)).toHaveCount(50);
    await button(page, 'Show More').click();
    await expect(cards(page)).toHaveCount(100);
    await filter(page).click();
    await tick(page, 'Strength').click();
    await expect(page.getByText('Showing the newest 50 of 60.')).toBeVisible();
    await expect(cards(page)).toHaveCount(50);
  });
});

test('passes the accessibility check with the panel open and filters on, but for the colours that wait on the owner', async ({
  page,
}) => {
  const names = await openWith(page);
  await roster(page).getByRole('link', { name: names[0] }).click();
  await filter(page).click();
  await tick(page, 'Strength').click();
  await date(page, 'Custom Dates').click();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules('color-contrast')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
});
