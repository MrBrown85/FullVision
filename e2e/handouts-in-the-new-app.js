/* Handouts, from the new app's assessment form to Preview as Student, in Demo Mode's Science 8. For
   assessment-handouts-student.spec.js and assessment-handout-files.spec.js. */
import { expect } from '@playwright/test';
import { demoOnAComputer, editWork, NEW_APP, openPreview, saveWork } from './in-the-new-app.js';

const CID = 'sci8';

/** Demo Mode, and a piece the first student still has to do: that student, the piece, and the segment its card is on.
    The frame a handout opens in and what reads a book are in today's build: on the live site the new app is laid over it
    (scripts/build-new-site.sh), and here the two are at two addresses. */
export async function toDoPiece(page) {
  const today = `http://localhost:${process.env.PORT || 8347}`;
  for (const path of ['/shared/handout-frame.html', '/vendor/fflate/fflate.min.js'])
    await page.context().route(NEW_APP + path, async route => {
      await route.fulfill({ response: await route.fetch({ url: today + path }) });
    });
  await demoOnAComputer(page);
  // The student page's own code comes with the first preview.
  await openPreview(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return page.evaluate(cid => {
    setStudentPageSwitch(cid, true);
    const st = sortStudents(getStudents(cid), 'lastName')[0];
    const built = StudentView.fromCache(cid, st.id);
    // Not a sample quiz (the quizCard switch adds three): their Quiz card has checks of its own on Save.
    const p = built.view.work.find(x => x.kind === 'due' && !/^sci8-quiz-/.test(x.id));
    return {
      sid: st.id,
      name: displayNameWithLast(st),
      aid: p ? p.id : '',
      title: p ? p.title : '',
      segment: p ? StudentPageView.segmentOf(p, built.view) : '',
    };
  }, CID);
}

/** Opens the piece's form. Gives back its Handouts and Links. */
export async function editHandouts(page, title) {
  await editWork(page, title);
  const field = page.getByRole('group', { name: 'Handouts and Links' });
  await expect(field).toBeVisible();
  return field;
}

/** Saves the form, and waits until the piece holds `count`. */
export async function saveHandouts(page, aid, count) {
  await saveWork(page);
  await page.waitForFunction(
    ({ cid, aid, count }) => getAssessmentResources(cid, aid).length === count,
    { cid: CID, aid, count },
    { timeout: 15000 },
  );
}

/** Preview as Student on a Chromebook, as that student, at the piece's card. */
export async function previewCard(page, { sid, name, aid, segment }) {
  await openPreview(page, sid);
  const dialog = page.getByRole('dialog', { name: 'Previewing as ' + name });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: 'Chromebook' }).click();
  // The card is on To Do or Coming Up, by when it is due.
  const tab = segment === 'upcoming' ? 'Coming Up' : 'To Do';
  await dialog.getByRole('button', { name: new RegExp('^' + tab + ' \\d+$') }).click();
  await dialog.locator('.sp-side-row[data-piece="' + aid + '"]').click();
  return { dialog, card: dialog.locator('.sp-piece.sp-picked') };
}
