// The rebuilt Quizzes page (features/quizzes/): one quiz's answers, to read. Each test names the lines of
// docs/plans/quizzes-parity.md it holds. The figures are tests/quizzes-same-as-today.test.js's to hold to today's card.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const PLANT = 'sci8-quiz-plant-growth';
const SAVED = 'sci8-quiz-light-review';
const list = page => page.getByRole('list', { name: 'Students' });
const who = (page, name) => list(page).getByRole('button', { name: new RegExp(`^${name}`) });
const panel = page => page.getByRole('main').getByRole('region');
const answers = page => page.getByRole('list', { name: 'Answers' }).getByRole('listitem');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const inToday = page => page.getByRole('link', { name: 'Grade in Today’s FullVision' });
const openQuiz = (page, open, asks = '') => page.goto(`${NEW_APP}/quizzes?course=sci8&open=${open}${asks}`);

/** The mark's name, then the words of an answer. */
const marks = page => page.getByRole('list', { name: 'Answers' }).getByRole('img');

test.describe('in Demo Mode', () => {
  test.beforeEach(({ page }) => openDemo(page));

  test('has everyone down the left with a figure, and opens on the first who sent it (M4 N1 N2 N3 N4)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await expect(page).toHaveTitle('FullVision — Quiz');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plant Growth Quick Check');
    const rows = await list(page).getByRole('button').allInnerTexts();
    expect(rows.length).toBeGreaterThan(8);
    const first = rows.find(row => /\d \/ \d|To Assess/.test(row)).split('\n')[0];
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(first);
    await expect(who(page, 'Ethan')).toContainText(/Writes \w+ \d+/);
    await expect(who(page, 'Hannah')).toContainText('Not Sent');
    await who(page, 'Sam').click();
    await expect(panel(page).getByText('Best of 2 Tries')).toBeVisible();
  });

  test('shows each answer in the teacher’s order, how it is marked and the right one (N7 O1 O2 X16 Z5)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await expect(answers(page).first()).toContainText('Question 1');
    const words = await answers(page).allInnerTexts();
    words.forEach((each, i) => expect(each).toContain(`Question ${i + 1} `));
    const names = await marks(page).evaluateAll(all => all.map(each => each.getAttribute('aria-label')));
    expect(names).toHaveLength(words.length);
    names.forEach((name, i) => {
      expect(name).not.toBe('');
      if (name === 'Right') expect(words[i]).not.toContain('Right Answer');
      if (name === 'Not Right') expect(words[i]).toContain('Right Answer');
    });
    expect(names).toContain('Right');
    expect(names).toContain('Not Right');
  });

  test('a suggestion is dashed and says so, a saved level is filled and says so (N7 N11 Z5)', async ({ page }) => {
    await openQuiz(page, PLANT);
    const suggested = panel(page).getByTitle('Suggested, not saved').first();
    await expect(suggested).toContainText('Suggested, not saved');
    await expect(suggested).toHaveCSS('border-top-style', 'dashed');
    await openQuiz(page, 'sci8-quiz-points-check');
    await expect(panel(page).getByText(/%, (Saved|Suggested, not saved)$/)).toBeVisible();
    await openQuiz(page, SAVED);
    const saved = panel(page).getByTitle('Saved', { exact: true }).first();
    await expect(saved).toHaveCSS('border-top-style', 'solid');
  });

  test('↑ and ↓ move through the names, and Next and Previous skip who has not sent it (N5 N6)', async ({ page }) => {
    await openQuiz(page, PLANT);
    const names = (await list(page).getByRole('button').allInnerTexts()).map(row => row.split('\n'));
    await list(page).getByRole('button').first().click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(list(page).getByRole('button').nth(2)).toBeFocused();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(names[2][0]);
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(names[1][0]);
    const sent = names.filter(([, figure]) => /\d \/ \d|To Assess|Missing|Excused/.test(figure)).map(([name]) => name);
    await who(page, sent[0]).click();
    await expect(button(page, 'Previous Student')).toBeDisabled();
    for (const name of sent.slice(1)) {
      await button(page, 'Next Student').click();
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(name);
    }
    await expect(button(page, 'Next Student')).toBeDisabled();
  });

  test('goes to the answer a level waits on, and any try can be read (N10 N15 X7)', async ({ page }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Sam').click();
    const tries = page.getByRole('group', { name: 'Try shown' }).getByRole('button');
    await expect(tries).toHaveText([/^Try 1 · \d.* \/ \d/, /^Try 2 · /]);
    const before = await answers(page).allInnerTexts();
    const other = await tries.evaluateAll(all => all.findIndex(each => each.getAttribute('aria-pressed') === 'false'));
    await tries.nth(other).click();
    await expect.poll(() => answers(page).allInnerTexts()).not.toEqual(before);
    const waits = list(page)
      .getByRole('button', { name: /To Assess/ })
      .first();
    await waits.click();
    const jump = panel(page)
      .getByRole('button', { name: /^Assess Question \d+$/ })
      .first();
    const number = Number((await jump.innerText()).match(/\d+/)[0]);
    await jump.click();
    await expect(answers(page).nth(number - 1)).toBeFocused();
    await expect(answers(page).nth(number - 1)).toContainText('To Assess');
  });

  test('marks nothing right or wrong on a Complete/Incomplete quiz (N12 O14)', async ({ page }) => {
    await openQuiz(page, 'sci8-quiz-journal-check');
    await expect(page.getByRole('list', { name: /^Score for/ }).getByRole('listitem')).toHaveText([
      /^Complete/,
      /^Incomplete/,
    ]);
    await expect(marks(page)).toHaveCount(0);
    await expect(page.getByText('Right Answer')).toHaveCount(0);
    await list(page).getByRole('button', { name: /Blank/ }).first().click();
    await expect(answers(page).getByText('Left Blank').first()).toBeVisible();
  });

  test('keeps the student’s name at the top while the answers scroll (Z12)', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await openQuiz(page, PLANT);
    await answers(page).last().scrollIntoViewIfNeeded();
    await expect(answers(page).first()).not.toBeInViewport();
    await expect(page.getByRole('heading', { level: 2 })).toBeInViewport();
  });

  test('has level colours of its own in the dark, and no grey words (Z8 Z13)', async ({ page }) => {
    await openQuiz(page, PLANT);
    const mark = panel(page).getByTitle('Suggested, not saved').first();
    const colour = () => mark.evaluate(each => getComputedStyle(each).color);
    await expect(mark).toBeVisible();
    const light = await colour();
    const inks = await page.locator('main').evaluate(main => {
      const ink = getComputedStyle(main.querySelector('h2')).color;
      const others = [...main.querySelectorAll('ul[aria-label="Students"] span, ol p')];
      return others.filter(each => getComputedStyle(each).color !== ink).length;
    });
    expect(inks).toBe(0);
    await page.evaluate(() => localStorage.setItem('gb-theme', 'dark'));
    await page.reload();
    await expect(mark).toBeVisible();
    expect(await colour()).not.toBe(light);
  });

  test('opens at the student and the question a link names, and grading opens today’s FullVision', async ({ page }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Sam').click();
    const student = new URL(page.url()).searchParams.get('student');
    const href = new URL(await inToday(page).getAttribute('href'));
    expect(href.origin + href.pathname).toBe('https://fullvision.ca/assignments');
    expect(Object.fromEntries(href.searchParams)).toEqual({ course: 'sci8', open: PLANT, student });
    const question = await answers(page).nth(2).getAttribute('data-question');
    await openQuiz(page, PLANT, `&student=${student}&question=${question}`);
    await expect(answers(page).nth(2)).toBeFocused();
    await expect(page.getByRole('heading', { level: 2 })).toContainText('Sam');
  });

  test('changes nothing: what is kept on the device is as it was', async ({ page }) => {
    const kept = () =>
      page.evaluate(() =>
        Object.entries({ ...localStorage }).filter(([key]) => /^gb-(quiz|score|status|assess)/.test(key)),
      );
    await openQuiz(page, PLANT);
    const before = await kept();
    expect(before.length).toBeGreaterThan(3);
    for (const row of await list(page).getByRole('button').all()) await row.click();
    await openQuiz(page, 'sci8-quiz-points-check');
    await expect(answers(page).first()).toBeVisible();
    expect(await kept()).toEqual(before);
    await expect(panel(page).locator('input, textarea')).toHaveCount(0);
  });

  test('says why there is nothing to read (X15)', async ({ page }) => {
    await openQuiz(page, 'gone');
    await expect(page.getByRole('heading', { name: 'Quiz Not Found' })).toBeVisible();
    await page.evaluate(quiz => {
      const all = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
      all.find(({ id }) => id === quiz).isDraft = true;
      localStorage.setItem('gb-assessments-sci8', JSON.stringify(all));
    }, PLANT);
    await openQuiz(page, PLANT);
    await expect(page.getByText('This piece is a Draft: students cannot answer it until you assign it.')).toBeVisible();
    await expect(list(page)).toHaveCount(0);
  });

  test('passes the accessibility check, but for the colours that wait on the owner', async ({ page }) => {
    for (const quiz of [PLANT, 'sci8-quiz-points-check', 'sci8-quiz-journal-check']) {
      await openQuiz(page, quiz);
      await expect(answers(page).first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .disableRules('color-contrast')
        .analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    }
  });
});

test.describe('signed in', () => {
  const id = n => `e2e00000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const [CID, SID, FIRST, SECOND, OTHER_CLASS] = [1, 2, 3, 4, 5].map(id);

  /** Two quizzes of one class. `held` names the quizzes whose answers wait for `window.__land(id)`. */
  async function openSignedIn(page, held = []) {
    await mockAuth(page);
    await page.addInitScript(
      ([cid, other, course, student, quizzes, waits, question]) => {
        const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
        put('gb-courses', { [cid]: { ...course, id: cid }, [other]: { ...course, id: other, name: 'Other' } });
        put('gb-config', { activeCourse: cid });
        for (const each of [cid, other]) put('gb-students-' + each, [student]);
        put(
          'gb-assessments-' + cid,
          quizzes.map(quiz => ({ id: quiz, title: 'Quiz ' + quiz.slice(-1), date: '2026-11-01', tagIds: [] })),
        );
        window.__failTries = false;
        window.__asked = [];
        const landed = {};
        window.__land = quiz => landed[quiz]();
        const { rpc } = window._supabase;
        window._supabase.rpc = async (name, params) => {
          const quiz = params?.p_assessment_id;
          window.__asked.push(name);
          if (name === 'list_quiz') {
            if (!quizzes.includes(quiz)) return { data: null, error: { code: 'P0002', message: 'not found' } };
            const one = { id: question, position: 1, kind: 'text', prompt: 'Ask', points: 2, key: { answer: null } };
            return { data: { quiz: { tries: 1 }, questions: [one], archived: [] }, error: null };
          }
          if (name !== 'list_quiz_tries') return rpc(name, params);
          if (waits.includes(quiz)) await new Promise(resolve => (landed[quiz] = resolve));
          if (window.__failTries) return { data: null, error: { code: '500', message: 'broken' } };
          const answer = { question_id: question, answer: 'Said on ' + quiz.slice(-1) };
          const sent = { attempt_id: question, try: 1, sent_at: '2026-11-02T18:00:00Z', answers: [answer] };
          return { data: { students: [{ enrollment_id: student.id, sent: 1, tries: [sent] }] }, error: null };
        };
      },
      [CID, OTHER_CLASS, TEST_COURSE, { ...TEST_STUDENTS[0], id: SID }, [FIRST, SECOND], held, id(9)],
    );
    await page.goto(`${NEW_APP}/quizzes?course=${CID}&open=${FIRST}`);
  }
  /** To another address without loading the app afresh. */
  const move = (page, asks) =>
    page.evaluate(to => {
      const link = Object.assign(document.createElement('a'), { href: '/quizzes?' + to });
      document.querySelector('main').append(link);
      link.click();
    }, asks);

  test('answers that arrive late never show under another quiz, nor in another class (M5 X3)', async ({ page }) => {
    await openSignedIn(page, [FIRST]);
    await expect(page.getByText('Reading the answers…')).toBeVisible();
    await move(page, `course=${CID}&open=${SECOND}`);
    await expect(answers(page)).toContainText('Said on 4');
    await page.evaluate(quiz => window.__land(quiz), FIRST);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiz 4');
    await expect(answers(page)).toContainText('Said on 4');
    await expect(page.getByText('Said on 3')).toHaveCount(0);
    await move(page, `course=${OTHER_CLASS}&open=${SECOND}`);
    await expect(page.getByRole('heading', { name: 'Quiz Not Found' })).toBeVisible();
    await expect(page.getByText('Said on 4')).toHaveCount(0);
  });

  test('says so when the answers can’t be read, and Try Again brings them (X3)', async ({ page }) => {
    await openSignedIn(page, [FIRST]);
    await expect(page.getByText('Reading the answers…')).toBeVisible();
    await page.evaluate(quiz => {
      window.__failTries = true;
      window.__land(quiz);
    }, FIRST);
    await expect(page.getByRole('alert')).toContainText('The Answers Didn’t Load');
    await expect(page.getByText('Not Sent')).toHaveCount(0);
    await page.evaluate(() => (window.__failTries = false));
    await button(page, 'Try Again').click();
    await page.waitForFunction(() => window.__asked.filter(name => name === 'list_quiz_tries').length > 1);
    await page.evaluate(quiz => window.__land(quiz), FIRST);
    await expect(answers(page)).toContainText('Said on 3');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('sends nothing but questions to the server', async ({ page }) => {
    await openSignedIn(page);
    await expect(answers(page)).toContainText('Said on 3');
    await panel(page).getByRole('button', { name: 'Assess Question 1' }).click();
    const asked = await page.evaluate(() => window.__asked);
    expect(asked).toContain('list_quiz_tries');
    expect(asked.filter(name => !/^(list|get|read)_/.test(name))).toEqual([]);
  });
});
