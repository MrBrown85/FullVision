// A box on the Student page, open with what it said, while the teacher's other device changes the same thing. Saved with
// nothing typed, it never puts the old words back over the newer; and words being typed stay, and are what is saved. Each
// is read back from the database, with the time it was saved.
import { ask, quoted } from './local-database.js';
import { leavesNothing, ownClass } from './own-class.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

leavesNothing(test);

const ODETTE = { firstName: 'Odette', lastName: 'Kemp' };
const [ONE, TWO] = ['Measure With Care', 'Draw a Graph'];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const panel = page => page.getByRole('tabpanel');
const fresh = about => `${about} ${Date.now().toString(36)}`;

async function openTab(page, { id, students }, tab) {
  await page.goto(`/student?${new URLSearchParams({ id: students[0], course: id, tab })}`);
  await expect(panel(page).getByRole('heading').first()).toBeVisible();
}

/** The one row a table has for the student, as it is stored, its times included. */
const rowOf = (table, holds) => async () => {
  const where = Object.entries(holds).map(([column, value]) => `${column} = ${quoted(value)}`);
  return ask(`select to_jsonb(t) - 'number' from fv.${table} t where ${where.join(' and ')}`);
};

/** The page asks the server what is new in the class and has the whole answer: with it goes all the class had to send. */
async function heard(page, classId, words = '') {
  const isIt = async answer => {
    if (!answer.url().endsWith('/rpc/exchange')) return false;
    return answer.request().postDataJSON().p_class === classId && (await answer.text()).includes(words);
  };
  await page.context().setOffline(true);
  const answer = page.waitForResponse(isIt);
  await page.context().setOffline(false);
  await answer;
}

/** Opens the box beside a competency, for its first words or to change them. */
const opens = (add, edit) => async page => {
  const all = page.getByText('Add a Goal or Reflection');
  const [first, again] = [button(page, add), button(page, edit)];
  if ((await all.count()) && (await again.count()) === 0) await all.click();
  await first.or(again).click();
};
const core = page => panel(page).locator('section', { has: page.getByRole('heading', { name: 'Core Competencies' }) });

const BOXES = {
  goal: {
    tab: 'profile',
    open: opens(`+ Goal: ${ONE}`, `Edit Goal: ${ONE}`),
    words: page => page.getByLabel(`Goal for ${ONE}`),
    save: page => page.getByLabel(`Goal for ${ONE}`).press('Enter'),
    stored: made => rowOf('progress', { student_id: made.students[0], competency_id: made.competencies[0] }),
  },
  reflection: {
    tab: 'profile',
    open: opens(`+ Reflection: ${TWO}`, `Edit Reflections: ${TWO}`),
    words: page => page.getByLabel(`Self-reflection for ${TWO}`),
    save: page => page.getByLabel(`Self-reflection for ${TWO}`).press('Enter'),
    stored: made => rowOf('progress', { student_id: made.students[0], competency_id: made.competencies[1] }),
  },
  'self-assessment': {
    tab: 'profile',
    open: page =>
      core(page)
        .last()
        .getByRole('button', { name: /: Communicating$/ })
        .click(),
    words: page => core(page).last().getByLabel('In Odette’s words'),
    save: page => button(core(page).last(), 'Save').click(),
    stored: made => rowOf('selfassessment', { student_id: made.students[0] }),
  },
  'level set by hand': {
    tab: 'comps',
    async open(page) {
      const row = panel(page).getByRole('button', { name: new RegExp(`^${ONE}`) });
      if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click();
      await button(page, 'Override Proficiency').or(button(page, 'Edit Override')).click();
      const level = panel(page).getByRole('button', { name: '3 Proficient', exact: true });
      if ((await level.getAttribute('aria-pressed')) !== 'true') await level.click();
    },
    words: page => page.getByLabel('Reason (required)'),
    save: page => button(page, 'Save Override').click(),
    stored: made => rowOf('progress', { student_id: made.students[0], competency_id: made.competencies[0] }),
  },
};

for (const [name, box] of Object.entries(BOXES))
  test(`a ${name} opened and saved with nothing typed leaves the other device’s newer one`, async ({
    page,
    otherDevice,
  }) => {
    const made = await ownClass(fresh(`Newer ${name}`), [ODETTE]);
    const stored = box.stored(made);
    const [old, newer] = [fresh('The old words'), fresh('The newer words')];
    await openTab(page, made, box.tab);
    await box.open(page);
    await box.words(page).fill(old);
    await box.save(page);
    await expect.poll(stored).toContain(old);
    // Open here, with the words as they are, while the other device changes them.
    await box.open(page);
    await expect(box.words(page)).toHaveValue(old);
    const other = await otherDevice();
    await openTab(other, made, box.tab);
    await box.open(other);
    await expect(box.words(other)).toHaveValue(old);
    await box.words(other).fill(newer);
    await box.save(other);
    await expect.poll(stored).toContain(newer);
    const kept = await stored();
    await heard(page, made.id, newer);
    await box.save(page);
    await expect(box.words(page)).toHaveCount(0);
    await heard(page, made.id);
    expect(await stored()).toBe(kept);
  });

for (const name of ['goal', 'reflection'])
  test(`a ${name} being typed stays when a newer one comes, and is what is saved`, async ({ page, otherDevice }) => {
    const box = BOXES[name];
    const made = await ownClass(fresh(`Typed ${name}`), [ODETTE]);
    const stored = box.stored(made);
    const [typed, newer] = [fresh('Half a thought'), fresh('From the other computer')];
    await openTab(page, made, box.tab);
    await box.open(page);
    await box.words(page).fill(typed);
    const other = await otherDevice();
    await openTab(other, made, box.tab);
    await box.open(other);
    await box.words(other).fill(newer);
    await box.save(other);
    await expect.poll(stored).toContain(newer);
    await heard(page, made.id, newer);
    await box.save(page);
    await expect(box.words(page)).toHaveCount(0);
    await heard(page, made.id);
    expect(await stored()).toContain(typed);
  });

test('Edit Student saves only what was changed in it, over the other device’s newer copy', async ({
  page,
  otherDevice,
}) => {
  const made = await ownClass(fresh('Newer details'), [{ ...ODETTE, schoolNumber: 'OLD-1' }]);
  const stored = async () =>
    JSON.parse(
      await ask(`select json_build_array(p.school_number, p.preferred_name) from fv.person p
                   join fv.student s on s.person_id = p.id where s.id = ${quoted(made.students[0])}`),
    );
  const dialog = on => on.getByRole('dialog');
  const number = on => dialog(on).getByLabel(/^Student Number/);
  const save = async on => {
    await button(dialog(on), 'Save').click();
    await expect(dialog(on)).toHaveCount(0);
  };
  await openTab(page, made, 'overview');
  const other = await otherDevice();
  await openTab(other, made, 'overview');
  const changeThere = async newer => {
    await button(other, 'Edit Student').click();
    await number(other).fill(newer);
    await save(other);
    await expect.poll(async () => (await stored())[0]).toBe(newer);
    await heard(page, made.id, newer);
  };
  // Nothing typed.
  await button(page, 'Edit Student').click();
  await expect(number(page)).toHaveValue('OLD-1');
  const first = fresh('NEWER');
  await changeThere(first);
  await save(page);
  await heard(page, made.id);
  expect(await stored()).toEqual([first, null]);
  // Only the preferred name typed.
  await button(page, 'Edit Student').click();
  await dialog(page)
    .getByLabel(/^Preferred/)
    .fill('Riri');
  const second = fresh('NEWEST');
  await changeThere(second);
  await save(page);
  await heard(page, made.id);
  expect(await stored()).toEqual([second, 'Riri']);
});

test('a follow-up opened and saved with nothing changed leaves the other device’s newer one', async ({
  page,
  otherDevice,
}) => {
  const made = await ownClass(fresh('Newer follow-up'), [ODETTE]);
  const [old, newer] = [fresh('The old words'), fresh('The newer words')];
  const { observations, send } = made.device;
  observations.add(made.id, made.students, { words: 'Led the lab', type: 'growth' });
  observations.addFollowUp(made.id, observations.list(made.id)[0].id, { kind: null, words: old });
  await send();
  const stored = rowOf('followup', { class_id: made.id });
  const box = on => on.getByRole('dialog', { name: 'Edit Follow-Up' });
  const open = async on => {
    await openTab(on, made, 'evidence');
    await panel(on)
      .getByRole('button', { name: /^1 Follow-Up/ })
      .click();
    await panel(on)
      .getByRole('button', { name: new RegExp(old) })
      .last()
      .click();
    await expect(box(on).getByRole('textbox')).toHaveValue(old);
  };
  await open(page);
  const other = await otherDevice();
  await open(other);
  await box(other).getByRole('textbox').fill(newer);
  await button(box(other), 'Save').click();
  await expect.poll(stored).toContain(newer);
  const kept = await stored();
  await heard(page, made.id, newer);
  await button(box(page), 'Save').click();
  await expect(box(page)).toHaveCount(0);
  await heard(page, made.id);
  expect(await stored()).toBe(kept);
});

test('words typed in Class Settings give way to newer ones for the same box, and stay when another box changes', async ({
  page,
}) => {
  const made = await ownClass(fresh('Newer class'), [ODETTE]);
  const stored = async () =>
    JSON.parse(
      await ask(`select json_build_array(description, late_work) from fv.class where id = ${quoted(made.id)}`),
    );
  const elsewhere = async fields => {
    made.device.things.set(made.id, 'class', made.id, fields);
    await made.device.send();
    await heard(page, made.id, Object.values(fields)[0]);
  };
  const [description, lateWork] = [page.getByLabel(/^Description/), page.getByLabel(/^Late Work/)];
  await page.goto(`/class-settings?course=${made.id}`);
  // Newer words for the box being typed in win (docs/plans/class-settings-parity.md, A18).
  const theirs = fresh('Room 204');
  await description.fill('Half a thought');
  await elsewhere({ description: theirs });
  await description.blur();
  await heard(page, made.id);
  expect(await stored()).toEqual([theirs, null]);
  // Newer words for another box don't.
  const [mine, others] = [fresh('Hand it in by Friday'), fresh('Room 101')];
  await lateWork.fill(mine);
  await elsewhere({ description: others });
  await lateWork.blur();
  await heard(page, made.id);
  expect(await stored()).toEqual([others, mine]);
});
