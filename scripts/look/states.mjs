// The pages and states the boards show, in the index's order. Each has the web's way there from Demo Mode, and the name
// the Mac's picture tests give the same state (ios/TeacherDesk/Tests/TeacherDeskTests/*Pictures.swift). `mac: ''` is a
// state they don't take yet, and a name no test makes shows as a grey box until one does.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './place.mjs';
import { REPORTING } from './reporting.mjs';

const NOOR = 'Noor Al-Rashid';
const CECE = 'Cece Adeyemi';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const at = address => page => page.goto(page.site + address);

const form =
  (...steps) =>
  async page => {
    await page.goto(`${page.site}/assignments/new?course=sci8`);
    await page.getByRole('heading', { name: 'New Assessment' }).waitFor();
    for (const step of steps) await step(page);
  };
const scoredBy = way => page => page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: way }).click();
const toCard = name => page =>
  page
    .getByRole('heading', { name, exact: true })
    .first()
    .evaluate(el => el.scrollIntoView({ block: 'start' }));
const details = async page => {
  await page.getByLabel('Assignment Title').fill('Pond Life Study');
  await page.getByLabel('Description', { exact: true }).fill('Bring boots and a jar.');
  await page.getByLabel('Category', { exact: true }).selectOption('Labs & Investigations');
};
const rubric = async page => {
  await page.getByRole('tab', { name: /^Choose a Rubric/ }).click();
  await button(page, 'Use This Rubric').first().click();
};
const handout = async page => {
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Pond Life Handout.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
};
const students = async page => {
  await page.getByRole('group', { name: 'Students', exact: true }).getByRole('button', { expanded: false }).click();
};
const asGroups = async page => {
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await page.waitForTimeout(500);
};
const work = async page => {
  const asks = page.getByRole('group', { name: 'Do Students Send You Their Work?' });
  await asks.getByRole('button', { name: 'Yes' }).click();
};

/** Every column is drawn in a wide window, so the piece is found there. Then the window is the usual one. */
const grader =
  (work, who = NOOR) =>
  async page => {
    await page.setViewportSize({ width: 3200, height: 1500 });
    await page.goto(`${page.site}/gradebook`);
    const title = page.getByRole('button', { name: new RegExp(`^${work}`) });
    const column = await title.getAttribute('data-title');
    const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: who, exact: true }) });
    await row.locator(`[data-row][data-column="${column}"]`).click();
    await button(page, 'Done').waitFor();
    await page.setViewportSize({ width: 1440, height: 900 });
  };
const gradebook = async page => {
  await page.goto(`${page.site}/gradebook`);
  await page.getByRole('grid', { name: 'Scores' }).waitFor();
};
const assignments = page => page.goto(`${page.site}/assignments?course=sci8`);
const openCard = title => async page => {
  await assignments(page);
  const card = page.getByRole('article', { name: title, exact: true });
  await card.getByRole('button', { name: title, exact: true }).click();
  await card.evaluate(el => el.scrollIntoView({ block: 'start' }));
};
const viewed = name => async page => {
  await assignments(page);
  await page
    .getByRole('button', { name, exact: true })
    .or(page.getByRole('tab', { name, exact: true }))
    .first()
    .click();
};
const chosenInBulk = async page => {
  await viewed('Bulk Edit')(page);
  for (const nth of [1, 2, 3])
    await page
      .getByRole('checkbox', { name: /^Select / })
      .nth(nth)
      .click();
  await page
    .getByRole('group', { name: 'Change the ticked assessments' })
    .evaluate(el => el.scrollIntoView({ block: 'center' }));
};
const moreOnADay = async page => {
  await viewed('Calendar')(page);
  await page
    .getByRole('button', { name: /^\+ ?\d+ More/ })
    .first()
    .click();
};
/** Three pages dropped on Add Work, as from the desktop, with names that fit nobody. */
const pagesWaiting = async page => {
  await page.goto(`${page.site}/add-work?class=sci8&assessment=sci8a1`);
  const row = page.locator('[data-student]').first();
  await row.waitFor();
  const photo = readFileSync(join(ROOT, 'assets/sample-work/cell-lab-cece-1.jpg')).toString('base64');
  await row.evaluate((el, data) => {
    const bytes = Uint8Array.from(atob(data), each => each.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    for (const name of ['Scan 1.jpg', 'Scan 2.jpg', 'Scan 3.jpg'])
      dataTransfer.items.add(new File([bytes], name, { type: 'image/jpeg' }));
    for (const what of ['dragover', 'drop'])
      document.body.dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, dataTransfer }));
  }, photo);
  await page.getByRole('region', { name: 'Waiting for a Student' }).locator('[data-file]').nth(2).waitFor();
};
/** A scan of twelve pages, waiting to be cut up. */
const splitting = async page => {
  const paper = await page.context().newPage();
  await paper.setContent('<h1 style="break-after: page">Name</h1>'.repeat(11) + '<h1>Name</h1>');
  const scan = await paper.pdf();
  await paper.close();
  await page.goto(`${page.site}/add-work?class=sci8&assessment=sci8a1`);
  await page.locator('[data-student]').first().waitFor();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^Split a Scan/ }).click();
  await (await chooser).setFiles({ name: 'Scan.pdf', mimeType: 'application/pdf', buffer: scan });
  await page.getByRole('heading', { name: 'Split the Scan' }).waitFor();
  await page.locator('[data-sheet="12"]').waitFor();
};
const tabs = (of, address, list) =>
  list.map(([id, name, mac]) => ({ id: `${of}--${id}`, name, mac, go: at(address + id) }));

/** Priya, whom the Mac's pictures show. */
const studentTabs = list =>
  list.map(([id, name, mac]) => ({
    id: `student--${id}`,
    name,
    mac,
    go: async page => {
      const link = page
        .getByRole('complementary', { name: 'Student roster' })
        .getByRole('link', { name: 'Priya Kaur' });
      const address = new URL(await link.getAttribute('href'), page.site);
      address.searchParams.set('tab', id);
      await page.goto(address.href);
      // The Mac's picture has the first competency open.
      if (id === 'comps') await page.getByText('Sustained Inquiry', { exact: true }).first().click();
    },
  }));

const PLANT = '/quizzes?course=sci8&open=sci8-quiz-plant-growth';

/** `page` heads a group in the index. `builder` is the branch that changes the Mac's: a page's, or one state's own. */
export const PAGES = [
  {
    page: 'New Assessment',
    builder: 'claude/mac-look-assignments',
    states: [
      { id: 'new-assessment--empty', name: 'Empty', mac: 'form-new-light', go: form() },
      { id: 'new-assessment--empty-dark', name: 'Empty, in Dark Mode', mac: 'form-new-dark', isDark: true, go: form() },
      {
        id: 'new-assessment--details',
        name: 'Filled In, for Groups',
        mac: 'form-filled-light',
        go: form(details, asGroups),
      },
      {
        id: 'new-assessment--rubric',
        name: 'A Rubric Chosen',
        mac: 'form-rubric-light',
        go: form(details, rubric, toCard('Scoring')),
      },
      {
        id: 'new-assessment--points',
        name: 'Points',
        mac: 'form-points-light',
        go: form(details, scoredBy('Points'), toCard('Scoring')),
      },
      {
        id: 'new-assessment--competencies',
        name: 'Choose Competencies Open',
        mac: 'form-competencies-light',
        go: form(details, page => button(page, '+ Choose Competencies').click()),
      },
      { id: 'new-assessment--handout', name: 'A Handout Added', mac: '', go: form(details, handout) },
      { id: 'new-assessment--students', name: 'Choose Students Open', mac: '', go: form(details, students) },
      { id: 'new-assessment--work', name: 'Student Work On', mac: '', go: form(details, work, toCard('Student Work')) },
      {
        id: 'new-assessment--missing',
        name: 'Create Pressed With No Title',
        mac: '',
        go: form(page => button(page, 'Create Assessment').click()),
      },
      {
        id: 'new-assessment--edit',
        name: 'Edit Assessment',
        mac: 'form-edit-light',
        go: async page => {
          const id = await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem('gb-assessments-sci8')).find(
                ({ title }) => title === 'Light Refraction Lab',
              ).id,
          );
          await page.goto(`${page.site}/assignments/new?course=sci8&edit=${id}`);
          await page.getByRole('heading', { name: 'Edit Assessment' }).waitFor();
        },
      },
    ],
  },
  {
    page: 'Assignments',
    builder: 'claude/mac-look-assignments',
    states: [
      { id: 'assignments--list', name: 'The List', mac: 'assignments-assess-light', go: assignments },
      {
        id: 'assignments--card',
        name: 'A Rubric Card Open',
        mac: 'card-rubric-1440',
        go: openCard('Cell Microscope Lab'),
      },
      {
        id: 'assignments--groups',
        name: 'A Group Card Open',
        mac: 'card-groups-1440',
        go: openCard('Light Refraction Lab'),
      },
      {
        id: 'assignments--ways',
        name: 'The Menu Beside + New Assessment',
        mac: 'assignments-ways-light',
        go: async page => {
          await assignments(page);
          await button(page, 'More Ways to Add').click();
        },
      },
      { id: 'assignments--bulk', name: 'Bulk Edit', mac: 'assignments-bulk-light', go: viewed('Bulk Edit') },
      {
        id: 'assignments--bulk-chosen',
        name: 'Bulk Edit With Work Chosen',
        mac: 'assignments-bulk-chosen-light',
        go: chosenInBulk,
      },
      { id: 'assignments--calendar', name: 'Calendar', mac: 'assignments-calendar-light', go: viewed('Calendar') },
      {
        id: 'assignments--calendar-more',
        name: 'Calendar With a Week’s “More” Open',
        mac: 'assignments-calendar-more-light',
        go: moreOnADay,
      },
      {
        id: 'assignments--work-wall',
        name: 'Work Wall',
        mac: 'wall-graded-1440-light',
        go: at('/assignments?course=sci8&open=sci8a1&wall=1'),
      },
      {
        id: 'assignments--split',
        name: 'Split the Scan',
        mac: 'addwork-split-light',
        builder: 'claude/mac-look-add-work',
        go: splitting,
      },
      {
        builder: 'claude/mac-look-add-work',
        id: 'assignments--add-work',
        name: 'Add Work With Pages Waiting',
        mac: 'addwork-column-light',
        go: pagesWaiting,
      },
    ],
  },
  {
    page: 'Grader',
    builder: 'claude/mac-look-grader',
    states: [
      {
        id: 'grader--rubric',
        name: 'A Rubric',
        mac: 'grader-standard-light',
        go: grader('Disease Research Poster', CECE),
      },
      { id: 'grader--points', name: 'Points', mac: 'grader-points-light', go: grader('Data Reading Quiz', CECE) },
      {
        id: 'grader--work',
        name: 'With Work Beside It',
        mac: 'grader-work-pages-light',
        go: grader('KMT & States of Matter Lab'),
      },
    ],
  },
  {
    page: 'Gradebook',
    builder: 'claude/mac-look-grader',
    states: [
      { id: 'gradebook--grid', name: 'The Grid', mac: 'scores', go: gradebook },
      {
        id: 'gradebook--class-results',
        name: 'Class Results Open',
        mac: 'window-NSAppearanceNameAqua',
        go: async page => {
          await page.setViewportSize({ width: 3200, height: 1500 });
          await gradebook(page);
          await page.getByRole('button', { name: /^Class Results for KMT & States/ }).click();
          await page.setViewportSize({ width: 1440, height: 900 });
        },
      },
      {
        id: 'gradebook--name-card',
        name: 'The Name Card',
        mac: '',
        go: async page => {
          await gradebook(page);
          await page.getByRole('rowheader').getByRole('link').nth(3).hover();
          await page.waitForTimeout(700);
        },
      },
      {
        id: 'gradebook--filter',
        name: 'Filter Open',
        mac: '',
        go: async page => {
          await gradebook(page);
          await button(page, 'Filter').click();
        },
      },
    ],
  },
  {
    page: 'Dashboard',
    builder: 'claude/mac-look-dashboard',
    states: [
      { id: 'dashboard--top', name: 'The Top', mac: 'dash-top-light', go: at('/dashboard') },
      {
        id: 'dashboard--students',
        name: 'Students',
        mac: 'dash-cards-light',
        go: async page => {
          await page.goto(`${page.site}/dashboard`);
          await page.getByRole('main').getByRole('heading', { name: 'Students' }).first().scrollIntoViewIfNeeded();
        },
      },
    ],
  },
  {
    page: 'Quizzes',
    builder: 'claude/mac-look-dashboard',
    states: [
      { id: 'quizzes--answers', name: 'One Student’s Answers', mac: 'quiz-student-1440-light', go: at(PLANT) },
      {
        id: 'quizzes--question',
        name: 'By Question',
        mac: 'quiz-question-1440-light',
        go: at(`${PLANT}&view=question`),
      },
      {
        id: 'quizzes--making',
        name: 'Making One',
        mac: 'making-choice-light',
        go: async page => {
          await page.goto(`${page.site}/assignments/new?course=sci8&quiz=1`);
          await page.getByRole('region', { name: 'Quiz', exact: true }).waitFor();
        },
      },
    ],
  },
  {
    page: 'Student',
    builder: '',
    states: studentTabs([
      ['overview', 'Overview', 'student-overview-light'],
      ['comps', 'Competencies', 'student-competencies-light'],
      ['grades', 'Grades', 'student-grades-light'],
      ['work', 'Work', 'student-work-light'],
      ['evidence', 'Observations', 'student-observations-light'],
      ['profile', 'Learner Profile', 'student-learner-profile-light'],
    ]),
  },
  {
    page: 'Observations',
    builder: 'claude/mac-look-class-settings',
    states: [
      {
        id: 'observations--page',
        name: 'The Page',
        mac: 'observations-page-light',
        go: at('/observations?course=sci8'),
      },
      {
        id: 'observations--writing',
        name: 'Adding One',
        mac: 'observe-written-NSAppearanceNameAqua',
        go: async page => {
          await page.goto(`${page.site}/observations?course=sci8`);
          const box = page
            .getByRole('region', { name: 'Add Observation' })
            .getByRole('textbox', { name: 'Observation note' });
          await box.click();
          await page.keyboard.type('Helped a classmate set up the microscope.');
        },
      },
    ],
  },
  {
    page: 'Bulletins',
    builder: 'claude/mac-look-class-settings',
    states: [
      {
        id: 'bulletins--page',
        name: 'The Page',
        mac: 'bulletins-1440-NSAppearanceNameAqua',
        go: at('/bulletins?course=sci8'),
      },
      {
        id: 'bulletins--writing',
        name: 'Writing One',
        mac: 'bulletins-writing-light',
        go: async page => {
          await page.goto(`${page.site}/bulletins?course=sci8`);
          await page
            .getByRole('main')
            .getByRole('button', { name: /^Write to/ })
            .click();
        },
      },
    ],
  },
  {
    page: 'Class Settings',
    builder: 'claude/mac-look-class-settings',
    states: tabs('class-settings', '/class-settings?course=sci8&manage=', [
      ['details', 'Details', 'class-details'],
      ['students', 'Students', 'class-students'],
      ['questionnaires', 'Reflect', 'class-questionnaires'],
      ['student-page', 'Student Page', 'class-student-page'],
      ['grading', 'Grading', 'class-grading'],
      ['terms', 'Reporting Terms', 'class-terms'],
      ['competencies', 'Competencies', 'class-competencies'],
      ['new', 'New Class', 'class-new'],
    ]),
  },
  {
    page: 'Settings',
    builder: 'claude/mac-look-class-settings',
    states: [
      { id: 'settings--page', name: 'The Page', mac: 'settings-demo-NSAppearanceNameAqua', go: at('/settings') },
    ],
  },
  REPORTING,
  {
    page: 'Sign In',
    builder: '',
    states: [
      { id: 'sign-in--page', name: 'Sign In', mac: '', isSignedOut: true, go: at('/login.html') },
      {
        id: 'sign-in--sign-up',
        name: 'Sign Up',
        mac: '',
        isSignedOut: true,
        go: async page => {
          await page.goto(`${page.site}/login.html`);
          await page.getByRole('tab', { name: 'Sign Up' }).click();
        },
      },
    ],
  },
];
