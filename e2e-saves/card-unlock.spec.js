// A student's card locks after five wrong tries, and only the teacher can open it. Student Cards says a card is unlocked
// only once it is: whether the student's page opens is asked of the database (fv.card_why), as the page itself asks.
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'today’s cards are the old database’s, and nothing here makes one there');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const list = page => page.getByRole('region', { name: 'Students', exact: true });
const locks = page => list(page).getByText('Locked: 5 wrong tries');
const NOT_LOADED = 'Could not load the cards. Check the connection and try again.';

/** Ada's and Ben's cards, locked. Answers with why each one's page doesn't open: null when it does. */
async function lockedCards(database) {
  const students = [await database.student('Ada'), await database.student('Ben')];
  const whose = students.map(quoted).join(', ');
  await ask(`insert into fv.card_key (key_id) values ('abcdef01') on conflict (is_only) do update set key_id = 'abcdef01';
    delete from fv.card where student_id in (${whose});
    insert into fv.card (id, class_id, student_id, seq, code_tag, key_id, works_until, printed_at, locked_at, wrong_tries)
    select gen_random_uuid(), class_id, id, 1, md5(random()::text) || md5(random()::text), 'abcdef01',
           current_date + 60, now(), now(), 5
      from fv.student where id in (${whose})`);
  return async () => {
    const rows =
      await ask(`select coalesce(fv.card_why(k.id), 'opens') from fv.card k join fv.student s on s.id = k.student_id
                            where k.student_id in (${whose}) order by s.position`);
    return rows.split('\n');
  };
}

async function openCards(page) {
  await page.goto('/class-settings?manage=student-page');
  await expect(locks(page)).toHaveCount(2);
}

test('Unlock All when the list of cards can’t be read: they still say Locked, and the next press unlocks them', async ({
  page,
  database,
  saves,
}) => {
  const why = await lockedCards(database);
  await openCards(page);
  let failed = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (name !== 'class_cards') return (await land())();
    failed += 1;
    return route.abort('failed');
  };
  await button(page, 'Unlock All').click();
  await expect.poll(() => failed).toBeGreaterThan(0);
  await expect(locks(page)).toHaveCount(2);
  await expect(page.getByText(NOT_LOADED)).toBeVisible();
  expect(await why()).toEqual(['locked', 'locked']);

  saves.onSave = null;
  await button(page, 'Unlock All').click();
  await expect(locks(page)).toHaveCount(0);
  expect(await why()).toEqual(['opens', 'opens']);
});

test('a slow Unlock says Locked until it is done, and never Locked again after', async ({ page, database, saves }) => {
  const why = await lockedCards(database);
  await openCards(page);
  let pass = () => {};
  const held = new Promise(resolve => (pass = resolve));
  let isHeld = false;
  saves.onSave = async ({ name, land }) => {
    if (name === 'unlock_cards') {
      isHeld = true;
      await held;
    }
    return (await land())();
  };
  await button(page, 'Unlock Ada Birch’s Card').click();
  await expect.poll(() => isHeld).toBe(true);
  await expect(locks(page)).toHaveCount(2);

  // The list is read again before the server has heard.
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('tab', { name: 'Student Page' }).click();
  await expect(list(page).getByText('Loading cards…')).toBeVisible();
  // Time for a list that didn't wait for the Unlock to land first: it would say Locked, and not be read again for a minute.
  await page.waitForTimeout(1500);
  pass();
  await expect(locks(page)).toHaveCount(1);
  expect(await why()).toEqual(['opens', 'locked']);
});

test('Unlock with no internet: the card still says Locked, and unlocks once back online', async ({
  page,
  database,
}) => {
  const why = await lockedCards(database);
  await openCards(page);
  await page.context().setOffline(true);
  await button(page, 'Unlock Ada Birch’s Card').click();
  await expect(page.getByText(NOT_LOADED)).toBeVisible();
  await expect(locks(page)).toHaveCount(2);
  expect(await why()).toEqual(['locked', 'locked']);

  await page.context().setOffline(false);
  await button(page, 'Unlock Ada Birch’s Card').click();
  await expect(locks(page)).toHaveCount(1);
  expect(await why()).toEqual(['opens', 'locked']);
});
