// What a student handed in together, in the Grader: the teacher sees every part of it, whichever two or three they are.
// Demo Mode's sample class, with one student's hand-in made up of the class's own samples of each.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { NO_WORKER, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader, openGradebook, openGrader } from './new-grader.js';

const [WHO, STUDENT, PIECE, WORK] = ['Priya Kaur', 'st9', 'Plate Tectonics Presentation', 'sci8a5'];
const LINK = 'https://example.com/plates-talk';
const HANDIN = 'every-part';

test.skip(!ON_LIVE_LAYER, 'It changes the class the live layer’s Demo Mode opens with');
test.use(NO_WORKER);

/** What the hand-in holds of each kind, and its files. */
const PARTS = {
  writing: sample => ({ fields: { writing: sample.of('demo-sub-st8-sci8a4').writing } }),
  photos: () => ({ files: ['demo-sub-st2-sci8a1-p1', 'demo-sub-st2-sci8a1-p2'] }),
  file: () => ({ files: ['demo-sub-st12-kept-kept'] }),
  link: sample => ({ fields: { link: { ...sample.of('demo-rec-sci8a5-st4').link, url: LINK, by: STUDENT } } }),
  recording: sample => ({
    fields: { recording: sample.of('demo-rec-sci8a5-st9').recording },
    files: ['demo-rec-sci8a5-st9-1', 'demo-rec-sci8a5-st9-2'],
  }),
};

/** The sample class, where this is all that is in on the piece. */
function handedIn(kinds) {
  const sample = JSON.parse(readFileSync(resolve('door/sampleClass.json'), 'utf8'));
  const { things } = sample;
  const of = id => things.find(each => each.id === id).fields;
  const made = kinds.map(kind => PARTS[kind]({ of }));
  const files = made
    .flatMap(({ files: ids = [] }) => ids)
    .map(id => {
      const fields = { ...of(id), handin: HANDIN };
      const own = `${HANDIN}-${id}`;
      if (sample.files[id]) sample.files[own] = sample.files[id];
      return { thing: 'file', id: own, fields };
    });
  const fields = { student: STUDENT, work: WORK, version: 1, onPaper: false, isByStudent: true, isLate: false };
  const handin = {
    ...things.find(({ id }) => id === 'demo-rec-sci8a5-st9'),
    id: HANDIN,
    fields: Object.assign(fields, ...made.map(each => each.fields ?? {})),
  };
  const gone = things.filter(each => each.thing === 'handin' && each.fields.work === WORK).map(({ id }) => id);
  Object.assign(of(WORK), { takes: ['photos', 'files', 'writing', 'recording', 'link'] });
  sample.things = [
    ...things.filter(each => !gone.includes(each.id) && !gone.includes(each.fields.handin)),
    handin,
    ...files,
  ];
  return sample;
}

const side = page => grader(page).getByRole('region', { name: 'Student Work' });

/** What the teacher sees of each kind. */
const SEEN = {
  writing: page => expect(side(page)).toContainText('Heating and Cooling Curves of Water'),
  photos: async page => {
    for (const name of ['Page 1 of 2', 'Page 2 of 2']) {
      const picture = side(page).getByRole('img', { name, exact: true });
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    }
  },
  file: page => expect(side(page).getByRole('button', { name: 'Download the Word File' })).toBeVisible(),
  link: page => expect(side(page).getByRole('link', { name: 'Open in a New Tab' })).toHaveAttribute('href', LINK),
  recording: page => expect(side(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible(),
};

const TOGETHER = [
  ['writing', 'photos'],
  ['writing', 'link'],
  ['writing', 'recording'],
  ['photos', 'file'],
  ['photos', 'link'],
  ['photos', 'recording'],
  ['file', 'link'],
  ['file', 'recording'],
  ['link', 'recording'],
  ['writing', 'photos', 'link'],
  ['writing', 'photos', 'recording'],
  ['photos', 'link', 'recording'],
];

for (const kinds of TOGETHER)
  test(`${kinds.join(' and ')} handed in together: the teacher sees each`, async ({ page }) => {
    await page.route('**/assets/sampleClass*.js', route =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `export default ${JSON.stringify(handedIn(kinds))}`,
      }),
    );
    await openDemo(page);
    await openGradebook(page);
    await openGrader(page, WHO, PIECE);
    await page.setViewportSize({ width: 1440, height: 900 });
    if (process.env.FV_SHOTS) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${process.env.FV_SHOTS}/${kinds.join('-')}.png` });
    }
    for (const kind of kinds) await SEEN[kind](page);
  });
