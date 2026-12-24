// Changing what the rebuilt Observations page lists (features/observations/): the class list's days, the edit window,
// Delete with Undo, follow-ups and links. Each test names the lines of docs/plans/observations-bulletins-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const editing = page => page.getByRole('dialog', { name: /^Edit observation for/ });
const words = page => editing(page).getByRole('textbox', { name: 'Observation text' });
const following = page => page.getByRole('dialog', { name: /Follow.Up/ });
const NOTE = { text: 'Led the lab', sentiment: 'strength', dims: ['respect'] };

/** Two students' notes, in place of the class's own, so many days ago. */
async function openWith(page, ...notes) {
  await openDemo(page);
  const names = await page.evaluate(all => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8')).slice(0, 2);
    const made = all.map(({ who = 0, days = 0, ...each }, i) => {
      const at = new Date(Date.now() - days * 86_400_000);
      return [who, { id: `made${i}`, dims: [], created: at.toISOString(), date: at.toLocaleDateString('sv'), ...each }];
    });
    const of = who => made.filter(([is]) => is === who).map(([, note]) => note);
    localStorage.setItem(
      'gb-quick-obs-sci8',
      JSON.stringify(Object.fromEntries(students.map(({ id }, i) => [id, of(i)]))),
    );
    return students.map(({ id }) => id);
  }, notes);
  await page.goto(NEW_APP + '/observations');
  await expect(cards(page)).toHaveCount(notes.length);
  return names;
}

test('the class list has the days since each was observed, and can keep only the overdue (B1 B2 B5 B6 B7 B8 L1)', async ({
  page,
}) => {
  await openWith(page, { ...NOTE, days: 12 }, { ...NOTE, who: 1, days: 1 });
  const days = roster(page).locator('[title^="Last observed"], [title="Not observed yet"]');
  await expect(days).toHaveCount(27);
  await expect(roster(page).getByTitle('Last observed 12 days ago')).toHaveText('12d');
  await expect(roster(page).getByRole('button', { name: /^Grades beside/ })).toHaveCount(0);

  const overdue = roster(page).getByRole('button', { name: /^Not Observed in 3\+ Weeks/ });
  await expect(overdue).toContainText('25');
  const observed = roster(page).getByRole('link').filter({ hasText: '12d' });
  await observed.click();
  await overdue.press('Enter');
  await expect(overdue).toBeFocused();
  await expect(roster(page).getByRole('listitem')).toHaveCount(26); // the one picked stays
  await overdue.click();
  await expect(roster(page).getByRole('listitem')).toHaveCount(27);

  await roster(page).getByRole('link').first().click();
  await page.keyboard.press('ArrowDown');
  await expect(roster(page).getByRole('link').nth(1)).toBeFocused();
  await expect(roster(page).getByRole('link').nth(1)).toHaveAttribute('aria-current', 'true');
});

test('a card opens to change, and nothing is saved until Save (F13 G1 G2 G5 G6 G8 G10 G11 G15 L2)', async ({
  page,
}) => {
  await openWith(page, NOTE);
  await card(page, 'Led the lab').click(); // anywhere on it
  await expect(words(page)).toBeFocused();
  await page.keyboard.type(' again');
  await page.mouse.click(5, 5);
  await expect(words(page)).toHaveValue('Led the lab again'); // a click outside loses nothing
  await button(editing(page), 'Growth').click();
  await button(editing(page), '+ Add Tag').click();
  await page.keyboard.press('Escape');
  await expect(editing(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editing(page)).toHaveCount(0);
  await expect(card(page, 'Led the lab again')).toHaveCount(0);

  const open = page.getByRole('button', { name: /^Edit observation for/ });
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await button(editing(page), 'Growth').click();
  await button(editing(page), 'Remove Respect').click();
  await button(editing(page), 'Context').click();
  await page
    .getByRole('option', { name: 'Discussion' })
    .or(page.getByRole('menuitemradio', { name: 'Discussion' }))
    .click();
  await words(page).fill('Led the lab well');
  await page.keyboard.press('Enter');
  await expect(editing(page)).toHaveCount(0);
  const changed = card(page, 'Led the lab well');
  await expect(changed).toContainText('Discussion');
  await expect(changed).toContainText('Growth');
  await expect(changed).not.toContainText('Respect');
});

test('a private note’s words wait for Show in its window too', async ({ page }) => {
  await openWith(page, {
    ...NOTE,
    text: 'Secret',
    sentiment: 'concern',
    followUps: [{ id: 'f', kind: null, text: 'Hush' }],
  });
  await page.getByRole('button', { name: /^Edit observation for/ }).press('Enter');
  await expect(editing(page)).toContainText('Hidden on screen.');
  expect(await page.content()).not.toMatch(/Secret|Hush/);
  await editing(page).getByRole('button', { name: /^Show/ }).click();
  await expect(words(page)).toHaveValue('Secret');
  await expect(editing(page)).toContainText('Hush');
});

test('Delete takes a card away with Undo on every page, and closing the tab deletes it (B4 J1 J2 J3 F12)', async ({
  page,
}) => {
  await openWith(page, { ...NOTE, days: 12 }, { ...NOTE, who: 1, text: 'Stays' });
  const kept = () => page.evaluate(() => localStorage.getItem('gb-quick-obs-sci8').includes('Led the lab'));
  await card(page, 'Led the lab').hover();
  await button(card(page, 'Led the lab'), 'Delete observation').click();
  await expect(cards(page)).toHaveCount(1);
  await expect(roster(page).getByText('12d')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', { name: 'Bulletins', exact: true }).click();
  await expect(page.getByText('Observation deleted')).toBeVisible();
  await button(page, 'Undo').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Observations', exact: true }).click();
  await expect(cards(page)).toHaveCount(2);

  await button(card(page, 'Led the lab'), 'Delete observation').click();
  await expect(cards(page)).toHaveCount(1);
  expect(await kept()).toBe(true);
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  expect(await kept()).toBe(false);
});

test('follow-ups are added, listed, changed and deleted, and Resolved closes a concern (H1 H2 H3 H4 H5 H6 H8 H9 H10 H14 J4)', async ({
  page,
}) => {
  await openWith(page, { ...NOTE, text: 'Late again', sentiment: 'concern' });
  const [it] = [cards(page).first()];
  await it.getByRole('button', { name: /^Show/ }).click();
  await button(it, '+ Follow Up').click();
  await expect(button(following(page), 'Called Home')).toBeFocused();
  await expect(button(following(page), 'Save')).toBeDisabled();
  await button(following(page), 'Called Home').click();
  await page.keyboard.type('Left a message');
  await page.keyboard.press('Enter');
  await expect(following(page)).toHaveCount(0);
  await expect(button(it, '+ Follow Up')).toBeFocused();
  await expect(it.getByRole('button', { name: /^1 Follow-Up · Last/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(it).toContainText('Called HomeLeft a message');

  const concerns = page.getByRole('button', { name: /^Open Concerns/ });
  await concerns.click();
  await button(it, '+ Follow Up').click();
  await button(following(page), 'Resolved').click();
  await button(following(page), 'Save').click();
  await expect(it.getByTitle('This concern has a Resolved follow-up')).toBeVisible(); // it stays until the next filter
  await page.getByRole('button', { name: 'All', exact: true }).click();

  await it
    .getByRole('button', { name: /Resolved/ })
    .last()
    .click();
  await button(following(page), 'Delete').click();
  await expect(page.getByRole('alertdialog')).toContainText('It is taken off the observation for good.');
  await button(page.getByRole('alertdialog'), 'Delete').click();
  await expect(it.getByRole('button', { name: /^1 Follow-Up/ })).toBeVisible();

  await button(it, 'Delete observation').click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete this observation and its follow-up?');
  await button(page.getByRole('alertdialog'), 'Delete').click();
  await expect(cards(page)).toHaveCount(0);
});

test('a link picks a student, or opens a note however far down it is (A5 A6)', async ({ page }) => {
  const old = Array.from({ length: 60 }, (_, i) => ({ ...NOTE, text: `Note ${i}`, days: i }));
  await openDemo(page);
  const [, ben] = await openWith(page, ...old.slice(0, 2), { ...NOTE, who: 1, text: 'About Ben' });
  await page.goto(`${NEW_APP}/observations?course=sci8&student=${ben}`);
  await expect(cards(page)).toHaveCount(1);
  await expect(page).toHaveURL(NEW_APP + '/observations');
  await expect(
    page.getByRole('region', { name: 'Add Observation' }).getByRole('button', { name: /^Remove/ }),
  ).toHaveCount(1);

  await page.evaluate(all => {
    const [{ id }] = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const made = all.map(({ days, ...each }, i) => ({
      id: `old${i}`,
      created: new Date(Date.now() - days * 86_400_000).toISOString(),
      ...each,
    }));
    localStorage.setItem('gb-quick-obs-sci8', JSON.stringify({ [id]: made }));
  }, old);
  await page.goto(`${NEW_APP}/observations?ob=old58`);
  await expect(card(page, 'Note 58')).toBeInViewport();
  await expect(card(page, 'Note 58')).toHaveAttribute('data-revealed', 'true');
});

test('the edit window and a follow-up pass the accessibility check, but for the colours that wait on the owner', async ({
  page,
}) => {
  await openWith(page, NOTE);
  await page.getByRole('button', { name: /^Edit observation for/ }).press('Enter');
  await button(editing(page), '+ Follow Up').click();
  await expect(following(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules('color-contrast')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
});

const stored = (page, key) => page.evaluate(name => JSON.parse(localStorage.getItem(name)), key);
const notesKept = async page => Object.values(await stored(page, 'gb-quick-obs-sci8')).flat();
const noteBox = page => page.getByRole('region', { name: 'Add Observation' }).getByRole('textbox');

test('a note the filters leave out is saved, and shown once they are cleared (C9)', async ({ page }) => {
  await openWith(page, NOTE);
  await button(cards(page).first(), 'Filter by Strength').click();
  await noteBox(page).fill('@Cece Needs a hand !growth ');
  await noteBox(page).press('End');
  await page.keyboard.press('Enter');
  await expect(noteBox(page)).toHaveValue('');
  expect((await notesKept(page)).map(({ sentiment }) => sentiment).sort()).toEqual(['growth', 'strength']);
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole('button', { name: /^Remove Filter/ }).click();
  await expect(card(page, 'Needs a hand')).toHaveCount(1);
});

test('Flag on a concern from this page’s box flags the student, and Undo takes it off (C13)', async ({ page }) => {
  const [cece] = await openWith(page, NOTE);
  const isFlagged = async () => Boolean((await stored(page, 'gb-flags-sci8'))?.[cece]);
  expect(await isFlagged()).toBe(false);
  await noteBox(page).pressSequentially('@Cece !concern Left early');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Flag Cece/ }).click();
  await expect.poll(isFlagged).toBe(true);
  await expect(roster(page).getByRole('link', { name: /Cece/ }).getByRole('img', { name: 'Flagged' })).toBeVisible();
  await expect(page.getByText('Cece flagged')).toBeVisible();
  await button(page, 'Undo').click();
  await expect.poll(isFlagged).toBe(false);
});

test('a follow-up saved in the edit window stays when the edit is cancelled (H11)', async ({ page }) => {
  await openWith(page, NOTE);
  await page.getByRole('button', { name: /^Edit observation for/ }).press('Enter');
  await expect(editing(page)).toContainText('None yet.');
  await words(page).fill('Never saved');
  await button(editing(page), '+ Follow Up').click();
  await button(following(page), 'Called Home').click();
  await button(following(page), 'Save').click();
  await button(editing(page), 'Cancel').click();
  const [note] = await notesKept(page);
  expect(note).toMatchObject({ text: 'Led the lab', followUps: [{ kind: 'called_home' }] });
});

test('the same window changes and deletes a note from the student’s own page (G16)', async ({ page }) => {
  const [cece] = await openWith(page, NOTE);
  await page.goto(`${NEW_APP}/student?id=${cece}&course=sci8&tab=evidence`);
  const open = page.getByRole('button', { name: /^Edit observation for/ });
  await open.first().press('Enter');
  await words(page).fill('Led the lab well');
  await button(editing(page), 'Save').click();
  await expect(card(page, 'Led the lab well').first()).toBeVisible();
  expect((await notesKept(page)).map(({ text }) => text)).toEqual(['Led the lab well']);
  await open.first().press('Enter');
  await button(editing(page), 'Delete').click();
  await expect(open).toHaveCount(0);
  await page.goto(NEW_APP + '/observations'); // loading the app afresh ends Undo
  await expect(page.getByText('No Observations Yet')).toBeVisible();
  expect(await notesKept(page)).toEqual([]);
});

test('a follow-up’s words are on no comment, report or student’s page (H13)', async ({ page }) => {
  const SECRET = 'Zebra call notes';
  const [cece] = await openWith(page, { ...NOTE, followUps: [{ id: 'f', kind: 'called_home', text: SECRET }] });
  await page.getByRole('button', { name: /^1 Follow-Up/ }).click();
  await expect(page.getByText(SECRET)).toBeVisible(); // here, for the teacher
  const says = async () => page.evaluate(() => document.body.innerText);
  await page.goto(`${NEW_APP}/reports?course=sci8&tab=questionnaire&student=${cece}`);
  await page.getByRole('button', { name: /^Observations Only You 1/ }).click();
  await expect(page.getByText('Led the lab').first()).toBeVisible(); // the note is offered to the comment
  expect(await says()).not.toContain(SECRET);
  await page.goto(`${NEW_APP}/reports?course=sci8&tab=progress&student=${cece}`);
  await expect(page.getByRole('button', { name: /Print/ }).first()).toBeVisible();
  expect(await says()).not.toContain(SECRET);
  await page.goto(`${NEW_APP}/student?id=${cece}&course=sci8`);
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(preview).toContainText('My Learning');
  expect(await preview.innerHTML()).not.toContain(SECRET);
});

test('+ Add Tag in the edit window takes several, one press each, and the list ticks them (G5)', async ({ page }) => {
  await openWith(page, NOTE);
  await page.getByRole('button', { name: /^Edit observation for/ }).press('Enter');
  await button(editing(page), '+ Add Tag').click();
  const list = editing(page).getByRole('listbox', { name: 'Tags' });
  for (const name of ['Resilience', 'Collaboration']) await list.getByRole('option', { name, exact: true }).click();
  await expect(list.getByRole('option', { selected: true })).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await button(editing(page), 'Save').click();
  const [{ dims }] = await notesKept(page);
  expect([...dims].sort()).toEqual(['collaboration', 'resilience', 'respect']);
});

test('the edit window keeps Tab inside it, and fades out once with the keyboard back on the card (G12)', async ({
  page,
}) => {
  await openWith(page, NOTE);
  const open = page.getByRole('button', { name: /^Edit observation for/ });
  await open.press('Enter');
  const isInside = () => page.evaluate(() => document.activeElement.closest('[role=dialog]') !== null);
  for (let i = 0; i < 16; i += 1) {
    await page.keyboard.press('Tab');
    expect(await isInside()).toBe(true);
  }
  // It is gone too soon to look at from here, so the page keeps what each fade was.
  await page.evaluate(() => {
    window.__fades = [];
    document.addEventListener('animationstart', ({ target, animationName }) => {
      if (target.matches('[data-exiting]')) window.__fades.push(/leave/.test(animationName));
    });
  });
  await words(page).fill('Left as it was');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(editing(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__fades)).toEqual([true]);
  // The next one opens on its own words.
  await page.keyboard.press('Enter');
  await expect(words(page)).toHaveValue('Led the lab');
});

test('the words’ box is 104 px and grows to 280, and a quoted note says where a change shows (G3 G4)', async ({
  page,
}) => {
  const [cece] = await openWith(page, NOTE);
  await page.evaluate(id => {
    const ratings = JSON.parse(localStorage.getItem('gb-term-ratings-sci8')) ?? {};
    const quoting = term => ({ ...ratings[id]?.[term], mentionObs: ['made0'] });
    ratings[id] = { ...ratings[id], 'term-1': quoting('term-1'), 'term-2': quoting('term-2') };
    localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(ratings));
  }, cece);
  await page.reload();
  await page.getByRole('button', { name: /^Edit observation for/ }).press('Enter');
  await expect(editing(page).getByRole('note')).toHaveText(
    'Quoted in Reports 1 and 2. Changes here show in those reports.',
  );
  const height = async () => Math.round((await words(page).boundingBox()).height);
  await expect.poll(height).toBe(104);
  await words(page).fill('A line.\n'.repeat(8));
  expect(await height()).toBeGreaterThan(104);
  await words(page).fill('A line.\n'.repeat(60));
  expect(await height()).toBe(280);
});

test('a student added or taken off in the box moves neither the list nor the feed (B11)', async ({ page }) => {
  await openWith(page, NOTE, { ...NOTE, who: 1, text: 'About the other' });
  const inBox = page.getByRole('region', { name: 'Add Observation' });
  const picked = roster(page).locator('[aria-current]');
  await roster(page).getByRole('link', { name: /Cece/ }).click();
  await expect(cards(page)).toHaveCount(1);
  await noteBox(page).pressSequentially('@Hannah ');
  await expect(inBox.getByRole('button', { name: 'Remove Hannah Berg' })).toBeVisible();
  await expect(picked).toHaveCount(1);
  await expect(cards(page)).toHaveCount(1);
  await inBox.getByRole('button', { name: 'Remove Cece Adeyemi' }).click();
  await expect(picked).toHaveText([/Cece Adeyemi/]);
  await expect(cards(page)).toHaveCount(1);
});

test('the type block is 74 px, in its type’s colour, or an empty outline with none (F1)', async ({ page }) => {
  await openWith(page, ...['strength', 'growth', 'concern', 'note', null].map(sentiment => ({ ...NOTE, sentiment })));
  const blocks = await cards(page).evaluateAll(all =>
    all.map(({ firstElementChild: block }) => {
      const { width, backgroundColor, borderTopStyle } = getComputedStyle(block);
      return [block.textContent, width, backgroundColor, borderTopStyle];
    }),
  );
  const colour = name =>
    page.evaluate(token => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.color = `var(${token})`;
      return getComputedStyle(probe).color;
    }, name);
  const tokens = { Strength: '--score-3', Growth: '--score-4', Concern: '--score-2', Note: '--obs-note' };
  for (const [name, token] of Object.entries(tokens))
    expect(blocks).toContainEqual([name, '74px', await colour(token), 'none']);
  expect(blocks).toContainEqual(['', '74px', 'rgba(0, 0, 0, 0)', 'dashed']);
});

test('the / menu lists the most used starter first, and Edit My Starters… opens the list (C12 K8)', async ({
  page,
}) => {
  await openWith(page, NOTE);
  await page.evaluate(() => {
    const [key] = Object.keys(localStorage).filter(name => name.startsWith('gb-obs-templates'));
    const rows = JSON.parse(localStorage.getItem(key));
    rows.forEach((row, i) => (row.uses = i === 2 ? 9 : 0));
    localStorage.setItem(key, JSON.stringify(rows));
    sessionStorage.setItem('third', rows[2].text);
  });
  await page.reload();
  const third = await page.evaluate(() => sessionStorage.getItem('third'));
  await noteBox(page).pressSequentially('/');
  const offers = page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');
  await expect(offers.first()).toContainText(third);
  await offers.filter({ hasText: 'Edit My Starters…' }).click();
  await expect(page).toHaveURL(NEW_APP + '/observations/starters');
});

test('typing right after a press on a name keeps that student in the box (B9)', async ({ page }) => {
  await openWith(page, NOTE);
  await page.evaluate(async () => {
    [...document.querySelectorAll('aside li a')].find(({ textContent }) => /Cece/.test(textContent)).click();
    // As soon as the press is drawn, before the page has settled.
    await new Promise(queueMicrotask);
    const box = document.querySelector('main textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, 'Typed at once');
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(noteBox(page)).toHaveValue('Typed at once');
  const inBox = page.getByRole('region', { name: 'Add Observation' });
  await expect(inBox.getByRole('button', { name: 'Remove Cece Adeyemi' })).toBeVisible();
});
