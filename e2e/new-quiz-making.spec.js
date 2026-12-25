// Making and changing a quiz on the rebuilt assessment form (features/quizzes/web/making/). Each test names the lines of
// docs/plans/quizzes-parity.md it holds. What is saved for each kind of question is tests/quiz-making.test.js's.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const quiz = page => page.getByRole('region', { name: 'Quiz', exact: true });
const editor = (page, number) => quiz(page).getByRole('group', { name: `Question ${number}`, exact: true });
const kept = page =>
  page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    const { quizzes } = JSON.parse(localStorage.getItem('gb-quizzes-sci8'));
    const { id, scoreMode, maxPoints } = all.find(({ title }) => title === 'Quiz') ?? {};
    return { id, scoreMode, maxPoints, quiz: quizzes[id] };
  });

test.beforeEach(({ page }, { title }) => (title.startsWith('signed in') ? mockAuth(page) : openDemo(page)));

test('makes a quiz, and saves nothing while a question isn’t finished (A3 A5 A7 A8 B1 B6 B10 B14 C2 C3 D2 D3 D5 L1)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  const first = editor(page, 1);
  await expect(first.getByRole('textbox', { name: 'Question', exact: true })).toBeFocused();
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Points', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Max Points' })).toHaveValue('1');
  await page.getByRole('button', { name: 'Create Assessment' }).click();
  await expect(first).toContainText('Write the question.');
  await expect(first).toContainText('Choose the right answer.');
  await expect(first.getByRole('textbox', { name: 'Question', exact: true })).toBeFocused();
  expect((await kept(page)).id).toBeUndefined();

  await page.keyboard.type('What takes up water?');
  await first.getByRole('textbox', { name: 'Choice A' }).fill('Roots');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Leaves');
  await page.keyboard.press('Enter');
  await expect(first.getByRole('textbox', { name: 'Choice C' })).toBeFocused();
  await page.keyboard.type('Stem');
  await first.getByRole('radio', { name: 'Right answer: Roots' }).click();
  await first.getByRole('button', { name: 'One point more' }).click();
  await expect(page.getByRole('textbox', { name: 'Max Points' })).toHaveValue('2');
  await page.keyboard.press('Escape');
  await expect(quiz(page).locator('[data-row]')).toBeFocused();
  await expect(quiz(page).locator('[data-row]')).toContainText('2 Points');
  await page.getByRole('button', { name: 'Create Assessment' }).click();
  await expect.poll(async () => (await kept(page)).quiz?.questions[0].prompt).toBe('What takes up water?');
  expect(await kept(page)).toMatchObject({
    scoreMode: 'points',
    maxPoints: 2,
    quiz: {
      // What a new quiz starts with.
      quiz: {
        tries: 1,
        shuffle_questions: true,
        shuffle_choices: true,
        shows: 'answers',
        corrections: null,
        after_due: 'stop',
      },
    },
  });
});

test('says how many scores a new key moves, asks before an answered question goes, and Undo brings it back (B3 K1 K4 K6 K8 C10)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=sci8-quiz-plant-growth`);
  const rows = quiz(page).locator('[data-row]');
  await expect(rows).toHaveCount(10);
  await expect(quiz(page).getByRole('button', { name: 'More for this quiz' })).toHaveCount(0);
  await rows.first().click();
  const first = editor(page, 1);
  await expect(first).toContainText('Type and Choices Locked');
  await first.getByRole('radio', { checked: false }).first().click();
  await first.getByRole('button', { name: 'Done' }).click();
  await expect(quiz(page).getByRole('status')).toContainText(/Question 1 key changed\. \d+ scores change\./);
  await expect(rows.first()).toContainText('Key Changed');
  await quiz(page).getByRole('button', { name: 'Undo' }).click();
  await expect(rows.first()).not.toContainText('Key Changed');
  await quiz(page).getByRole('button', { name: 'More for Question 1', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/\d+ students’ answers to it stop counting/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove Question' }).click();
  await expect(rows).toHaveCount(9);
  await quiz(page).getByRole('button', { name: 'Undo' }).click();
  await expect(rows).toHaveCount(10);
});

test('has every kind of question, a passage and a preview, and passes the accessibility check (C1 H3 J1 J2 Z1)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  const add = quiz(page).getByRole('group', { name: 'Add Question' });
  await expect(editor(page, 1)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include('[aria-label="Quiz"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules('color-contrast')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  await expect(add.getByRole('button')).toHaveText([
    'Choice',
    'Short Answer',
    'True or False',
    'Number',
    'Text',
    'Fill in the Blanks',
    'Matching',
    'Ordering',
    'Passage',
  ]);
  await expect(add.getByRole('button').filter({ has: page.locator('svg') })).toHaveCount(9);
  for (const kind of ['Short Answer', 'True or False', 'Number', 'Text', 'Fill in the Blanks', 'Matching', 'Ordering'])
    await add.getByRole('button', { name: kind }).click();
  await expect(editor(page, 8)).toBeVisible();
  await add.getByRole('button', { name: 'Passage' }).click();
  await quiz(page).getByRole('textbox', { name: 'Title' }).fill('Soil');
  await quiz(page).getByRole('button', { name: 'Add a Question Under This Passage' }).click();
  await expect(editor(page, 9)).toBeVisible();
  await quiz(page).getByRole('button', { name: 'Preview as a Student' }).click();
  await expect(quiz(page).getByRole('button', { name: 'Hide Passage' })).toBeVisible();
  await expect(quiz(page).getByRole('textbox')).toHaveCount(0);
  await quiz(page).getByRole('button', { name: 'Back to Questions' }).click();
  await expect(quiz(page).locator('[data-row]')).toHaveCount(10);
});

const press = (within, group, name) => within.getByRole('group', { name: group }).getByRole('button', { name }).click();

test('saves each kind’s own choices, and the settings, with a Draft (B13 D9 D10 D11 E3 E10 F4 F6 F8 G1 G3 G4 G5 I5 I6 I11)', async ({
  page,
}) => {
  // The saved quiz's own, as the form names them.
  const tags = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('gb-assessments-sci8')).find(({ id }) => id === 'sci8-quiz-plant-growth').tagIds,
  );
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1&due=2027-01-15&competencies=${tags.join(',')}`);
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ index: 1 });
  const add = quiz(page).getByRole('group', { name: 'Add Question' });
  const type = (card, name, text) => card.getByRole('textbox', { name, exact: true }).fill(text);
  const start = async (number, kind) => {
    if (number > 1) await add.getByRole('button', { name: kind }).click();
    const card = editor(page, number);
    await type(card, 'Question', `Ask ${number}`);
    return card;
  };

  const number = await start(1);
  await number.getByRole('button', { name: /^Question type/ }).click();
  await page.getByRole('menuitemradio', { name: 'Number' }).click();
  await number.getByRole('textbox', { name: 'Right Answer' }).fill('12');
  await expect(number.getByRole('switch', { name: 'Unit Required' })).toHaveCount(0);
  await number.getByRole('textbox', { name: /^Unit/ }).fill('cm');
  await number.getByRole('switch', { name: 'Unit Required' }).click();
  const unsure = number.getByRole('group', { name: 'Missing Unit' });
  await expect(unsure.getByRole('button', { pressed: true })).toHaveText('To Assess');
  await unsure.getByRole('button', { name: 'Wrong' }).click();

  const short = await start(2, 'Short Answer');
  await type(short, 'Accepted answer 1', 'leaf');
  await expect(short.getByRole('group', { name: 'Other Answers' }).getByRole('button', { pressed: true })).toHaveText(
    'To Assess',
  );
  await press(short, 'Other Answers', 'Wrong');

  const blanks = await start(3, 'Fill in the Blanks');
  await type(blanks, 'Sentence', 'A [root] holds a [leaf].');
  await type(blanks, 'Also Accept for blank 1', 'roots, rootlet');
  await blanks.getByRole('switch', { name: 'Word Bank' }).click();

  const match = await start(4, 'Matching');
  for (const [at, [prompt, to]] of [
    ['Oak', 'Tree'],
    ['Fern', 'Plant'],
  ].entries()) {
    await type(match, `Prompt ${at + 1}`, prompt);
    await type(match, `Match for prompt ${at + 1}`, to);
  }
  await expect(match).toContainText('0.5 Points per Pair');
  await press(match, 'Scoring', 'All or Nothing');

  const order = await start(5, 'Ordering');
  await type(order, 'Item 1', 'Seed');
  await type(order, 'Item 2', 'Sprout');
  await expect(order.getByRole('group', { name: 'Scoring' }).getByRole('button', { pressed: true })).toHaveText(
    'Partial Credit',
  );
  await press(order, 'Scoring', 'All or Nothing');

  const text = await start(6, 'Text');
  await text.getByRole('switch', { name: 'Long Answer', checked: true }).click();
  await press(text, 'Assessed By', 'Level');
  await expect(text.getByRole('textbox', { name: 'Points' })).toHaveCount(0);
  const emerging = text.getByRole('textbox', { name: 'Emerging descriptor' });
  await expect(emerging).not.toHaveValue('');
  const pick = async place => {
    await text.getByRole('button', { name: /^Competency/ }).click();
    await page.getByRole('menuitemradio').nth(place).click();
  };
  await pick(0);
  const first = await emerging.inputValue();
  await pick(1);
  const second = await emerging.inputValue();
  expect(first).not.toBe(second); // each competency has its own words
  await emerging.fill('My own words');
  await pick(0);
  await expect(emerging).toHaveValue('My own words');

  const setting = name => quiz(page).getByRole('button', { name: new RegExp(`^${name}`), expanded: false });
  await setting('Tries').click();
  await press(quiz(page), 'Tries', 'Unlimited');
  await press(quiz(page), 'Try Counted', 'Latest');
  await setting('Question Order').click();
  await quiz(page).getByRole('switch', { name: 'Shuffle Questions' }).click();
  await quiz(page).getByRole('switch', { name: 'Shuffle Choices' }).click();
  await setting('After Due Date').click();
  await quiz(page)
    .getByRole('radio', { name: /^Open Until/ })
    .click();
  const draft = page.getByRole('button', { name: 'Save as Draft' });
  await draft.click();
  await expect(quiz(page)).toContainText('Choose the last day it stays open.');
  expect((await kept(page)).id).toBeUndefined();
  await quiz(page).getByLabel('Last Day').fill('2027-01-20');
  await draft.click();

  await expect.poll(async () => (await kept(page)).quiz?.questions.length).toBe(6);
  const saved = await page.evaluate(() => {
    const read = name => JSON.parse(localStorage.getItem(`gb-${name}-sci8`));
    const piece = read('assessments').find(({ title }) => title === 'Quiz');
    const { quiz, questions } = read('quizzes').quizzes[piece.id];
    const keys = read('quiz-keys');
    return { isDraft: piece.isDraft, quiz, questions: questions.map(each => ({ ...each, key: keys[each.id] })) };
  });
  expect(saved).toMatchObject({
    isDraft: true,
    quiz: {
      tries: 0,
      counts: 'latest',
      shuffle_questions: false,
      shuffle_choices: false,
      after_due: 'until',
      accept_until: '2027-01-20',
    },
    questions: [
      { kind: 'number', body: { unit: 'cm' }, key: { rules: { unit_required: true, missing_unit: 'wrong' } } },
      { kind: 'short', key: { answer: ['leaf'], rules: { others: 'wrong' } } },
      { kind: 'blanks', body: { bank: ['leaf', 'root'] } },
      { kind: 'match', key: { rules: { score: 'all' } } },
      { kind: 'order', choices: [{ text: 'Seed' }, { text: 'Sprout' }], key: { rules: { score: 'all' } } },
      { kind: 'text', points: 0, body: { long: false } },
    ],
  });
  expect(saved.questions[5].body.levels[0]).toBe('My own words');
  expect(Object.values(saved.questions[2].key.answer)).toEqual([['root', 'roots', 'rootlet'], ['leaf']]);
});

test('at 100 questions and 50 passages, everything that adds one is off (C12)', async ({ page }) => {
  const id = 'sci8-quiz-data-patterns';
  await page.evaluate(id => {
    const read = name => JSON.parse(localStorage.getItem(`gb-${name}-sci8`));
    const [store, keys] = [read('quizzes'), read('quiz-keys')];
    const quiz = store.quizzes[id];
    const [first] = quiz.questions;
    const uuid = () => crypto.randomUUID();
    quiz.passages = Array.from({ length: 50 }, (_, at) => ({ id: uuid(), title: `Passage ${at}`, text: 'Words' }));
    quiz.questions = Array.from({ length: 100 }, () => {
      const own = { ...first, id: uuid() };
      keys[own.id] = keys[first.id];
      return own;
    });
    localStorage.setItem('gb-quizzes-sci8', JSON.stringify(store));
    localStorage.setItem('gb-quiz-keys-sci8', JSON.stringify(keys));
  }, id);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${id}`);
  await expect(quiz(page).locator('[data-row]')).toHaveCount(150);
  const add = quiz(page).getByRole('group', { name: 'Add Question' }).getByRole('button');
  await expect(add.and(page.locator(':disabled'))).toHaveCount(9);
  await quiz(page).getByRole('button', { name: 'More for Question 1', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Copy' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await quiz(page).locator('[data-row]').last().click();
  await expect(quiz(page).getByRole('button', { name: 'Add a Question Under This Passage' })).toBeDisabled();
});

test('keeps the keyboard on what changed, and turns off what can’t be done (C9 I3 Z3)', async ({ page }) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=sci8-quiz-data-patterns`);
  const rows = quiz(page).locator('[data-row]');
  await expect(rows).toHaveCount(10);
  const words = (await rows.locator('span:first-of-type').allInnerTexts()).slice(0, 3);
  const row = text => rows.filter({ hasText: text });
  const more = number => quiz(page).getByRole('button', { name: `More for Question ${number}`, exact: true });
  const choose = async (number, name) => {
    await more(number).click();
    await page.getByRole('menuitem', { name }).click();
  };
  const undo = quiz(page).getByRole('button', { name: 'Undo' });

  await more(1).click();
  await expect(page.getByRole('menuitem', { name: 'Move Up' })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Move Down' }).click();
  await expect(rows.nth(1)).toContainText(words[0]);
  await expect(more(2)).toBeFocused();
  await undo.click();
  await expect(row(words[0])).toBeFocused();

  await choose(2, 'Copy');
  await expect(rows).toHaveCount(11);
  await expect(rows.nth(2)).toBeFocused();
  await undo.click();
  await expect(rows.nth(1)).toBeFocused();

  await choose(2, 'Remove');
  await expect(rows).toHaveCount(9);
  await expect(undo).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows.nth(1)).toBeFocused();

  await rows.first().click();
  const card = editor(page, 1);
  const choice = letter => card.getByRole('textbox', { name: `Choice ${letter}` });
  const second = await choice('B').inputValue();
  await card.getByRole('button', { name: 'Remove choice A' }).click();
  await expect(choice('A')).toHaveValue(second);
  await expect(choice('A')).toBeFocused();
  await page.keyboard.press('Escape');

  const evidence = quiz(page).getByRole('region', { name: 'Evidence by Competency' }).getByRole('button').first();
  await evidence.click();
  await expect(quiz(page).getByRole('status')).toContainText('Showing');
  await quiz(page).getByRole('button', { name: 'Show All' }).click();
  await expect(evidence).toBeFocused();
});

test('keeps a saved quiz’s descriptors whatever its competency, and Fractions Accepted once answered (C5 G5 K3)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=sci8-quiz-growth-explain`);
  await quiz(page).locator('[data-row]').nth(3).click();
  const text = editor(page, 4);
  const levels = text.getByRole('textbox', { name: /descriptor$/ });
  await expect(levels).toHaveCount(4);
  const all = () => levels.evaluateAll(boxes => boxes.map(box => box.value));
  const saved = await all();
  const competency = text.getByRole('button', { name: /^Competency/ });
  const was = await competency.innerText();
  await competency.click();
  await expect(page.getByRole('menuitemradio', { checked: true })).toHaveText(was);
  await expect(page.getByRole('menuitemradio').last()).toHaveText('No Competency');
  await page.getByRole('menuitemradio', { checked: false }).first().click();
  await expect(competency).not.toHaveText(was);
  expect(await all()).toEqual(saved);

  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=sci8-quiz-measuring`);
  const rows = quiz(page).locator('[data-row]');
  await expect(rows).toHaveCount(3);
  const fractions = quiz(page).getByRole('switch', { name: 'Fractions Accepted', checked: true });
  await rows.first().click();
  if (!(await fractions.count())) {
    await page.keyboard.press('Escape');
    await rows.nth(1).click();
  }
  await fractions.click();
  await expect(fractions).toBeVisible();
});

test('a photo goes on smaller, and without where it was taken (H11)', async ({ page }) => {
  // The page can't read its own pictures' addresses, so what it makes each from is kept here.
  await page.addInitScript(() => {
    const { createObjectURL } = URL;
    window.__blobs = {};
    URL.createObjectURL = blob => {
      const address = createObjectURL(blob);
      window.__blobs[address] = blob;
      return address;
    };
  });
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  const photo = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1200 });
    canvas.getContext('2d').fillRect(0, 0, 1200, 600);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'));
    const bytes = [...new Uint8Array(await blob.arrayBuffer())];
    const place = [...'Exif\0\0TAKEN-AT-49.1N-122.8W'].map(each => each.charCodeAt(0));
    // After the file's first two bytes, where a camera puts it.
    return [...bytes.slice(0, 2), 0xff, 0xe1, 0, place.length + 2, ...place, ...bytes.slice(2)];
  });
  const buffer = Buffer.from(photo);
  expect(buffer.includes('TAKEN-AT')).toBe(true);
  const first = editor(page, 1);
  await first.getByRole('button', { name: 'Add Picture' }).click();
  await first.locator('input[type=file]').setInputFiles({ name: 'tray.jpg', mimeType: 'image/jpeg', buffer });
  const shown = first.locator('img');
  await expect(shown).toBeVisible();
  const made = await shown.evaluate(async img => {
    await img.decode();
    const bytes = new Uint8Array(await window.__blobs[img.src].arrayBuffer());
    return { size: [img.naturalWidth, img.naturalHeight], text: new TextDecoder('latin1').decode(bytes) };
  });
  expect(made.size).toEqual([1600, 800]);
  expect(made.text.length).toBeGreaterThan(100);
  expect(made.text).not.toContain('TAKEN-AT');
  expect(made.text).not.toContain('Exif');
});

/** What is kept of one assessment: its Max Points, its scores, its quiz and what students are asked to send. */
const keptOf = (page, id) =>
  page.evaluate(id => {
    const read = name => JSON.parse(localStorage.getItem(`gb-${name}-sci8`));
    return {
      maxPoints: read('assessments').find(each => each.id === id).maxPoints,
      scores: Object.values(read('scores')).flatMap(rows =>
        rows.flatMap(row => (row.assessmentId === id ? row.score : [])),
      ),
      points: read('quizzes').quizzes[id]?.questions.map(({ points }) => points) ?? null,
    };
  }, id);

test('leaves Max Points, and so every percent, alone once the piece has a score (B7)', async ({ page }) => {
  const id = 'sci8-quiz-points-check';
  const { scores } = await keptOf(page, id);
  expect(scores.length).toBeGreaterThan(5);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${id}`);
  const box = page.getByRole('textbox', { name: 'Max Points' });
  await quiz(page).locator('[data-row]').first().click();
  await editor(page, 1).getByRole('button', { name: 'One point more' }).click();
  await expect(quiz(page)).toContainText('10 Questions, 14 Points');
  await expect(box).toHaveValue('13');
  await expect(box).toBeEditable();
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect.poll(async () => (await keptOf(page, id)).points[0]).toBe(2);
  expect(await keptOf(page, id)).toMatchObject({ maxPoints: 13, scores });
});

test('asks before a saved quiz comes off, then asks what students send, and saves both (A9 B2 B4 Z3)', async ({
  page,
}) => {
  const id = 'sci8-quiz-data-patterns';
  const edit = `${NEW_APP}/assignments/new?course=sci8&edit=${id}`;
  await page.goto(edit);
  await expect(quiz(page).locator('[data-row]')).toHaveCount(10);
  await page
    .getByRole('button', { name: /^Assign/ })
    .last()
    .click();
  await expect(page).not.toHaveURL(/assignments\/new/);
  await page.goto(edit);
  const work = page.getByRole('heading', { name: 'Student Work' });
  await quiz(page).getByRole('button', { name: 'More for this quiz' }).click();
  await expect(work).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Remove Quiz' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('10 questions and their right answers are removed');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Take It Off' }).click();
  await expect(work).toBeVisible();
  const asks = page.getByRole('group', { name: 'Do Students Send You Their Work?' });
  await expect(asks.getByRole('button').first()).toBeFocused();
  expect((await keptOf(page, id)).points).toHaveLength(10);
  await page
    .getByRole('group', { name: 'Do Students Send You Their Work?' })
    .getByRole('button', { name: 'Yes' })
    .click();
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect.poll(async () => (await keptOf(page, id)).points).toBeNull();
  await page.goto(edit);
  await expect(quiz(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Photos' })).toBeVisible();
});

const id = n => `e2e00000-0000-4000-8000-00000000000${n}`;

/** A signed-in class with one assessment. The server answers whether it takes quizzes when `window.__answer()` says, it
    can't read the assessment's own, and it never answers the class's work. */
async function openSignedIn(page) {
  await page.addInitScript(
    ([cid, piece, course, student]) => {
      const put = (key, value) => localStorage.setItem(`gb-${key}`, JSON.stringify(value));
      put('courses', { [cid]: { ...course, id: cid } });
      put('config', { activeCourse: cid });
      put(`students-${cid}`, [student]);
      put(`assessments-${cid}`, [
        { id: piece, title: 'Pond Check', date: '2026-11-01', tagIds: [], scoreMode: 'points', maxPoints: 5 },
      ]);
      put(`courseconfig-${cid}`, { student_page_enabled: true });
      put(`bundle-meta-${cid}`, { studentPage: true });
      const { rpc } = window._supabase;
      const answer = new Promise(resolve => (window.__answer = resolve));
      window.__sent = [];
      window._supabase.rpc = async (name, params) => {
        window.__sent.push(name);
        if (name === 'list_course_submissions_since') return new Promise(() => {});
        if (name !== 'list_quiz') return rpc(name, params);
        if (params.p_assessment_id === piece) return { data: null, error: { code: '08000', message: 'network' } };
        await answer;
        return { data: null, error: { code: 'P0002', message: 'not found' } };
      };
    },
    [id(1), id(3), TEST_COURSE, { ...TEST_STUDENTS[0], id: id(2) }],
  );
}

test('signed in, New Quiz makes the form a quiz when the class’s answer comes, but not after 5 seconds (A4)', async ({
  page,
}) => {
  await openSignedIn(page);
  await page.clock.install();
  const open = async () => {
    await page.goto(`${NEW_APP}/assignments/new?course=${id(1)}&quiz=1`);
    await expect(page.getByRole('heading', { name: 'New Assessment' })).toBeVisible();
    await page.waitForFunction(() => window.__sent.includes('list_quiz'));
    await expect(quiz(page)).toHaveCount(0);
  };
  await open();
  await page.evaluate(() => window.__answer());
  await expect(editor(page, 1)).toBeVisible();
  await open();
  await page.clock.fastForward(5100);
  await page.evaluate(() => window.__answer());
  await page.clock.runFor(1000);
  await expect(quiz(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'New Assessment' })).toBeVisible();
});

test('signed in, an assessment already made is never a quiz, one that can’t be read is left alone, and a quiz waits for the class’s scores (A10 B15 B17)', async ({
  page,
}) => {
  await openSignedIn(page);
  const answer = () => page.evaluate(() => window.__answer());
  const sent = () => page.evaluate(() => window.__sent);
  await page.goto(`${NEW_APP}/assignments/new?course=${id(1)}&edit=${id(3)}&quiz=1`);
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toHaveValue('Pond Check');
  await answer();
  await expect.poll(async () => (await sent()).filter(name => name === 'list_quiz').length).toBeGreaterThan(1);
  await expect(quiz(page)).toHaveCount(0);
  await title.fill('Pond Check 2');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page).not.toHaveURL(/assignments\/new/);
  await expect
    .poll(async () => (await sent()).some(name => /assessment/.test(name) && !/^list|^get/.test(name)))
    .toBe(true);
  expect(await sent()).not.toContain('save_quiz');

  await page.goto(`${NEW_APP}/assignments/new?course=${id(1)}&quiz=1`);
  await expect(page.getByRole('heading', { name: 'New Assessment' })).toBeVisible();
  await answer();
  const card = editor(page, 1);
  await card.getByRole('textbox', { name: 'Question', exact: true }).fill('What lives here?');
  await card.getByRole('textbox', { name: 'Choice A' }).fill('Frogs');
  await card.getByRole('textbox', { name: 'Choice B' }).fill('Whales');
  await card.getByRole('radio', { name: 'Right answer: Frogs' }).click();
  await page.getByRole('button', { name: 'Create Assessment' }).click();
  await expect(quiz(page)).toContainText('This class’s scores are still loading. Save again in a moment.');
  expect(await sent()).not.toContain('save_quiz');
});

test('a quiz changed in another tab is not written over until Keep Mine, which asks (L4)', async ({ page }) => {
  const id = 'sci8-quiz-data-patterns';
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${id}`);
  await quiz(page).locator('[data-row]').first().click();
  const words = editor(page, 1).getByRole('textbox', { name: 'Question', exact: true });
  await words.fill('Mine');
  await page.evaluate(id => {
    const store = JSON.parse(localStorage.getItem('gb-quizzes-sci8'));
    store.quizzes[id].quiz.updated_at = new Date(Date.now() + 60000).toISOString();
    store.quizzes[id].questions[0].prompt = 'Theirs';
    localStorage.setItem('gb-quizzes-sci8', JSON.stringify(store));
  }, id);
  const first = () =>
    page.evaluate(id => JSON.parse(localStorage.getItem('gb-quizzes-sci8')).quizzes[id].questions[0].prompt, id);
  const save = page.getByRole('button', { name: /^Save/ }).first();
  await save.click();
  const mine = quiz(page).getByRole('button', { name: 'Keep Mine' });
  await expect(mine).toBeFocused();
  await expect(quiz(page).getByRole('button', { name: 'Use the Other One' })).toBeVisible();
  expect(await first()).toBe('Theirs');
  await mine.click();
  await expect(page.getByRole('alertdialog')).toContainText('Keep Your Questions?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep Mine' }).click();
  await expect(mine).toHaveCount(0);
  await save.click();
  await expect.poll(first).toBe('Mine');
});
