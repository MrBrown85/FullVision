import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { jumpTo } from './phone-jump.js';

/* The phone grader on group work graded two ways (G4 of docs/plans/graded-for-plan.md; the board "The Phone (G4)").
   Demo Mode, Science 8: the Science Fair Proposal (a rubric) is made Group work with groups of three, its rubric cut
   to two criteria named as the board's History 12 jigsaw: Notes and Highlights, graded for each student (set through
   the G1 writer), and Simulation, the group's. The group's card shows The Group with Simulation once, then each
   member with their own Notes and Highlights under their name and the grade calc.js gives them. */

test.beforeEach(({ page }) => demoStudentPageOff(page));

async function open(page, extra) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const info = await page.evaluate(extra => {
    const cid = 'sci8';
    const list = getAssessments(cid);
    const a = list.find(x => x.title === 'Science Fair Proposal');
    const rubrics = getRubrics(cid);
    const rubric = rubrics.find(r => r.id === a.rubricId);
    rubric.criteria = rubric.criteria.slice(0, 2);
    rubric.criteria[0].name = 'Notes and Highlights';
    rubric.criteria[1].name = 'Simulation';
    saveRubrics(cid, rubrics);
    // An ungraded group: Demo Mode's students each have their own grade here.
    const sc = getScores(cid);
    Object.keys(sc).forEach(sid => (sc[sid] = sc[sid].filter(e => e.assessmentId !== a.id)));
    saveScores(cid, sc);
    const ids = sortStudents(getStudents(cid), 'alpha').map(s => s.id);
    a.collaboration = 'group';
    a.groups = [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6, 9)];
    if (extra && extra.separately) a.gradedSeparately = [ids[1]];
    saveAssessments(cid, list);
    const [own, group] = rubric.criteria.map(c => c.id);
    setRowForEachStudent(cid, a.id, own, true);
    if (extra && extra.apart) setApartOnRow(cid, a.id, ids[1], group, true);
    if (extra && extra.noRubric)
      saveRubrics(
        cid,
        getRubrics(cid).filter(r => r.id !== a.rubricId),
      );
    const names = ids.slice(0, 3).map(id => displayNameWithLast(getStudents(cid).find(s => s.id === id)));
    const firsts = ids.slice(0, 3).map(id => displayNameFirst(getStudents(cid).find(s => s.id === id)));
    return { cid, aid: a.id, ids, own, group, names, firsts };
  }, extra || null);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('text=Science Fair Proposal').first().click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  return info;
}

const levelOn = (page, info, sid, crit) =>
  page.evaluate(
    ({ cid, aid, sid, crit }) =>
      ((getScores(cid)[sid] || []).find(e => e.assessmentId === aid && e.tagId === crit) || {}).score || 0,
    { cid: info.cid, aid: info.aid, sid, crit },
  );
// What the member's head should say: calc.js's grade for the piece, as the desktop's Students in This Group says it.
const overallOf = (page, info, sid) =>
  page.evaluate(
    ({ cid, aid, sid }) => {
      const cell = assessmentCellValue(
        cid,
        sid,
        getAssessments(cid).find(a => a.id === aid),
      );
      if (cell.kind !== 'level') return '';
      const word = levelWord(cid, cell.level);
      return word ? word + ' (' + cell.text + ')' : cell.text;
    },
    { cid: info.cid, aid: info.aid, sid },
  );

test("The Group's row once, then each member's own row under their name and grade", async ({ page }) => {
  const info = await open(page);
  const card = page.locator('.m-swiper-card').first();
  const parts = card.locator('.m-gr-part');
  await expect(parts).toHaveCount(4);
  await expect(parts.nth(0).locator('.m-gr-name')).toHaveText('The Group');
  await expect(parts.nth(0).locator('.m-gr-av')).toHaveCount(3);
  await expect(parts.nth(0).locator('.m-crit-name')).toHaveText(['Simulation']);
  for (let i = 0; i < 3; i++) {
    await expect(parts.nth(i + 1).locator('.m-gr-name')).toHaveText(info.names[i]);
    await expect(parts.nth(i + 1).locator('.m-crit-name')).toHaveText(['Notes and Highlights']);
  }
  // Only the group's row has ⋯; the comment for the group is as always.
  await expect(card.locator('.m-gr-more')).toHaveCount(1);
  await expect(card.locator('.m-overall-label')).toHaveText('Comment for the Group');

  // The group's row is copied to every member.
  await parts.nth(0).locator('.m-score-btn[data-score="3"]').click();
  for (const sid of info.ids.slice(0, 3)) expect(await levelOn(page, info, sid, info.group)).toBe(3);
  // A member's own row is theirs alone.
  await parts.nth(2).locator('.m-score-btn[data-score="4"]').click();
  expect(await levelOn(page, info, info.ids[1], info.own)).toBe(4);
  expect(await levelOn(page, info, info.ids[0], info.own)).toBe(0);
  expect(await levelOn(page, info, info.ids[2], info.own)).toBe(0);
  await expect(parts.nth(2).locator('.m-crit-group')).toHaveAttribute('data-level', '4');
  await expect(parts.nth(1).locator('.m-crit-group')).toHaveAttribute('data-level', '0');
  // Each member's grade comes from calc.js and follows the marks.
  for (let i = 0; i < 3; i++)
    await expect(parts.nth(i + 1).locator('.m-gr-overall')).toHaveText(await overallOf(page, info, info.ids[i]));
  await expect(parts.nth(2).locator('.m-gr-overall')).not.toHaveText(await overallOf(page, info, info.ids[0]));
  // Nobody was moved to Graded Separately.
  const separately = await page.evaluate(
    ({ cid, aid }) => getAssessments(cid).find(a => a.id === aid).gradedSeparately || [],
    info,
  );
  expect(separately).toEqual([]);
});

test('Grade one member separately on a row, then Back to Group Grade asks first and Undo puts it back', async ({
  page,
}) => {
  const info = await open(page);
  const card = page.locator('.m-swiper-card').first();
  await card.locator('.m-gr-part').first().locator('.m-score-btn[data-score="3"]').click();

  // The group's row's ⋯: a Grade <Name> Separately for each member.
  await card.locator('.m-gr-more').click();
  const sheet = page.locator('#m-sheet-container .m-gr-sheet');
  await expect(sheet.locator('.m-group-sheet-title')).toHaveText('Simulation');
  await expect(sheet.locator('.m-more-btn')).toHaveText(
    info.names.map(n => 'Grade ' + n + ' Separately on Simulation'),
  );
  await sheet.locator(`[data-action="m-gr-apart"][data-sid="${info.ids[1]}"]`).click();

  // The member's part now has Simulation too, with ⋯; no mark moved.
  const mine = card.locator(`.m-gr-member[data-sid="${info.ids[1]}"]`);
  await expect(mine.locator('.m-crit-name')).toHaveText(['Notes and Highlights', 'Simulation']);
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(3);
  await mine.locator(`.m-crit-group[data-critid="${info.group}"] .m-score-btn[data-score="2"]`).click();
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(2);
  expect(await levelOn(page, info, info.ids[0], info.group)).toBe(3);
  await expect(mine.locator('.m-gr-overall')).toHaveText(await overallOf(page, info, info.ids[1]));

  // Back to Group Grade asks, naming what moves.
  await mine.locator('.m-gr-more').click();
  await expect(sheet.locator('.m-more-btn')).toHaveText(['Back to Group Grade on Simulation']);
  await sheet.locator('[data-action="m-gr-back"]').click();
  const ask = page.locator('#m-sheet-container .m-confirm-sheet');
  await expect(ask.locator('.m-group-sheet-title')).toHaveText(
    'Back to Group Grade on Simulation in Science Fair Proposal?',
  );
  await expect(ask.locator('.m-group-sheet-text')).toHaveText(
    info.firsts[1] + '’s Developing on Simulation becomes Group 1’s Proficient.',
  );
  // Cancel sends nothing.
  await ask.locator('.m-group-sheet-cancel').click();
  await expect(ask).toHaveCount(0);
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(2);

  await mine.locator('.m-gr-more').click();
  await sheet.locator('[data-action="m-gr-back"]').click();
  await ask.locator('.m-confirm-ok').click();
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(3);
  await expect(card.locator(`.m-gr-member[data-sid="${info.ids[1]}"] .m-crit-name`)).toHaveText([
    'Notes and Highlights',
  ]);
  const toast = page.locator('#m-toast .m-toast-item');
  await expect(toast).toContainText(info.names[1] + ' Back to Group Grade on Simulation');

  // Undo: on their own on Simulation again, with Developing.
  await toast.locator('.m-toast-undo').click();
  await expect(card.locator(`.m-gr-member[data-sid="${info.ids[1]}"] .m-crit-name`)).toHaveText([
    'Notes and Highlights',
    'Simulation',
  ]);
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(2);
  expect(await levelOn(page, info, info.ids[0], info.group)).toBe(3);
});

test('Back to Group Grade on a row asks when only their Went Beyond note would go', async ({ page }) => {
  const info = await open(page, { apart: true });
  await page.evaluate(({ cid, aid, ids, group }) => {
    Grader.setLevel(cid, ids[1], aid, group, 3, 0);
    Grader.setWentBeyond(cid, ids[1], aid, group, 'Ran a second trial.');
    Grader.setLevel(cid, ids[0], aid, group, 3, 0);
    MGrade.refreshSwiper(cid, aid);
  }, info);
  const card = page.locator('.m-swiper-card').first();
  await card.locator(`.m-gr-member[data-sid="${info.ids[1]}"] .m-gr-more`).click();
  await page.locator('#m-sheet-container [data-action="m-gr-back"]').click();
  const ask = page.locator('#m-sheet-container .m-confirm-sheet');
  await expect(ask.locator('.m-group-sheet-title')).toHaveText(
    'Back to Group Grade on Simulation in Science Fair Proposal?',
  );
  await expect(ask.locator('.m-group-sheet-text')).toHaveText(
    info.firsts[1] + '’s Went Beyond note on Simulation is cleared, as Group 1 has none.',
  );
  // Cancel keeps the note.
  await ask.locator('.m-group-sheet-cancel').click();
  const beyond = () =>
    page.evaluate(
      ({ cid, aid, ids, group }) =>
        ((getScores(cid)[ids[1]] || []).find(e => e.assessmentId === aid && e.tagId === group) || {}).critBeyond || '',
      info,
    );
  expect(await beyond()).toBe('Ran a second trial.');
});

test('a member away for the group part: their line is blank and their grade comes from their other rows', async ({
  page,
}) => {
  const info = await open(page, { apart: true });
  const card = page.locator('.m-swiper-card').first();
  await card.locator('.m-gr-part').first().locator('.m-score-btn[data-score="3"]').click();
  const away = card.locator(`.m-gr-member[data-sid="${info.ids[1]}"]`);
  await away.locator(`.m-crit-group[data-critid="${info.own}"] .m-score-btn[data-score="4"]`).click();
  // The group's mark did not reach the member away; their Simulation is blank.
  expect(await levelOn(page, info, info.ids[1], info.group)).toBe(0);
  await expect(away.locator(`.m-crit-group[data-critid="${info.group}"]`)).toHaveAttribute('data-level', '0');
  const said = await overallOf(page, info, info.ids[1]);
  expect(said).toMatch(/^Extending \(/);
  await expect(away.locator('.m-gr-overall')).toHaveText(said);
  // Back to Group Grade asks first: the group's Proficient moves onto their blank row.
  await away.locator('.m-gr-more').click();
  await page.locator('#m-sheet-container [data-action="m-gr-back"]').click();
  await expect(page.locator('#m-sheet-container .m-group-sheet-text')).toHaveText(
    info.firsts[1] + ' takes Group 1’s Proficient on Simulation.',
  );
});

test("a comment on a member's own row is their line alone", async ({ page }) => {
  const info = await open(page);
  const card = page.locator('.m-swiper-card').first();
  const row = card.locator(`.m-gr-member[data-sid="${info.ids[2]}"] .m-crit-group`);
  await row.locator('.m-crit-comment-btn').click();
  const box = row.locator('.m-crit-own-input');
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute('placeholder', 'Only on ' + info.firsts[2] + '’s sheet and page');
  await expect(row.locator('.m-crit-own-label, .m-crit-each')).toHaveCount(0);
  await box.fill('Your notes found the turning point.');
  await box.blur();
  const lines = await page.evaluate(({ cid, aid, ids, own }) => {
    const crit = getRubricById(cid, getAssessments(cid).find(a => a.id === aid).rubricId).criteria.find(
      c => c.id === own,
    );
    return ids
      .slice(0, 3)
      .map(sid => [getRubricCriterionOwn(cid, sid, aid, crit), getRubricCriterionComment(cid, sid, aid, crit)]);
  }, info);
  expect(lines).toEqual([
    ['', ''],
    ['', ''],
    ['Your notes found the turning point.', ''],
  ]);
  await expect(row.locator('.m-crit-comment-btn')).toHaveClass(/is-on/);
  await expect(card.locator(`.m-gr-member[data-sid="${info.ids[0]}"] .m-crit-comment-btn`)).not.toHaveClass(/is-on/);
});

test('a group piece with no row graded for each student looks as it always has', async ({ page }) => {
  const info = await open(page);
  await page.evaluate(({ cid, aid, own }) => setRowForEachStudent(cid, aid, own, false), info);
  await page.locator('#m-nav-bar-grade-swiper .m-nav-bar-back').click();
  await page.locator('text=Science Fair Proposal').first().click();
  const card = page.locator('.m-swiper-card').first();
  await expect(card.locator('.m-crit-group')).toHaveCount(2);
  await expect(card.locator('.m-gr-part, .m-gr-more, .m-gr-head')).toHaveCount(0);
  // Competencies or Rubric is still under ⋯.
  await page.locator('#m-nav-bar-grade-swiper .m-grade-more').click();
  await expect(page.locator('#m-sheet-container [data-action="m-grade-view"]')).toHaveCount(1);
});

test('when the rubric has not loaded, the card and Back to Group Grade say why', async ({ page }) => {
  const info = await open(page, { separately: true, noRubric: true });
  const card = page.locator('.m-swiper-card').first();
  await expect(card.locator('.m-gr-note')).toHaveText(
    'The rubric for this piece has not loaded yet, so levels here are not copied to the group.',
  );
  // The member graded separately can't be put back while it is so, and is told why.
  await jumpTo(page, info.ids[1]);
  await page.locator('#m-nav-bar-grade-swiper .m-grade-more').click();
  await page.locator('#m-sheet-container [data-action="m-grade-rejoin"]').click();
  await expect(page.locator('#m-toast .m-toast-item')).toContainText(
    'The rubric for this piece has not loaded yet, so nothing was changed.',
  );
  const still = await page.evaluate(
    ({ cid, aid, ids }) =>
      isGradedSeparately(
        getAssessments(cid).find(a => a.id === aid),
        ids[1],
      ),
    info,
  );
  expect(still).toBe(true);
});

// Fit: each part's head (faces, name, grade) and the row menu's items stay inside the card, in the page's font and
// in the wide stand-in docs/testing.md asks for.
const WIDE_FONT =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
for (const [width, wide] of [
  [390, false],
  [390, true],
  [320, false],
  [320, true],
]) {
  test(`the heads, the rows with ⋯ and the row menu fit at ${width} px${wide ? ' in a wide font' : ''}`, async ({
    page,
  }) => {
    const info = await open(page, { apart: true });
    await page.setViewportSize({ width, height: 844 });
    // Developing is the longest level word: each member graded on their own row, the group on its own.
    await page.evaluate(({ cid, aid, ids, own, group }) => {
      ids.slice(0, 3).forEach(sid => Grader.setLevel(cid, sid, aid, own, 2, 0));
      Grader.setLevel(cid, ids[0], aid, group, 2, 0);
      Grader.setLevel(cid, ids[1], aid, group, 2, 0);
      MGrade.refreshSwiper(cid, aid);
    }, info);
    if (wide) await page.addStyleTag({ content: WIDE_FONT });
    const card = page.locator('.m-swiper-card').first();
    await expect(card.locator('.m-gr-part')).toHaveCount(4);
    await expect(card.locator('.m-gr-member .m-gr-overall')).toHaveText([
      /^Developing \(/,
      /^Developing \(/,
      /^Developing \(/,
    ]);
    const heads = await card.locator('.m-gr-head').evaluateAll(list =>
      list.map(h => {
        const box = h.getBoundingClientRect();
        const name = h.querySelector('.m-gr-name').getBoundingClientRect();
        const grade = h.querySelector('.m-gr-overall');
        const g = grade && grade.getBoundingClientRect();
        return {
          over: h.scrollWidth - h.clientWidth,
          nameIn: name.left >= box.left - 0.5 && name.right <= box.right + 0.5,
          gradeIn: !g || (g.right <= box.right + 0.5 && g.left >= name.right - 0.5),
        };
      }),
    );
    for (const h of heads) expect(h).toEqual({ over: 0, nameIn: true, gradeIn: true });
    // A row with ⋯: its name is whole and clear of the buttons, and the buttons are inside the card.
    const rows = await card.locator('.m-crit-head:has(.m-gr-more)').evaluateAll(list =>
      list.map(h => {
        const box = h.getBoundingClientRect();
        const n = h.querySelector('.m-crit-name');
        const name = n.getBoundingClientRect();
        const tools = h.querySelector('.m-crit-tools').getBoundingClientRect();
        const apart = name.right <= tools.left + 0.5 || name.bottom <= tools.top + 0.5;
        return { whole: n.scrollWidth <= n.clientWidth + 0.5, apart, inside: tools.right <= box.right + 0.5 };
      }),
    );
    expect(rows.length).toBe(2);
    for (const r of rows) expect(r).toEqual({ whole: true, apart: true, inside: true });
    await card.locator('.m-gr-part').first().locator('.m-gr-more').click();
    const items = page.locator('#m-sheet-container [data-action="m-gr-apart"]');
    await expect(items).toHaveCount(2);
    const fits = await items.evaluateAll(list => list.map(b => b.scrollWidth <= b.clientWidth));
    expect(fits).toEqual([true, true]);
    expect(info.names.length).toBe(3);
  });
}
