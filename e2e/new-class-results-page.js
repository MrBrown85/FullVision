// Class Results in the rebuilt Gradebook, as its specs find and open it (e2e/new-class-results*.spec.js).
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';

export const LEVELS = 'KMT & States of Matter Lab';
export const POINTS = 'Cell Structure Quiz';
export const DONE = 'Lab Safety Contract';

export const average = (page, name) => page.getByRole('button', { name: `Class Results for ${name}` });
export const panel = page => page.getByRole('complementary').filter({ has: page.getByLabel('Close Class Results') });
export const heading = (page, name) => panel(page).getByRole('heading', { name });
export const button = (page, name) => panel(page).getByRole('button', { name, exact: true });

export async function open(page, name) {
  await average(page, name).click();
  await expect(heading(page, name)).toBeFocused();
}

/** Demo Mode with a second class, a copy of the first whose lab was given to both, and a reading benchmark. */
export async function withMore(page) {
  await page.evaluate(lab => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const work = read('gb-assessments-sci8').map(each => (each.title === lab ? { ...each, copyGroup: 'g1' } : each));
    write('gb-assessments-sci8', work);
    for (const key of Object.keys(localStorage).filter(each => /^gb-.*-sci8$/.test(each)))
      localStorage.setItem(key + 'b', localStorage.getItem(key));
    const course = (id, name) => ({ id, name, gradeLevel: '8', gradingSystem: 'proficiency', levelOrder: 'asc' });
    write('gb-courses', { sci8: course('sci8', 'Science 8'), sci8b: course('sci8b', 'Science 8 Block B') });
    write('gb-config', { ...read('gb-config'), activeCourse: 'sci8' });
    const orf = { ...work[0], id: 'orf', title: 'Reading Check', scoreMode: 'dibels', maxPoints: null, rubricId: null };
    write('gb-assessments-sci8', [...work, orf]);
    const windows = (boy, moy) => ({ ...(boy && { boy: { orfWrc: boy, orfErrors: 4 } }), moy: { orfWrc: moy } });
    const [s1, s2, s3, s4] = read('gb-students-sci8').map(({ id }) => `${id}:orf`);
    write('gb-dibels-sci8', {
      [s1]: windows(100, 135),
      [s2]: windows(130, 90),
      [s3]: windows(150, 160),
      [s4]: windows(null, 60),
    });
  }, LEVELS);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
}
