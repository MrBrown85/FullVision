// Print Reports in the rebuilt Reporting page (features/print-reports/), in Demo Mode: whose report is on each page, what
// is kept out of it, and what is saved. It names the lines of docs/plans/reporting-print-parity.md it holds.
import { expect, test } from '@playwright/test';
import { isBrowsersOwn, NEW_APP, NO_WORKER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  roster,
  pages,
  part,
  box,
  bar,
  copies,
  undo,
  button,
  open,
  visit,
  student,
  pick,
  isPrinting,
  printed,
  close,
  paper,
  savedSetup,
} from './new-print-reports.js';
import qrcode from '../vendor/qrcode.js';
import { ALICE, CID, id, server, workSeed } from './work-stand-in.js';

test.use({ viewport: { width: 1440, height: 900 }, ...NO_WORKER });

test('prints everyone picked, each on pages of their own with the grade the class list has, and nobody else (AB1 Z2 Z19)', async ({
  page,
}) => {
  test.slow();
  await open(page, ['header', 'course-grade', 'assessments']);
  const everyone = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('gb-students-sci8')).map(s => `${s.preferred || s.firstName} ${s.lastName}`),
  );
  const words = { DEV: 'Developing', PRF: 'Proficient', EXT: 'Extending', EMG: 'Emerging' };
  const grades = {};
  for (const name of everyone) grades[name] = words[(await student(page, name).innerText()).match(/[A-Z]{3}$/)?.[0]];

  await button(page, 'Everyone').click();
  await bar(page).click();
  await expect(box(page).getByLabel('Which Students')).toHaveValue('all');
  await box(page)
    .getByRole('button', { name: /^Print \d+ Pages$/ })
    .click();
  await button(page, 'Print Without Them').click();
  await isPrinting(page);
  await expect(page.locator('html')).toHaveAttribute(
    'data-printing',
    /^Progress Reports – Science 8 Block A – Term 2$/,
  );

  const sides = await paper(page);
  expect(sides.length % 2).toBe(0);
  // A page with nobody's name is the blank back of the one before it.
  const whose = sides.map(side => everyone.filter(name => side.includes(close(name))));
  expect(whose.filter(names => names.length > 1)).toEqual([]);
  expect(sides.filter((side, i) => side && !whose[i].length)).toEqual([]);
  for (const name of everyone) {
    const own = sides.filter((_, i) => whose[i][0] === name).join(' ');
    expect(own, name).toContain(`OverallProficiency${grades[name]}`);
  }
});

test('This Student prints that student alone (Z2 P8)', async ({ page }) => {
  await open(page, ['header', 'course-grade']);
  await pick(page, 'Priya Kaur');
  await bar(page).click();
  await expect(box(page).getByLabel('Which Students')).toHaveValue('one');
  await box(page).getByRole('button', { name: 'Print 2 Pages' }).click();
  await isPrinting(page);
  await expect(page.locator('html')).toHaveAttribute(
    'data-printing',
    'Progress Report – Priya Kaur – Science 8 Block A – Term 2',
  );
  const [front, back] = await paper(page);
  expect(front).toContain('PriyaKaur');
  expect(back).toBe('');
});

test('with every part on, nothing a teacher or student said in private is on paper, and no code but the page’s own (AB11 U10 U21 U24 U25 Y15 Y16 Y20 Y21)', async ({
  page,
}) => {
  test.slow();
  await openDemo(page);
  const seed = () => {
    const change = (part, to) => {
      const key = `gb-${part}-sci8`;
      const value = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key, JSON.stringify(to(value) ?? value));
    };
    const day = new Date().toLocaleDateString('en-CA');
    const note = (text, more) => ({ id: text, text, dims: [], created: day, date: day, ...more });
    change('quick-obs', all => {
      all.st1 = [
        note('Shares her notes', { sentiment: 'strength' }),
        note('Secret concern', { sentiment: 'concern' }),
        note('Secret note', { sentiment: 'note' }),
        note('Secret reflection', { context: 'reflection' }),
        note('Secret from the Grader', { sentiment: 'strength', assignmentContext: { assessmentId: 'sci8a5' } }),
      ];
    });
    change('overrides', () => ({ st1: { QP1: { level: 4, reason: 'Secret reason', date: day } } }));
    change('students', all => {
      all.find(({ id }) => id === 'st1').dateOfBirth = '2012-03-04';
    });
    change('questionnaires', all => {
      for (const each of all) if (each.report_period) each.report_period = 2;
    });
    change('responses', all => {
      const [shield, step] = [all['q-demo-nov'].st1[0].answers, all['q-demo-goal'].st1[0].answers];
      shield['q-demo-nov-1'] = { num: null, text: 'Secret strength', json: ['Secret strength', '', '', ''] };
      shield['q-demo-nov-3'].json = { levels: { PAR: 2, PPI: 3 }, why: { PAR: 'I forget to check on them.' } };
      step['q-demo-goal-2'] = { num: null, text: 'Ask for the lab sheet early.', json: null };
      step['q-demo-goal-5'] = { num: null, text: 'Secret step', json: null };
      all['q-demo-about'].st1[0].answers['q-demo-about-8'].text = 'Secret from home';
    });
    const made = (aid, transcript, theirs) => {
      const parts = [{ id: aid, name: 'One', by: 'st1', speakers: ['st1'], ms: 9000, keep: [[0, 9000]], peaks: [] }];
      const link = { url: 'https://example.org/secret-link', at: day };
      const said = (by, text) => text && { by, lines: [{ at: 1000, text }] };
      const rec = { assessmentId: aid, parts, status: 'sent', link, transcript: said('students', transcript) };
      return { aid, sid: 'st1', rec, comments: [], transcript: said('teacher', theirs) };
    };
    change('student-recordings', all => {
      all.items = [made('sci8a5', 'Our plates moved apart.', null), made('sci8a16', null, 'Secret transcript')];
    });
  };
  await page.evaluate(seed);
  const parts = ['header', 'proficiency', 'legend', 'assessments', 'category-summary', 'course-grade'];
  const more = [
    'term-attendance',
    'progress',
    'next-steps',
    'teacher-narrative',
    'self-assessment',
    'learner-dimensions',
  ];
  const forms = ['student-reflection-learning', 'student-reflection-habits', 'student-page', 'parent-response'];
  const one = {
    ...{ v: 1, setup: '', parts: [...parts, ...more, ...forms], options: { header: { studentPage: true } } },
    feedback: { rubrics: true, comments: true, observations: true },
  };
  await page.evaluate(text => localStorage.setItem('gb-report-config-sci8', text), JSON.stringify({ one }));
  await visit(page);
  await pick(page, 'Cece Adeyemi');
  const codes = pages(page).getByRole('img', { name: 'QR code for the Student Page' }).locator('path');
  await expect(codes).toHaveCount(2);
  const drawn = await codes.evaluateAll(all => all.map(at => at.getAttribute('d')));
  const code = qrcode(1, 'L');
  code.addData('HTTPS://FULLVISION.CA/S', 'Alphanumeric');
  code.make();
  const squares = [...Array(21).keys()].flatMap(y =>
    [...Array(21).keys()].flatMap(x => (code.isDark(y, x) ? `M${x + 1},${y + 1}h1v1h-1z` : [])),
  );
  expect(drawn).toEqual([squares.join(''), squares.join('')]);

  await bar(page).click();
  await box(page)
    .getByRole('button', { name: /^Print \d/ })
    .click();
  await button(page, 'Print Without Them')
    .click({ timeout: 2000 })
    .catch(() => {});
  await isPrinting(page);
  // Black and white, as it is photocopied.
  const coloured = await page.locator('[data-paper-reports] [data-prints]').evaluate(at => {
    const looks = ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'fill'];
    // A mixed one reads "color(srgb 0.88 0.88 0.88)".
    const isGrey = value =>
      /^(rgba?|color)\(/.test(value) &&
      new Set((value.match(/[\d.]+/g) ?? []).slice(0, 3).map(part => Number(part).toFixed(2))).size === 1;
    return [...at.querySelectorAll('*')].flatMap(each => {
      const style = getComputedStyle(each);
      return looks.map(look => style[look]).filter(value => value !== 'none' && !isGrey(value));
    });
  });
  expect(coloured).toEqual([]);
  const words = (await paper(page)).join(' ');
  for (const said of ['Shares her notes', 'I forget to check on them.', 'Our plates moved apart.'])
    expect(words).toContain(close(said));
  expect(words).toContain(close('What I’ll do next').replace('’', "'"));
  expect(words).toContain(close('Ask for the lab sheet early.'));
  expect(words).not.toMatch(/secret/i);
  expect(words).not.toMatch(/2012|March4|PositivePersonal|Beginning|example\.org/);
});

// What each is comes from docs/plans/reporting-print-parity.md (Y15, S25, S29, U7, U10): a report has its own term's.
test('each report prints its own term’s observations, comment, attendance, habits, focus area and student’s words, and no other’s', async ({
  page,
}) => {
  test.slow();
  await openDemo(page);
  const later = await page.evaluate(() => {
    const read = part => JSON.parse(localStorage.getItem(`gb-${part}-sci8`));
    const keep = (part, value) => localStorage.setItem(`gb-${part}-sci8`, JSON.stringify(value));
    const [fall, winter] = read('courseconfig').reportingTerms;
    const seen = (text, day) => ({ id: text, text, dims: [], sentiment: 'strength', created: day, date: day });
    keep('quick-obs', {
      ...read('quick-obs'),
      st1: [
        seen('Fall begins', fall.starts_on),
        seen('Fall ends', fall.ends_on),
        seen('Winter begins', winter.starts_on),
        seen('Before the year', '2020-10-01'),
      ],
    });
    const habits = rating =>
      Object.fromEntries(['completes', 'ready', 'others', 'part', 'feedback', 'devices'].map(key => [key, rating]));
    const ratings = read('term-ratings');
    ratings.st1 = {
      'term-1': { narrative: 'Fall comment.', habits: habits(1), absences: 31, lates: 12, focusSectionId: 'QP4' },
      'term-2': { narrative: 'Winter comment.', habits: habits(4), absences: 74, lates: 45, focusSectionId: 'PA5' },
    };
    keep('term-ratings', ratings);
    const all = read('scores');
    for (const score of all.st1) score.reportNote = 'Only for the comment';
    keep('scores', all);
    const isLater = ({ id, date, rubricId }) =>
      rubricId && date > fall.ends_on && all.st1.some(({ assessmentId }) => assessmentId === id);
    return read('assessments').find(isLater).title;
  });
  const parts = ['header', 'term-attendance', 'progress', 'teacher-narrative', 'self-assessment', 'learner-dimensions'];
  const options = { 'learner-dimensions': { desc: false, scale: false }, progress: { list: false } };
  const feedback = { rubrics: true, comments: true, observations: true };
  const one = { v: 1, setup: '', parts, options, feedback };
  await page.evaluate(text => localStorage.setItem('gb-report-config-sci8', text), JSON.stringify({ one }));
  await visit(page);
  await pick(page, 'Cece Adeyemi');

  /** The words on the paper of one report. */
  const print = async name => {
    await page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption({ label: name });
    await expect(part(page, 'header')).toContainText(name);
    await bar(page).click();
    await box(page)
      .getByRole('button', { name: /^Print \d/ })
      .click();
    await isPrinting(page);
    const words = (await paper(page)).join(' ');
    await printed(page);
    return words;
  };
  const own = {
    'Term 1': [
      ...['Fall begins', 'Fall ends', 'Fall comment.', 'Classes Absent 31', 'Times Late 12', 'Rarely'],
      ...['Progress: Hypotheses', 'I set goals but I forget to check on them.'],
    ],
    'Term 2': [
      ...['Winter begins', 'Winter comment.', 'Classes Absent 43', 'Times Late 33', 'Consistently'],
      ...['Progress: Drawing Conclusions', later],
    ],
  };
  const never = ['Before the year', 'Only for the comment'];
  for (const [name, other] of [
    ['Term 1', 'Term 2'],
    ['Term 2', 'Term 1'],
  ]) {
    const words = await print(name);
    for (const said of own[name]) expect.soft(words, name).toContain(close(said));
    for (const said of [...own[other], ...never]) expect.soft(words, name).not.toContain(close(said));
  }
});

test('a grade not returned yet is left out, and is asked about before it is returned (Z13 Z14 Z15)', async ({
  page,
}) => {
  test.slow();
  await open(page, ['header', 'assessments']);
  // Demo Mode's two drafts have a note and no level: give each Proficient.
  await page.evaluate(() => {
    const scores = JSON.parse(localStorage.getItem('gb-scores-sci8'));
    for (const score of Object.values(scores).flat())
      if (score.assessmentId === 'sci8a21' && score.note && !score.score) score.score = 3;
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  await visit(page);
  const row = part(page, 'assessments').getByText('Light Refraction Lab', { exact: true }).locator('..');
  await pick(page, 'Liv Zhao');
  const wordsOn = async () => (await row.innerText()).split('\n').filter(word => word && word !== '−');
  const draft = await wordsOn();
  // Its day moves with the calendar, as all of Demo Mode's do.
  expect(draft).toEqual([expect.any(String), 'Light Refraction Lab', 'Labs & Investigations']);

  await bar(page).click();
  await box(page)
    .getByRole('button', { name: /^Print \d/ })
    .click();
  const question = page.getByRole('dialog', { name: '1 Grade Isn’t Returned Yet' });
  await expect(question).toContainText('Light Refraction Lab');
  await expect(question).toContainText('Liv');
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(page.locator('html')).not.toHaveAttribute('data-printing');

  await box(page)
    .getByRole('button', { name: /^Print \d/ })
    .click();
  await question.getByRole('button', { name: 'Return Them, Then Print' }).click();
  await isPrinting(page);
  expect((await paper(page)).join(' ')).toMatch(/LightRefractionLabLabs&InvestigationsProficient/);
  await printed(page);
  // Maya's, which wasn't in this print, still waits.
  await pick(page, 'Maya Wilson');
  expect(await wordsOn()).toEqual(draft);
});

test('a copy is kept as it printed, whatever changes after, and Didn’t Print takes it away (AA1 AA3 AA4 Z3 Z20)', async ({
  page,
}) => {
  await open(page, ['header', 'course-grade', 'legend']);
  await pick(page, 'Priya Kaur');
  const print = async () => {
    await bar(page).click();
    await box(page)
      .getByRole('button', { name: /^Print \d/ })
      .click();
    await isPrinting(page);
  };
  await print();
  const live = await paper(page);
  await expect(copies(page)).toHaveCount(0);
  await printed(page);
  await expect(page.getByText('Saved as Printed')).toBeVisible();
  await expect(copies(page).locator('option')).toHaveText(['Live', /^Printed /]);

  await part(page, 'legend').hover();
  await button(page, 'Hide Proficiency Legend').click();
  await expect(part(page, 'legend')).toHaveCount(0);
  await bar(page).click();
  await expect(box(page).getByLabel('Which Students').locator('option')).toHaveText([
    'This Student · Priya Kaur',
    'All Students · 1',
    /^Changed Since the Last Print · 1 · /,
  ]);
  await page.keyboard.press('Escape');

  await copies(page).selectOption({ index: 1 });
  await expect(pages(page).getByText('BC Proficiency Scale')).toBeVisible();
  await expect(pages(page).getByRole('button')).toHaveCount(0);
  await button(page, 'Print This Copy').click();
  await isPrinting(page);
  expect(await paper(page)).toEqual(live);
  await printed(page);

  await copies(page).selectOption('Live');
  await print();
  await printed(page);
  await expect(copies(page).locator('option')).toHaveCount(3);
  await button(page, 'Didn’t Print').click();
  await expect(copies(page).locator('option')).toHaveCount(2);
});

test('a kept copy shows the student its row names, and never another’s report under that name (O22 AA3 R14)', async ({
  page,
}) => {
  await open(page, ['header', 'course-grade', 'legend']);
  await pick(page, 'Priya Kaur');
  await student(page, 'Noor Al-Rashid').click({ modifiers: ['Shift'] });
  await button(page, 'Everyone').click();
  await bar(page).click();
  await box(page).getByRole('button', { name: 'Print 4 Pages' }).click();
  await isPrinting(page);
  await printed(page);
  await button(page, 'One Student').click();
  // The live reports have no scale now, so a scale on screen is the copy's.
  const scale = page.getByRole('switch', { name: 'Proficiency Legend' });
  await scale.focus();
  await page.keyboard.press('Space');
  await expect(part(page, 'legend')).toHaveCount(0);

  const copy = page.locator('[data-copy]');
  const isTheirs = async name => {
    await expect(copy.getByText('BC Proficiency Scale')).toHaveCount(1);
    await expect(copy.getByRole('heading', { level: 1 })).toHaveText([name]);
    await expect(roster(page).locator('[aria-current]')).toHaveText(new RegExp(name));
  };
  // On someone who isn't in it: it opens on one who is.
  await pick(page, 'Liv Zhao');
  await copies(page).selectOption({ index: 1 });
  await isTheirs('Noor Al-Rashid');
  for (const name of ['Priya Kaur', 'Noor Al-Rashid']) {
    await student(page, name).click();
    await isTheirs(name);
  }
  // Someone who isn't in it has only the report as it is now.
  await student(page, 'Liv Zhao').click();
  await expect(copy).toHaveCount(0);
  await expect(copies(page)).toHaveValue('');
  await expect(pages(page).getByRole('heading', { level: 1 })).toHaveText('Liv Zhao');

  // The panel stays beside a copy, and a change goes back to the reports it changes.
  await student(page, 'Priya Kaur').click();
  await copies(page).selectOption({ index: 1 });
  await isTheirs('Priya Kaur');
  await page.getByRole('switch', { name: 'Overall Proficiency' }).focus();
  await page.keyboard.press('Space');
  await expect(copy).toHaveCount(0);
  await expect(part(page, 'header')).toBeVisible();
  await expect(part(page, 'course-grade')).toHaveCount(0);
});

test('a part or row taken off one student’s report stays on everyone else’s, and all of it is saved (R9 V2 V6 V11)', async ({
  page,
}) => {
  await open(page, ['header', 'proficiency', 'legend']);
  await pick(page, 'Priya Kaur');
  await page.getByRole('group', { name: 'Changes Apply To' }).getByRole('button', { name: 'Priya' }).click();
  await part(page, 'legend').hover();
  await button(page, 'Hide Proficiency Legend').click();
  await part(page, 'proficiency').getByText('Evaluating', { exact: false }).hover();
  await button(page, 'Remove Evaluating from the report').click();
  await expect(part(page, 'proficiency')).not.toContainText('Evaluating');

  await visit(page);
  await pick(page, 'Priya Kaur');
  await expect(part(page, 'proficiency')).not.toContainText('Evaluating');
  await expect(part(page, 'legend')).toHaveCount(0);
  await pick(page, 'Noor Al-Rashid');
  await expect(part(page, 'proficiency')).toContainText('Evaluating');
  await expect(part(page, 'legend')).toHaveCount(1);

  const before = await savedSetup(page);
  await page.getByRole('switch', { name: 'Proficiency Legend' }).focus();
  await page.keyboard.press('Space');
  await expect(part(page, 'legend')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(part(page, 'legend')).toHaveCount(1);
  expect(await savedSetup(page)).toEqual(before);
});

test('a comment changed on the page never prints until it is saved, and is saved to that student alone (X5 X6 X7 X8)', async ({
  page,
}) => {
  await open(page, ['header', 'teacher-narrative']);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('gb-term-ratings-sci8')));
  const before = await saved();
  const [id] = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('gb-students-sci8')).flatMap(s => (s.lastName === 'Kaur' ? [s.id] : [])),
  );
  await pick(page, 'Priya Kaur');
  await button(page, 'Edit Priya’s comment').click();
  await page.keyboard.type(' She leads.');
  await bar(page).click();
  const question = page.getByRole('group', { name: 'Save your changes to Priya’s comment?' });
  await expect(question).toContainText('2 words added');
  await expect(box(page)).toHaveCount(0);
  await question.getByRole('button', { name: 'Keep Editing' }).press('Escape');
  await bar(page).click();
  await expect(question).toContainText('Save or discard before printing.');
  await expect(box(page)).toHaveCount(0);
  expect(await saved()).toEqual(before);

  await question.getByRole('button', { name: 'Save' }).click();
  await expect(part(page, 'teacher-narrative')).toContainText('She leads.');
  const after = await saved();
  expect(after[id]['term-2'].narrative).toBe(before[id]['term-2'].narrative + ' She leads.');
  expect({ ...after, [id]: null }).toEqual({ ...before, [id]: null });
  await undo(page).click();
  await expect(part(page, 'teacher-narrative')).not.toContainText('She leads.');
  expect((await saved())[id]['term-2'].narrative).toBe(before[id]['term-2'].narrative);
});

test('a comment being typed is on no way out of the page lost, and closing the tab asks first (X10 P11)', async ({
  page,
}) => {
  const [asked, words] = [[], ' She leads the lab.'];
  page.on('dialog', dialog => {
    asked.push(dialog.type());
    dialog.dismiss();
  });
  await open(page, ['header', 'teacher-narrative']);
  await pick(page, 'Priya Kaur');
  await button(page, 'Edit Priya’s comment').click();
  await page.keyboard.type(words);
  // With no press outside the editor, as Back or a key goes.
  const go = locator => locator.evaluate(at => at.click());
  const isKept = async () => {
    await pick(page, 'Priya Kaur');
    await expect(pages(page)).toContainText('Unsaved changes');
    await expect(pages(page).locator('ins')).toHaveText(words);
  };
  await go(page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }));
  await expect(page.getByRole('article').first()).toBeVisible();
  await go(page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }));
  await go(page.getByRole('tab', { name: 'Print Reports' }));
  await isKept();
  await go(page.getByRole('tab', { name: 'Write Comments' }));
  await expect(page.getByRole('heading', { name: 'Teacher Comment' })).toBeVisible();
  await go(page.getByRole('tab', { name: 'Print Reports' }));
  await isKept();
  // Everyone doesn't ask.
  await button(page, 'Everyone').click();
  await expect(button(page, 'Everyone')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'One Student').click();
  await isKept();
  const question = page.getByRole('group', { name: 'Save your changes to Priya’s comment?' });
  await expect(question).toHaveCount(0);
  // Next does, and stays until it is answered.
  await button(page, 'Next Student').first().click();
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pages(page).getByRole('heading', { level: 1 })).toHaveText('Priya Kaur');

  await page.close({ runBeforeUnload: true });
  await expect.poll(() => asked).toEqual(['beforeunload']);
  await isKept();
  // Sign Out asks once, in FullVision.
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sign Out Anyway' }).click();
  await expect(page).toHaveURL(/login/);
  expect(asked).toHaveLength(1);
});

test('a comment left unsaved stops Print Reports on its own student, picked or not (X8)', async ({ page }) => {
  await open(page, ['header', 'teacher-narrative']);
  await pick(page, 'Priya Kaur');
  await button(page, 'Edit Priya’s comment').click();
  await page.keyboard.type(' She leads.');
  await pick(page, 'Liv Zhao');
  await student(page, 'Noor Al-Rashid').click({ modifiers: ['Shift'] });
  await bar(page).click();
  const question = page.getByRole('group', { name: 'Save your changes to Priya’s comment?' });
  await expect(question).toContainText('Save or discard before printing. 2 words added');
  await expect(pages(page).getByRole('heading', { level: 1 })).toHaveText('Priya Kaur');
  await expect(box(page)).toHaveCount(0);
});

test('a new day alone is no change since the last print (Z4)', async ({ page }) => {
  await open(page, ['header', 'assessments'], { options: { assessments: { missingOnly: true } } });
  const asOf = pages(page).getByText(/^As of /);
  for (const row of await roster(page).getByRole('listitem').getByRole('link').all()) {
    await row.click();
    await expect(row).toHaveAttribute('aria-current');
    if (await asOf.count()) break;
  }
  const [name, before] = [await pages(page).getByRole('heading', { level: 1 }).innerText(), await asOf.innerText()];
  await bar(page).click();
  await box(page).getByRole('button', { name: 'Print 2 Pages' }).click();
  await isPrinting(page);
  await printed(page);

  await page.clock.setFixedTime(Date.now() + 24 * 3600_000);
  await visit(page);
  await pick(page, name);
  await expect(asOf).not.toHaveText(before);
  // One who has never printed is the only change.
  const other = roster(page).getByRole('listitem').filter({ hasNotText: name }).first();
  await other.getByRole('link').click({ modifiers: ['Shift'] });
  await bar(page).click();
  await expect(box(page).getByLabel('Which Students').locator('option')).toHaveText([
    /^This Student · /,
    'All Students · 2',
    /^Changed Since the Last Print · 1 · /,
  ]);
});

test('the words of a reflection are typed over where they print, for the class (W1 W3 W5 W13)', async ({ page }) => {
  await open(page, ['header', 'student-reflection-learning']);
  await pick(page, 'Priya Kaur');
  const place = name => pages(page).locator(`[data-words-at="student-reflection-learning|${name}"]`);
  const [first, second] = [await place('statement.0').innerText(), await place('statement.1').innerText()];
  await place('statement.0').fill('I try new things');
  await page.keyboard.press('Enter');
  await expect(place('prompt.0')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Type a statement' }).fill('I ask why');
  await page.keyboard.press('Enter');
  await expect(place('statement.1')).toHaveText('I ask why');
  await expect(place('statement.2')).toHaveText(second);
  await place('statement.1').press('Alt+ArrowUp');
  await expect(place('statement.0')).toHaveText('I ask why');
  await pick(page, 'Noor Al-Rashid');
  await expect(place('statement.1')).toHaveText('I try new things');

  await pages(page).getByRole('button', { name: 'More for I ask why' }).click();
  await page.getByRole('menuitem', { name: 'Reset to Original Wording' }).click();
  await expect(place('statement.0')).toHaveText(first);
  expect((await savedSetup(page)).wording).toEqual({});
});

test('words still being typed for a form are saved when Back, a link or a reload takes the page away (W3 W13)', async ({
  page,
}) => {
  const leave = async () => {
    await page
      .getByRole('navigation')
      .getByRole('link', { name: 'Assignments', exact: true })
      .evaluate(link => link.click());
    await expect(page.getByRole('article').first()).toBeVisible();
    await visit(page);
  };
  await open(page, ['header', 'student-reflection-learning', 'text-block']);
  await pick(page, 'Cece Adeyemi');
  await pages(page).locator('[data-words-at="student-reflection-learning|statement.0"]').first().fill('I ask for help');
  await leave();
  await expect(part(page, 'student-reflection-learning')).toContainText('I ask for help');
  await page.getByRole('button', { name: /^Your Own Text/ }).click();
  await page.getByLabel('Text', { exact: true }).fill('Photo day is Friday.');
  await leave();
  await expect(part(page, 'text-block')).toContainText('Photo day is Friday.');
  // Reloading the tab, or closing it, takes it as suddenly.
  await page.getByRole('button', { name: /^Your Own Text/ }).click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Photo day is Monday.');
  await visit(page);
  await expect(part(page, 'text-block')).toContainText('Photo day is Monday.');

  // A heading being renamed goes the same ways.
  const rename = async words => {
    await part(page, 'student-reflection-learning').locator('[data-title-of]').first().press('Enter');
    await page.getByRole('textbox', { name: 'Heading', exact: true }).fill(words);
  };
  const title = async () => (await savedSetup(page)).titles['student-reflection-learning'];
  await rename('How I Learn');
  await leave();
  expect(await title()).toBe('How I Learn');
  await rename('How I Work');
  await visit(page);
  expect(await title()).toBe('How I Work');
});

for (const [name, tab, words] of [
  ['Print Reports', 'progress', 'Alice Anderson'],
  ['Write Comments', 'questionnaire', 'Teacher Comment'],
])
  test(`${name}, opened by its address, waits to hear which grades are returned`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => isBrowsersOwn(error) || errors.push(error.message));
    await server(page, workSeed(1), 0);
    await page.addInitScript(
      ([cid, student, piece, tag]) => {
        const score = { id: 'e1', assessmentId: piece, tagId: tag, score: 3, date: '2026-11-03', type: 'summative' };
        localStorage.setItem(`gb-scores-${cid}`, JSON.stringify({ [student]: [score] }));
        const { rpc } = window._supabase;
        const heard = new Promise(done => (window.__hear = done));
        if (!sessionStorage.getItem('e2e-holds')) window.__hear();
        window._supabase.rpc = async (name, params) => {
          if (name === 'list_course_grade_returns') await heard;
          return rpc(name, params);
        };
      },
      [CID, ALICE, id(1000), id(51)],
    );
    const main = page.getByRole('main');
    const waits = async () => {
      await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(main).toContainText('Loading');
      await page.evaluate(() => window.__hear());
      await expect(main).toContainText(words);
      expect(errors).toEqual([]);
    };
    // A class opened before is drawn from its saved copy, before the server has said.
    // Its inbox's picture is waited for: Safari reports one cut off as the page is left as an error.
    const picture = page.waitForResponse(/\/storage\/sign\/.*(?<!thumb)\.jpg$/).then(answer => answer.finished());
    await page.goto(`${NEW_APP}/dashboard`);
    await expect.poll(() => page.evaluate(cid => window._savedCopyUsable?.(cid), CID)).toBe(true);
    await picture;
    await page.evaluate(() => sessionStorage.setItem('e2e-holds', 'yes'));
    await page.goto(`${NEW_APP}/reports?course=${CID}&tab=${tab}`);
    await waits();
    await page.reload();
    await waits();
  });
