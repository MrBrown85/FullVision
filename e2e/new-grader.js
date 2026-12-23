// What the Grader's tests share: the class it opens from, and what was saved.
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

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

export const grid = page => page.getByRole('grid', { name: 'Scores' });
export const grader = page => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Done' }) });
export const nameShown = page => grader(page).locator('header p').first();
export const card = (page, name) => grader(page).getByRole('group', { name, exact: true });
export const level = (page, criterion, name) =>
  card(page, criterion).getByRole('button', { name: new RegExp(`^${name}( plus| minus)?$`) });

/** The Gradebook in Demo Mode, big enough to draw every row and column. `change` changes the saved class first. */
export async function openGradebook(page, change) {
  await page.setViewportSize({ width: 3200, height: 1500 });
  await openDemo(page);
  if (change) await page.evaluate(change);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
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
        ticked: read('gb-rubric-checks-sci8')[at] ?? [],
        status: read('gb-statuses-sci8')[at] ?? null,
      };
    },
    [who, work],
  );
