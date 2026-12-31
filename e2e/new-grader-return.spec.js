// Return, Take Back, Show and a comment on each row in the rebuilt Grader, in Demo Mode, whose class holds each grade until it
// is returned. Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  CHECKLISTS,
  GROUP,
  HANNAH,
  NOOR,
  RUBRIC,
  SINGLE_POINT,
  card,
  cell,
  comment,
  foot,
  grader,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  sign,
  status,
  step,
} from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

const FIRST = 'Variable Identification';
const SECOND = 'Procedure & Safety';
const SAM = 'Sam Blackwood';

const workSide = page => grader(page).getByRole('region', { name: 'Student Work' });
const returnNext = page => foot(page).getByRole('button', { name: 'Return & Next' });
const show = page => grader(page).getByRole('button', { name: /^Show:/ });
const question = page => page.getByRole('alertdialog');
const answer = (page, name) => question(page).getByRole('button', { name, exact: true }).click();
const rowButton = (page, row) => card(page, row).getByRole('button', { name: `Comment on ${row}` });
const rowBox = (page, row, called = 'Comment on') => card(page, row).getByRole('textbox', { name: `${called} ${row}` });

/** One of the lines behind the foot's ▾. */
async function fromMenu(page, name) {
  await foot(page)
    .getByRole('button', { name: /^(More Ways to Return|Returned.*)$/ })
    .click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

/** Changes the grade on the page, so it waits to be returned. */
async function draft(page) {
  await level(page, FIRST, 'Emerging').click();
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
}

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await openGradebook(page);
});

test('a changed grade waits, and Return & Next gives it and opens the next student (B22 Q1 Q4 Q5 Q6 Q7)', async ({
  page,
}) => {
  await openGrader(page, HANNAH, RUBRIC);
  const done = grader(page).getByRole('button', { name: 'Done' });
  const blue = await done.evaluate(each => getComputedStyle(each).backgroundColor);
  await expect(foot(page)).toContainText('Returned');
  await draft(page);
  // The live layer knows the day it was returned.
  await expect(foot(page)).toContainText(
    ON_LIVE_LAYER
      ? /Hannah still sees the grade you returned [A-Z][a-z]{2} \d{1,2}\./
      : 'Hannah still sees the grade you returned.',
  );
  await expect(done).not.toHaveCSS('background-color', blue);
  await expect(returnNext(page)).toHaveCSS('background-color', blue);
  await returnNext(page).click();
  await expect(nameShown(page)).toHaveText(SAM);
  await step(page, 'Previous').click();
  await expect(foot(page).getByRole('button', { name: /^Returned [A-Z][a-z]{2} \d/ })).toBeVisible();
  await expect(returnNext(page)).toHaveCount(0);
  await expect(done).toHaveCSS('background-color', blue);

  await step(page, 'Next').click();
  await draft(page);
  await fromMenu(page, 'Return');
  await expect(foot(page).getByRole('button', { name: /^Returned / })).toBeVisible();
  await expect(nameShown(page)).toHaveText(SAM);
});

/** The page's own font on a large screen, and both fonts on a phone's. */
const SIZES = [[1280, 'page'], ...FONTS.map(font => [400, font])];

/** Opens the Gradebook with first names long enough to take a line more, and one work sent in again after a revision. */
const openLong = page =>
  openGradebook(page, () => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    for (const [last, firstName] of [
      ['Berg', 'Hannah-Alexandrina'],
      ['Gill', 'Jaswinder-Alexander'],
    ])
      Object.assign(
        students.find(({ lastName }) => lastName === last),
        { firstName, preferred: '' },
      );
    localStorage.setItem('gb-students-sci8', JSON.stringify(students));
    const kept = JSON.parse(localStorage.getItem('gb-student-feedback-sci8'));
    for (const each of Object.values(kept.revisions)) Object.assign(each, { _live: true, state: 'sent' });
    localStorage.setItem('gb-student-feedback-sci8', JSON.stringify(kept));
  });

const [INQUIRY, ANALYSIS] = ['Scientific Inquiry', 'Data & Analysis'];

for (const [work, width, height, font] of [
  // Tall enough to show all of the rubric, which is taller for some.
  [RUBRIC, 1280, 1400, 'page'],
  ...FONTS.map(font => [RUBRIC, 400, 720, font]),
  // With the student's work: beside it, then under it.
  ...FONTS.map(font => [CHECKLISTS, 1024, 768, font]),
  [CHECKLISTS, 1280, 720, 'page'],
  [CHECKLISTS, 800, 600, 'page'],
  ...FONTS.map(font => [CHECKLISTS, 400, 720, font]),
])
  test(`Return & Next stays where it is from student to student, on ${work}, ${width} wide, ${font} font`, async ({
    page,
  }) => {
    const [first, second] = work === RUBRIC ? [FIRST, SECOND] : [INQUIRY, ANALYSIS];
    await openLong(page);
    await (await cell(page, NOOR, work)).click();
    await page.setViewportSize({ width, height });
    await useFont(page, font);
    await expect(workSide(page)).toHaveCount(work === RUBRIC ? 0 : 1);
    const draftIt = async () => {
      const emerging = level(page, first, 'Emerging');
      if ((await emerging.getAttribute('aria-pressed')) === 'false') await emerging.click();
      else await level(page, first, 'Developing').click();
      await expect(foot(page)).toContainText('Saved. Not returned yet.');
    };
    const at = () => returnNext(page).evaluate(each => JSON.stringify(each.getBoundingClientRect()));
    await comment(page).fill('A comment of several lines. '.repeat(20));
    await draftIt();
    const before = await at();
    for (let returned = 0; returned < 3; returned++) {
      const whose = await nameShown(page).textContent();
      await returnNext(page).click();
      await expect(nameShown(page)).not.toHaveText(whose);
      await draftIt();
      if (returned) await rowButton(page, second).click();
      expect(await at()).toBe(before);
      const isLast = await foot(page).evaluate(each => {
        const button = [...each.querySelectorAll('button')].at(-1).getBoundingClientRect();
        const below = [...each.querySelectorAll('p, [role=status]')].filter(
          part => part.getBoundingClientRect().bottom > button.bottom + 1,
        );
        return !below.length && button.bottom < each.getBoundingClientRect().bottom;
      });
      expect(isLast).toBe(true);
    }
  });

for (const work of [CHECKLISTS, RUBRIC])
  test(`a pick that makes a returned grade a Draft moves no criterion, on ${work}, at any width`, async ({ page }) => {
    await openGrader(page, HANNAH, work);
    const cards = () =>
      grader(page)
        .locator('h3')
        .evaluateAll(all => all.map(each => each.getBoundingClientRect().toJSON()));
    const row = work === RUBRIC ? FIRST : INQUIRY;
    for (const [width, height] of [
      [400, 720],
      [800, 600],
      [1024, 768],
      [1440, 900],
    ])
      for (const isAtEnd of [false, true]) {
        await page.setViewportSize({ width, height });
        await grader(page)
          .locator('h3')
          .nth(isAtEnd ? -1 : 0)
          .evaluate((each, block) => each.scrollIntoView({ block, behavior: 'instant' }), isAtEnd ? 'end' : 'start');
        await expect(foot(page)).not.toContainText('Not returned yet.');
        const before = await cards();
        // By a press that scrolls nothing.
        await level(page, row, 'Emerging').dispatchEvent('click');
        await expect(foot(page)).toContainText('Saved. Not returned yet.');
        expect(await cards(), `${width} by ${height}, ${isAtEnd ? 'last' : 'first'}`).toEqual(before);
        await returnNext(page).click();
        await expect(nameShown(page)).not.toHaveText(HANNAH);
        await step(page, 'Previous').click();
        await level(page, row, 'Developing').click();
        await returnNext(page).click();
        await expect(nameShown(page)).not.toHaveText(HANNAH);
        await step(page, 'Previous').click();
        await expect(nameShown(page)).toHaveText(HANNAH);
      }
  });

for (const [width, height] of [
  [400, 720],
  [800, 600],
  [768, 1024],
  [901, 700],
  [1024, 768],
  [1440, 900],
])
  test(`with work showing there is room for a level bar, whatever the comment, ${width} by ${height}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openGrader(page, HANNAH, CHECKLISTS);
    await page.setViewportSize({ width, height });
    const place = part => part.evaluate(each => each.getBoundingClientRect().toJSON());
    /** The first criterion's name and level bar, inside the part that scrolls. */
    const isInView = () =>
      card(page, INQUIRY).evaluate(each => {
        let part = each.parentElement;
        while (getComputedStyle(part).overflowY !== 'auto') part = part.parentElement;
        const { top, bottom } = part.getBoundingClientRect();
        const [name, bar] = [each.querySelector('h3'), each.querySelector('[role=group]')].map(one =>
          one.getBoundingClientRect(),
        );
        // A scroll stops on a whole pixel, which can leave half of one above.
        return name.top > top - 1 && bar.bottom <= bottom;
      });
    // With no scroll, for a comment of one line.
    expect(await isInView()).toBe(true);
    const work = await place(workSide(page));
    await comment(page).fill('One line.');
    expect(await isInView()).toBe(true);
    await comment(page).fill('One line.\nA second.\nA third.');
    expect(await place(workSide(page))).toEqual(work);
    await card(page, INQUIRY)
      .locator('h3')
      .evaluate(each => each.scrollIntoView());
    expect(await isInView()).toBe(true);
    // The message with Undo is over the work, and over no level.
    // The one chosen: a press takes it off, which is said.
    await level(page, INQUIRY, 'Developing').click();
    const message = await place(page.getByRole('alert'));
    expect(message.top).toBeGreaterThanOrEqual(work.top);
    expect(message.bottom).toBeLessThanOrEqual(work.bottom);
    expect(message.right).toBeLessThanOrEqual(work.right);
    expect(message.left).toBeGreaterThanOrEqual(work.left);
  });

test('beside the name is where the student comes among those ‹ and › go through, read out with the name', async ({
  page,
}) => {
  await openGrader(page, NOOR, RUBRIC);
  const whose = nameShown(page).locator('..');
  await expect(whose).toHaveAttribute('aria-live', 'polite');
  await expect(whose).toHaveText(/^Noor Al-Rashid2 of \d\d$/);
  await draft(page);
  await step(page, 'Next').click();
  await draft(page);
  await show(page).click();
  await page.getByRole('menuitemradio', { name: /^To Return/ }).click();
  const count = whose.locator('span');
  await expect(count).toHaveText(/^\d of \d+$/);
  const before = await count.innerText();
  await fromMenu(page, 'Return');
  // Returned and still open, it counts until ‹ or ›.
  await expect(count).toHaveText(before);
});

/** The last two have long names and work in on paper, the longest chip a student alone has. A link may be in from the
    rest, so they have none. */
const withPaper = page =>
  page.evaluate(() => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const work = JSON.parse(localStorage.getItem('gb-student-work-sci8'));
    work.assessments.find(each => each.id === 'sci8a4').takes_link = true;
    const one = work.submissions.find(each => each.assessment_id === 'sci8a4');
    for (const student of students.filter(({ lastName }) => ['Wong', 'Zhao'].includes(lastName))) {
      Object.assign(student, { firstName: 'Jaswinder-Alexander', preferred: '' });
      work.submissions.push({ ...one, id: `demo-sub-${student.id}-paper`, enrollment_id: student.id, on_paper: true });
    }
    localStorage.setItem('gb-students-sci8', JSON.stringify(students));
    localStorage.setItem('gb-student-work-sci8', JSON.stringify(work));
  });

for (const font of FONTS)
  test(`on a phone the name has its own line, and ‹, › and Done never move or go under anything, ${font} font`, async ({
    page,
  }) => {
    await withPaper(page);
    await openLong(page);
    await (await cell(page, 'Cece Adeyemi', CHECKLISTS)).click();
    await page.setViewportSize({ width: 400, height: 720 });
    await useFont(page, font);
    const bar = grader(page).locator('header');
    const [back, next] = [step(page, 'Previous'), step(page, 'Next')];
    const still = [back, next, bar.getByRole('button', { name: 'Done' })];
    const chip = bar.getByRole('button', { name: /^(Handed In|Not In)/ });
    const edges = part => part.evaluate(each => each.getBoundingClientRect().toJSON());
    /** At its middle, and near each edge and corner. */
    const isOnTop = part =>
      part.evaluate(each => {
        const { left, top, width, height } = each.getBoundingClientRect();
        const across = [left + 4, left + width / 2, left + width - 4];
        const down = [top + 4, top + height / 2, top + height - 4];
        return across.every(x => down.every(y => each.contains(document.elementFromPoint(x, y))));
      });
    const at = await Promise.all(still.map(edges));
    const { x, y, height } = await edges(nameShown(page));
    const cut = [];
    const chips = [];
    for (let n = 1; n <= 27; n++) {
      const count = bar.getByText(`${n} of 27`, { exact: true });
      await expect(count).toBeVisible();
      expect(await Promise.all(still.map(edges)), `student ${n}`).toEqual(at);
      expect(await edges(nameShown(page)), `student ${n}`).toMatchObject({ x, y, height });
      expect((await edges(count)).y).toBeGreaterThanOrEqual(y + height);
      expect(await Promise.all(still.map(isOnTop)), `student ${n}`).toEqual([true, true, true]);
      const isCut = await nameShown(page).evaluate(each => each.scrollWidth > each.clientWidth);
      if (isCut) cut.push(await nameShown(page).innerText());
      chips.push((await chip.count()) ? await chip.getAttribute('aria-label') : '');
      // Low on it, which is beside the chip.
      if (n < 27) await next.click({ position: { x: 6, y: height + 6 } });
    }
    expect((await edges(bar)).height).toBeLessThanOrEqual(49);
    expect(chips.slice(-2)).toEqual(['Handed In on Paper', 'Handed In on Paper']);
    expect(chips).toContain('');
    // Only the long names give way, and on their own line.
    if (font === 'page')
      expect(cut).toEqual([
        'Hannah-Alexandrina Berg',
        'Jaswinder-Alexander Gill',
        'Jaswinder-Alexander Wong',
        'Jaswinder-Alexander Zhao',
      ]);

    // The least room of all: To Return in Show too.
    await level(page, INQUIRY, 'Emerging').click();
    await show(page).click();
    await page.getByRole('menuitemradio', { name: /^To Return/ }).click();
    await expect(show(page)).toHaveText(/^To Return/);
    await expect(chip).toBeVisible();
    expect(await Promise.all(still.map(isOnTop))).toEqual([true, true, true]);
    expect((await edges(chip)).right).toBeLessThanOrEqual((await edges(next)).left);
  });

/** In a group's bar: what is over something else, and what is cut with nothing to say so. */
const barFaults = page =>
  grader(page)
    .locator('header')
    .evaluate(bar => {
      const box = part => part.getBoundingClientRect();
      const isSeen = part => getComputedStyle(part).visibility !== 'hidden';
      const [name, count] = [bar.querySelector('p'), bar.querySelector('p + span')];
      const line = bar.querySelector('[data-name]').parentElement;
      const names = [...line.querySelectorAll('[data-name], button')].filter(isSeen);
      const others = [...bar.querySelectorAll('button')].filter(each => isSeen(each) && !line.contains(each));
      const parts = [name, count, line, ...others];
      const faults = [];
      for (const [at, one] of parts.entries())
        for (const other of parts.slice(at + 1)) {
          const [a, b] = [box(one), box(other)];
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (across > 0.5 && down > 0.5) faults.push(`${one.textContent} is over ${other.textContent}`);
        }
      for (const each of names) if (box(each).right > box(line).right + 0.5) faults.push(`${each.textContent} is cut`);
      for (const each of [name, count])
        if (each.scrollWidth > each.clientWidth) faults.push(`${each.textContent} is cut`);
      const last = names.at(-1).textContent;
      const shown = names.filter(each => each.matches('[data-name]')).length;
      const rest = Number(/\d+/.exec(last)?.[0] ?? 0);
      if (shown + rest !== 8) faults.push(`${shown} and ${last} are not all 8`);
      if (box(bar).height !== 48) faults.push(`${box(bar).height} high`);
      return faults;
    });

for (const font of FONTS)
  test(`a group’s students are named at the top at any width, over nothing and not cut, ${font} font`, async ({
    page,
  }) => {
    await (await cell(page, NOOR, GROUP)).click();
    // Two wait to be returned, so To Return has a count too.
    await level(page, 'Research Quality', 'Proficient').click();
    await grader(page).getByRole('button', { name: 'Next', exact: true }).click();
    await level(page, 'Research Quality', 'Proficient').click();
    await step(page, 'Previous').click();
    await expect(nameShown(page)).toHaveText(/^Group/);
    await useFont(page, font);
    const look = async showing => {
      for (const width of [390, 400, 480, 600, 601, 620, 660, 690, 744, 820, 900, 901, 1024, 1280, 1680]) {
        await page.setViewportSize({ width, height: 720 });
        await expect.poll(() => barFaults(page), `${width} wide, on ${showing}`).toEqual([]);
      }
    };
    await look('All');
    // The least room of all.
    await show(page).click();
    await page.getByRole('menuitemradio', { name: /^To Return/ }).click();
    await expect(show(page)).toHaveText(/^To Return/);
    await look('To Return');
  });

for (const [width, font] of SIZES)
  test(`a revision not graded yet says so beside the grey Return, once, ${width} wide, ${font} font (Q2)`, async ({
    page,
  }) => {
    await openLong(page);
    await (await cell(page, 'Jaswinder-Alexander Gill', 'Cell Microscope Lab')).click();
    await page.setViewportSize({ width, height: 720 });
    await useFont(page, font);
    await expect(foot(page)).toContainText('The revision isn’t graded yet.');
    // Return, or Return & Next once there is a grade to return.
    const button = foot(page).getByRole('button', { name: /^Return( & Next)?$/ });
    await expect(button).toHaveText('Return');
    await expect(button).toBeDisabled();
    await expect(button).toHaveAccessibleDescription('');
    const grey = await button.boundingBox();
    await step(page, 'Next').click();
    await level(page, INQUIRY, 'Emerging').click();
    await expect(foot(page)).toContainText('Saved. Not returned yet.');
    const next = await button.boundingBox();
    expect([grey.y, grey.x + grey.width]).toEqual([next.y, next.x + next.width]);
  });

for (const [width, font] of SIZES)
  test(`with no work the message is under the bar and over no criterion, where Tab finds its Undo, ${width} wide, ${font} font`, async ({
    page,
  }) => {
    // It comes to rest at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openGrader(page, HANNAH, RUBRIC);
    await page.setViewportSize({ width, height: 720 });
    await useFont(page, font);
    await level(page, FIRST, 'Developing').click();
    const undo = page.getByRole('alert').getByRole('button', { name: 'Undo' });
    const parts = [page.getByRole('alert'), grader(page).locator('header'), card(page, FIRST).locator('h3')];
    const [message, bar, name] = await Promise.all(parts.map(part => part.boundingBox()));
    expect(message.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(message.y + message.height).toBeLessThanOrEqual(name.y);
    expect(message.x).toBeGreaterThanOrEqual(bar.x + 12);
    expect(message.x + message.width).toBeLessThanOrEqual(bar.x + bar.width - 12);
    await comment(page).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(undo).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(comment(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(undo).toHaveCount(0);
    await expect(comment(page)).toBeFocused();
  });

test('with Reduce Motion the message fades in where it stays, and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openGrader(page, HANNAH, RUBRIC);
  // Held at its first moment: a slow machine had finished the fade before it could be asked for.
  await page.addStyleTag({ content: '[role=alert] { animation-play-state: paused !important }' });
  await level(page, FIRST, 'Developing').click();
  await expect(page.getByRole('alert')).toBeVisible();
  const moved = await page.getByRole('alert').evaluate(each => {
    const [fade] = each.getAnimations();
    const from = each.getBoundingClientRect().y;
    fade.finish();
    return each.getBoundingClientRect().y - from;
  });
  expect(moved).toBe(0);
});

test('Ctrl+Enter saves the box being typed in and returns, but only a grade that already waits (Q2 Q6)', async ({
  page,
}) => {
  await (await cell(page, HANNAH, GROUP)).click();
  await expect(foot(page).getByRole('button', { name: 'Return', exact: true })).toBeDisabled();
  await comment(page).pressSequentially('A start');
  await page.keyboard.press('Control+Enter');
  await expect(nameShown(page)).toHaveText(HANNAH);
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
  await rowButton(page, 'Research Quality').click();
  await page.keyboard.type('Two good sources');
  await page.keyboard.press('Control+Enter');
  await expect(nameShown(page)).toHaveText('Liam Chen');
  await step(page, 'Previous').click();
  await expect(foot(page)).toContainText('Returned');
  await expect(card(page, 'Research Quality')).toContainText('Two good sources');
});

test('a double click returns the grade on the page, not the next student’s too', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  await step(page, 'Next').click();
  await draft(page);
  await step(page, 'Previous').click();
  await returnNext(page).dblclick();
  await expect(nameShown(page)).toHaveText(SAM);
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
});

test('the second press of a double click counts on a level’s own − and +, which come up under it', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  const press = async (button, clickCount) => {
    await button.hover();
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
  };
  const [picked, lower] = [level(page, FIRST, 'Extending'), sign(page, FIRST, 'Low Extending')];
  await press(picked, 1);
  await press(lower, 2);
  await expect(lower).toHaveAttribute('aria-pressed', 'true');
});

test('a double click in the foot’s menu leaves the Grader open, on a large screen too', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await draft(page);
  for (const [opens, line] of [
    ['More Ways to Return', 'Return'],
    [/^Returned [A-Z]/, 'Take Back'],
  ]) {
    await foot(page).getByRole('button', { name: opens, exact: true }).click();
    const item = page.getByRole('menuitem', { name: line, exact: true });
    const [menu, all] = await Promise.all([item.boundingBox(), grader(page).boundingBox()]);
    expect(menu.y + menu.height).toBeLessThan(all.y + all.height);
    await item.dblclick();
    await expect(item).toHaveCount(0);
    await expect(nameShown(page)).toHaveText(HANNAH);
  }
  // A second press beside the Grader counts for nothing either.
  await page.mouse.move(10, 700);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(nameShown(page)).toHaveText(HANNAH);
});

test('Show counts who waits, keeps ‹ and › to them, and goes back to All when they run out (C1 C5 C6)', async ({
  page,
}) => {
  const choose = async name => {
    await show(page).click();
    await page.getByRole('menuitemradio', { name }).click();
  };
  await openGrader(page, NOOR, RUBRIC);
  const all = await show(page).textContent();
  await show(page).click();
  await expect(page.getByRole('menuitemradio', { name: 'To Return' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await draft(page);
  await step(page, 'Next').click();
  await step(page, 'Next').click();
  await draft(page);
  await step(page, 'Next').click();
  await choose('To Return');
  await expect(show(page)).toHaveText('To Return 2');
  await expect(nameShown(page)).toHaveText(NOOR);
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(SAM);
  await returnNext(page).click();
  // The last of them: it stays, and Noor is still behind it.
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  await expect(show(page)).toHaveText('To Return 1');
  await step(page, 'Previous').click();
  await returnNext(page).click();
  await expect(show(page)).toHaveText(all);
  // A grade given after that doesn't take the page back to it.
  await draft(page);
  await expect(show(page)).toHaveText(all);
});

test('with a criterion blank every way to return asks first, going back returns nothing, and Return Anyway returns it (L5 Q11)', async ({
  page,
}) => {
  await openGrader(page, HANNAH, RUBRIC);
  // Pressed again, a level comes off.
  await card(page, FIRST).getByRole('group', { name: 'Level' }).locator('[aria-pressed=true]').first().click();
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
  const graded = (await saved(page, HANNAH, RUBRIC)).scores;
  const returnAll = async () => {
    await show(page).click();
    await page.getByRole('menuitem', { name: 'Return 1 Graded' }).click();
  };
  for (const press of [
    () => returnNext(page).click(),
    () => page.keyboard.press('ControlOrMeta+Enter'),
    () => fromMenu(page, 'Return'),
    returnAll,
  ]) {
    await press();
    await expect(question(page)).toContainText('Variable Identification isn’t scored yet.');
    await answer(page, 'Cancel');
    await expect(question(page)).toHaveCount(0);
    await expect(nameShown(page)).toHaveText(HANNAH);
  }
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await expect(foot(page)).toContainText('Saved. Not returned yet.');

  await returnNext(page).click();
  await answer(page, 'Return Anyway');
  await expect(nameShown(page)).toHaveText(SAM);
  // Sam's has every criterion, so it goes with no question.
  await draft(page);
  await returnNext(page).click();
  await expect(question(page)).toHaveCount(0);
  await openGradebook(page);
  for (const who of [HANNAH, SAM]) {
    await openGrader(page, who, RUBRIC);
    await expect(foot(page).getByRole('button', { name: /^Returned [A-Z]/ })).toBeVisible();
    await grader(page).getByRole('button', { name: 'Done' }).click();
  }
  expect((await saved(page, HANNAH, RUBRIC)).scores).toEqual(graded);
});

test('⌘Return pressed again at once doesn’t answer the question it opened, and pressed later it does (Q6 Q11)', async ({
  page,
}) => {
  await openGrader(page, HANNAH, RUBRIC);
  await card(page, FIRST).getByRole('group', { name: 'Level' }).locator('[aria-pressed=true]').first().click();
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
  const quickly = async key => {
    for (let press = 0; press < 3; press++) {
      await page.keyboard.press(key);
      await page.waitForTimeout(120);
    }
  };
  await quickly('ControlOrMeta+Enter');
  // Long enough for one that did answer to have gone on to the next student.
  await page.waitForTimeout(1500);
  await expect(question(page)).toContainText('Variable Identification isn’t scored yet.');
  await expect(nameShown(page)).toHaveText(HANNAH);
  await page.keyboard.press('Escape');
  await expect(foot(page)).toContainText('Saved. Not returned yet.');

  // From the button itself, by Enter.
  await returnNext(page).focus();
  await quickly('Enter');
  await page.waitForTimeout(1500);
  await expect(question(page)).toBeVisible();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(SAM);

  await card(page, FIRST).getByRole('group', { name: 'Level' }).locator('[aria-pressed=true]').first().click();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(question(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(question(page)).toHaveCount(0);
  await expect(nameShown(page)).not.toHaveText(SAM);
});

test('Return N Graded asks, names who gets one, and returns them (Q17 Q18 A18)', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  await step(page, 'Next').click();
  await draft(page);
  const press = async name => {
    await show(page).click();
    await page.getByRole('menuitem', { name }).click();
  };
  await press('Return 2 Graded');
  await expect(question(page)).toContainText('Return 2 Grades Now?');
  await expect(question(page)).toContainText(/Hannah.* and Sam/);
  await answer(page, 'Cancel');
  await expect(returnNext(page)).toBeVisible();
  await press('Return 2 Graded');
  await answer(page, 'Return 2 Graded');
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  await step(page, 'Previous').click();
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  // Only the grade on the page: nothing to ask.
  await level(page, FIRST, 'Extending').click();
  await press('Return 1 Graded');
  await expect(question(page)).toHaveCount(0);
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
});

test('Take Back gives one student’s six seconds to undo (Q21 Q22)', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  await fromMenu(page, 'Return');
  await fromMenu(page, 'Take Back');
  const told = page.getByText('Taking back from Hannah');
  await expect(told).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(told).toHaveCount(0);
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  await fromMenu(page, 'Take Back');
  await expect(told).toBeVisible();
  await expect(told).toHaveCount(0, { timeout: 10_000 });
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
  await expect(foot(page)).not.toContainText('still sees');
});

test('⌘Z while a grade is on its way back leaves it returned (Q22)', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  await fromMenu(page, 'Return');
  await fromMenu(page, 'Take Back');
  const told = page.getByText('Taking back from Hannah');
  await expect(told).toBeVisible();
  await card(page, SECOND).focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(told).toHaveCount(0);
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  await page.waitForTimeout(7000);
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
});

test('a group’s Take Back asks first, naming them (Q12 Q23)', async ({ page }) => {
  await (await cell(page, NOOR, GROUP)).click();
  await level(page, 'Research Quality', 'Proficient').click();
  // Its work is a recording, so Return says how many it goes to.
  await fromMenu(page, 'Return 8');
  // Two of its three criteria are blank.
  await answer(page, 'Return Anyway');
  await fromMenu(page, 'Take Back');
  await expect(question(page)).toContainText(/Take Back \d Grades\?/);
  await expect(question(page)).toContainText('Noor');
  await expect(question(page)).toContainText('Mateo');
  await answer(page, 'Cancel');
  await expect(foot(page)).toContainText(/Returned [A-Z]/);
  await fromMenu(page, 'Take Back');
  await question(page)
    .getByRole('button', { name: /^Take Back \d$/ })
    .click();
  await expect(foot(page)).toContainText('Saved. Not returned yet.');
});

test('Show and the ▾ go round by keyboard, and give it back, to the ▾ in their place after a return (T11)', async ({
  page,
}) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  const more = foot(page).getByRole('button', { name: 'More Ways to Return' });
  for (const [opens, role] of [
    [show(page), 'menuitemradio'],
    [more, 'menuitem'],
  ]) {
    await opens.press('Enter');
    const all = page.getByRole('menu').locator(`[role^=menuitem]:not([aria-disabled=true])`);
    await expect(page.getByRole('menu').getByRole(role).first()).toBeVisible();
    await page.keyboard.press('End');
    await expect(all.last()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(all.first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(all.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(all.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(opens).toBeFocused();
  }
  await more.press('Enter');
  await page.keyboard.press('Enter');
  const returned = foot(page).getByRole('button', { name: /^Returned [A-Z]/ });
  await expect(returned).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Take Back' }).press('Enter');
  // While it can still be undone there is no ▾: its words have the keyboard, and Return for Revision is next.
  await expect(returned).toHaveCount(0);
  await expect(
    foot(page)
      .getByRole('status')
      .filter({ hasText: /^Returned [A-Z]/ }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(foot(page).getByRole('button', { name: 'Return for Revision' })).toBeFocused();
});

test('a line written to one student alone is under their name, to read (N6 in part)', async ({ page }) => {
  await openGradebook(page, () => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const { id } = read('gb-students-sci8').find(each => each.firstName === 'Hannah');
    const work = read('gb-assessments-sci8').find(each => each.title === 'Circuit Design Challenge');
    const scores = read('gb-scores-sci8');
    for (const each of scores[id]) if (each.assessmentId === work.id) each.critOwn = 'You led this.';
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  await openGrader(page, HANNAH, RUBRIC);
  await expect(card(page, FIRST)).toContainText('Hannah Only: You led this.');
  await step(page, 'Next').click();
  await expect(card(page, FIRST)).not.toContainText('Only:');
});

test('a row’s comment saves when left and stays when its level is undone (L7 N1 N2 N3 N4 N7)', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  const before = (await saved(page, HANNAH, RUBRIC)).scores;
  await rowButton(page, FIRST).click();
  await expect(rowBox(page, FIRST)).toBeFocused();
  await page.keyboard.type('  Name every variable ');
  await rowButton(page, SECOND).click();
  await expect(rowBox(page, FIRST)).toHaveValue('Name every variable');
  await page.keyboard.type('Add the safety steps');
  await page.keyboard.press('Escape');
  await level(page, FIRST, 'Emerging').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await saved(page, HANNAH, RUBRIC)).scores).toEqual(before);
  await expect(rowBox(page, FIRST)).toHaveValue('Name every variable');
  await rowButton(page, FIRST).click();
  await expect(rowBox(page, FIRST)).toHaveCount(0);

  // The next student's are shut and empty, and these are still there when the page is opened again.
  await step(page, 'Next').click();
  await expect(rowBox(page, SECOND)).toHaveCount(0);
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await card(page, FIRST).getByText('Name every variable').click();
  await expect(rowBox(page, FIRST)).toBeFocused();
  await page.keyboard.type(' twice');
  await expect(rowBox(page, FIRST)).toHaveValue('Name every variable twice');
  await rowBox(page, FIRST).fill('');
  await rowButton(page, FIRST).click();
  await expect(card(page, FIRST)).not.toContainText('Name every variable');
  await expect(card(page, SECOND)).toContainText('Add the safety steps');
});

test('a row’s comment can come before any level, marks its button, and stays as levels come and go (N2 N4)', async ({
  page,
}) => {
  const row = 'Research Quality';
  await (await cell(page, HANNAH, GROUP)).click();
  const look = () => rowButton(page, row).evaluate(each => getComputedStyle(each).backgroundColor);
  const plain = await look();
  await rowButton(page, row).click();
  await page.keyboard.type('Name your sources');
  await rowButton(page, row).click();
  await comment(page).hover();
  expect(await look()).not.toBe(plain);
  await expect(card(page, row)).toContainText('Name your sources');
  await expect(card(page, row).locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(foot(page)).toContainText('Not Graded');
  for (const name of ['Developing', 'Proficient']) {
    await level(page, row, name).click();
    await expect(level(page, row, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page, row)).toContainText('Name your sources');
  }
  // Again clears it.
  await level(page, row, 'Proficient').click();
  await expect(card(page, row).locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(card(page, row)).toContainText('Name your sources');
});

test('Take Back is in a Draft’s ▾ too, and nowhere in a class that holds no grades (Q21)', async ({ page }) => {
  await openGrader(page, HANNAH, RUBRIC);
  await draft(page);
  await fromMenu(page, 'Return');
  await expect(foot(page).getByRole('button', { name: /^Returned [A-Z]/ })).toBeVisible();
  await level(page, FIRST, 'Proficient').click();
  await expect(foot(page)).toContainText('still sees');
  await fromMenu(page, 'Take Back');
  await expect(page.getByText('Taking back from Hannah')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(foot(page)).toContainText('still sees');

  // Returned as the class stops holding: a Draft left from before still waits (Q3).
  await fromMenu(page, 'Return');
  await expect(foot(page).getByRole('button', { name: /^Returned [A-Z]/ })).toBeVisible();
  await openGradebook(page, () => {
    for (const [key, text] of Object.entries(localStorage))
      localStorage.setItem(key, text.replace('"return_grades":"on_return"', '"return_grades":"on_save"'));
  });
  await openGrader(page, HANNAH, RUBRIC);
  await expect(foot(page)).toContainText('Grade');
  // Nothing waits for a Return there: only another try can be asked for (R1).
  await expect(foot(page).getByRole('button')).toHaveText(['Return for Revision']);
});

test('a single-point row has Work On and Went Beyond, and Missing takes neither (L18 N5)', async ({ page }) => {
  await openGrader(page, HANNAH, SINGLE_POINT);
  const row = 'Results & Discussion';
  await rowBox(page, row, 'Work On:').fill('Say why');
  await rowBox(page, row, 'Went Beyond:').fill('A second trial');
  await step(page, 'Next').click();
  await expect(rowBox(page, row, 'Work On:')).not.toHaveValue('Say why');
  await step(page, 'Previous').click();
  await expect(rowBox(page, row, 'Work On:')).toHaveValue('Say why');
  await expect(rowBox(page, row, 'Went Beyond:')).toHaveValue('A second trial');
  await status(page, 'Missing').click();
  await expect(rowBox(page, row, 'Work On:')).toBeDisabled();
});
