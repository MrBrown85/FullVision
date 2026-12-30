// Files dropped on the Dashboard's Roll Call go in for the assessment it shows and the student each names, and not before Add
// Work is pressed. Adding work itself is add-work.spec.js. The new layer only.
import { ask, quoted } from './local-database.js';
import { expect, test as base } from './saves.js';
import { usualAfter } from './usual-class.js';
import { IS_NEW } from './where.js';

const test = base.extend({ database: usualAfter });
test.skip(!IS_NEW, 'The new layer only');

/** Drops one picture, 320 wide, on what is given. */
const dropPhoto = (onto, name) =>
  onto.evaluate(async (element, called) => {
    const board = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
    board.getContext('2d').fillRect(20, 20, 90, 60);
    const picture = await new Promise(done => board.toBlob(done, 'image/jpeg'));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([picture], called, { type: 'image/jpeg' }));
    for (const what of ['dragenter', 'dragover', 'drop'])
      element.dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, dataTransfer }));
  }, name);

test('a photo dropped on Roll Call goes in for the assessment shown and the student it names', async ({
  page,
  database,
}) => {
  const id = await database.call('create_course', { p_name: 'Roll Call', p_grade_level: '8' });
  const work = {};
  for (const p_title of ['Leaf Lab', 'Root Lab'])
    work[p_title] = await database.call('create_assessment', { p_course_id: id, p_title, p_score_mode: 'levels' });
  for (const [p_first_name, p_last_name] of [
    ['Wren', 'Abbot'],
    ['Xavi', 'Boone'],
  ])
    await database.call('create_student_and_enroll', { p_course_id: id, p_first_name, p_last_name });
  await ask(`update fv.class set student_page = true, send_work = true where id = ${quoted(id)};
    update fv.assessment set takes = array['photos'] where class_id = ${quoted(id)}`);
  /** Each page stored: whose, and for what. */
  const pages = async () =>
    JSON.parse(
      await ask(`select coalesce(json_agg(json_build_array(p.first_name, a.title)), '[]') from fv.file f
        join fv.handin h on h.id = f.handin_id join fv.student s on s.id = h.student_id
        join fv.person p on p.id = s.person_id join fv.assessment a on a.id = h.assessment_id
       where h.class_id = ${quoted(id)} and f.kind = 'page' and f.arrived_at is not null and h.gone_at is null`),
    );

  await page.goto('/dashboard');
  await page.getByLabel('Select course').selectOption(id);
  const inbox = page.getByRole('region', { name: 'Inbox' });
  await inbox.getByRole('button', { name: 'Roll Call', exact: true }).click();
  await inbox.getByRole('button', { name: /^Assessment: / }).click();
  await page.getByRole('menuitemradio', { name: /^Root Lab/ }).click();
  await dropPhoto(inbox, 'Xavi Boone.jpg');
  await expect(page).toHaveURL(new RegExp(`add-work\\?.*assessment=${work['Root Lab']}`));
  await expect(page.locator('[data-student]').filter({ hasText: 'Boone' }).locator('[data-placed]')).toHaveCount(1);
  await page.waitForTimeout(1500); // for a save that should not be on its way
  expect(await pages()).toEqual([]);
  await page.getByRole('button', { name: 'Add Work for 1 Student', exact: true }).click();
  await expect.poll(pages, { timeout: 45_000 }).toEqual([['Xavi', 'Root Lab']]);
});
