// The Reporting page's states for the boards (states.mjs): Write Comments, Print Reports, and the Gradebook's Print Grades.
const button = (page, name) => page.getByRole('button', { name, exact: true });

const comments = async page => {
  await page.goto(`${page.site}/reports?course=sci8&tab=questionnaire&student=st1`);
  await page.getByRole('heading', { name: 'Teacher Comment' }).waitFor();
};
const editing = async page => {
  await comments(page);
  await page.getByRole('textbox', { name: 'Teacher comment. Click to type.' }).click();
};
const generated = async page => {
  await page.goto(`${page.site}/reports?course=sci8&tab=questionnaire&student=st2`);
  await page
    .getByRole('button', { name: /^Generate/ })
    .first()
    .click();
};
/** A box's heading is the button that opens it. */
const opened = name => async page => {
  await comments(page);
  const box = page.getByRole('region', { name, exact: true });
  await box.getByRole('heading', { level: 2 }).getByRole('button').click();
  await box.evaluate(el => el.scrollIntoView({ block: 'start' }));
};
const someApproved = async page => {
  await comments(page);
  for (let each = 0; each < 3; each += 1) {
    await page.getByRole('button', { name: /^Approve and Next/ }).click();
    await page.waitForTimeout(500);
  }
};

const print = async page => {
  await page.goto(`${page.site}/reports?course=sci8&tab=progress`);
  await page.getByText('for the class, double-sided').waitFor();
};
const choices = async page => {
  await print(page);
  await page
    .getByRole('button', { name: /^Assessments/, expanded: false })
    .first()
    .click();
};
const panelEnd = async page => {
  await print(page);
  const closed = page.getByRole('main').getByRole('button', { name: /^(Feedback Pages|Add a Part)/, expanded: false });
  while (await closed.count()) await closed.first().click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Add a Part/ })
    .evaluate(el => {
      for (let at = el.parentElement; at; at = at.parentElement) at.scrollTop = at.scrollHeight;
    });
};
const zoomedOut = async page => {
  await print(page);
  for (let each = 0; each < 3; each += 1) await button(page, 'Zoom Out').click();
};
const printBox = async page => {
  await print(page);
  await page.locator('[data-print-button]').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Print \d+ Page/ })
    .waitFor();
};
const printGrades = async page => {
  await page.goto(`${page.site}/gradebook`);
  await button(page, 'More').click();
  await page.getByRole('menuitem', { name: 'Print Grades' }).click();
  await page
    .getByRole('dialog', { name: 'Print Grades' })
    .getByRole('button', { name: /^Print \d+ Page/ })
    .waitFor();
};

const states = [
  ['comments', 'Write Comments, With One Written', 'comments-light', comments],
  ['comments-generated', 'A Comment Just Generated', 'comments-generated-light', generated],
  ['comments-editing', 'A Comment Being Edited', 'comments-editing-light', editing],
  ['comments-only-you', 'Observations Open, With Only You', 'comments-open-light', opened('Observations')],
  ['comments-class', 'For the Class Open', 'comments-class-light', opened('For the Class')],
  ['comments-list', 'The Class’s List, With Some Approved', 'comments-list-light', someApproved],
  ['print', 'Print Reports', 'print-light', print],
  ['print-choices', 'A Part’s Choices Open', 'print-choices-light', choices],
  ['print-panel-end', 'The Parts Panel at Its End', 'print-panel-end-light', panelEnd],
  ['print-zoomed-out', 'A Report Zoomed Out', 'print-zoomed-out-light', zoomedOut],
  ['print-box', 'The Print Box', 'print-box', printBox],
  ['print-grades', 'Print Grades', 'print-box-NSAppearanceNameAqua', printGrades],
];
export const REPORTING = {
  page: 'Reporting',
  builder: 'claude/mac-look-reports',
  states: states.map(([id, name, mac, go]) => ({ id: `reporting--${id}`, name, mac, go })),
};
