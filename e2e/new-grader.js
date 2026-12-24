// What the Grader's tests share: the class it opens from, and what was saved.
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';

export const CECE = 'Cece Adeyemi';
export const NOOR = 'Noor Al-Rashid';
export const HANNAH = 'Hannah Berg';
export const RUBRIC = 'Circuit Design Challenge';
export const CHECKLISTS = 'KMT & States of Matter Lab';
export const SINGLE_POINT = 'Biodiversity Field Journal';
export const COMPETENCIES = 'Mid-Year Lab Skills Check';
export const COMPLETE = 'Periodic Table Scavenger Hunt';
export const POINTS = 'Data Reading Quiz';
export const GROUP = 'The Conscription Crisis';
export const BENCHMARK = 'Scientific Method Quiz';

export const grid = page => page.getByRole('grid', { name: 'Scores' });
export const grader = page => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Done' }) });
export const nameShown = page => grader(page).locator('header p').first();
export const card = (page, name) => grader(page).getByRole('group', { name, exact: true });
export const level = (page, criterion, name) =>
  card(page, criterion).getByRole('button', { name: new RegExp(`^${name}( [−+])?$`) });

export const sign = (page, criterion, name) => card(page, criterion).getByRole('button', { name, exact: true });
export const foot = page => grader(page).locator('footer');
export const comment = page => grader(page).getByLabel('Overall Comment');
export const scoreBox = page => grader(page).getByRole('textbox', { name: /^Score, out of/ });
export const status = (page, name) =>
  grader(page).getByRole('group', { name: 'Status', exact: true }).getByRole('button', { name });
export const step = (page, name) => grader(page).getByRole('button', { name: `${name} Student` });

/** The Gradebook, once Demo Mode has made its class: big enough to draw every row and column. `change` changes the saved
    class first. */
export async function openGradebook(page, change) {
  await page.setViewportSize({ width: 3200, height: 1500 });
  if (change) await page.evaluate(change);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
}

/** For `openGradebook`: Demo Mode has no reading benchmark, so this makes BENCHMARK one. */
export function withBenchmark() {
  const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
  works.find(each => each.title === 'Scientific Method Quiz').scoreMode = 'dibels';
  localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
}

/** For `openGradebook`: CHECKLISTS takes no student work and has none in, so the rubric has the Grader to itself. */
export function withNoWork() {
  const work = JSON.parse(localStorage.getItem('gb-student-work-sci8'));
  work.course.send_work = false;
  // Demo Mode puts its sample file back unless it finds it: it goes on another piece.
  work.submissions = work.submissions.filter(each => each.kept).map(each => ({ ...each, assessment_id: 'sci8a21' }));
  localStorage.setItem('gb-student-work-sci8', JSON.stringify(work));
}

export async function cell(page, who, work) {
  const column = await page.getByRole('button', { name: new RegExp(`^${work}`) }).getAttribute('data-title');
  return page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: who, exact: true }) })
    .locator(`[data-row][data-column="${column}"]`);
}

export async function openGrader(page, who, work) {
  await (await cell(page, who, work)).click();
  await expect(nameShown(page)).toHaveText(who);
}

/** What is saved for one student on one piece, not what is drawn: a rubric's scores in its own order. */
export const saved = (page, who, work) =>
  page.evaluate(
    ([name, title]) => {
      const read = key => JSON.parse(localStorage.getItem(key)) ?? {};
      const { id } = read('gb-students-sci8').find(each => `${each.firstName} ${each.lastName}` === name);
      const { id: piece, rubricId } = read('gb-assessments-sci8').find(each => each.title === title);
      const rows =
        read('gb-rubrics-sci8')
          .find(each => each.id === rubricId)
          ?.criteria.map(each => each.id) ?? [];
      const marks = (read('gb-scores-sci8')[id] ?? [])
        .filter(each => each.assessmentId === piece)
        .sort((a, b) => rows.indexOf(a.tagId) - rows.indexOf(b.tagId));
      const at = `${id}:${piece}`;
      return {
        scores: marks.map(each => each.score),
        signs: marks.map(each => each.mod || 0),
        note: marks.find(each => each.note)?.note ?? '',
        ticked: read('gb-rubric-checks-sci8')[at] ?? [],
        status: read('gb-statuses-sci8')[at] ?? null,
      };
    },
    [who, work],
  );

/** Chooses a cell with the keyboard on it, for a test that types there. By its menu: a click opens the Grader, or on a
    quiz the quiz's own page. */
export async function chooseCell(cell) {
  const page = cell.page();
  const menu = page.getByRole('menu', { name: /^Score for / });
  await cell.click({ button: 'right' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('grid')).toBeFocused();
}
