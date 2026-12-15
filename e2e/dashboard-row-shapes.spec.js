/**
 * The Dashboard row fits every screen (board "Dashboard Row, Revised After
 * Review", Nov 28 2026). Four class shapes at five window sizes, in the page's
 * font and the wide stand-in: nothing in the row overlaps or is cut, the row
 * ends inside the window where the window allows, the stacks run edge to edge,
 * and Coming Up fills the columns the stacks leave when assignments are due.
 * Set FV_SHOTS to a folder to keep a picture of each.
 */
import { test, expect } from '@playwright/test';
import { dropSampleQuizzes } from './demo-quizzes.js';
import { settleNewDemo } from './demo-settled.js';
import { buildClass, showClass } from './dashboard-shapes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

const SHOTS = process.env.FV_SHOTS || '';
const SIZES = [
  { name: '1366x640', width: 1366, height: 640 },
  { name: '910x427', width: 910, height: 427 },
  { name: '1536x740', width: 1536, height: 740 },
  { name: '1728x960', width: 1728, height: 960 },
  { name: 'ipad-1180x750', width: 1180, height: 750, tablet: true },
];

async function demo(page, size, { noQuestion = false } = {}) {
  // FV_THROTTLE=4: the CPU slowed that many times, as GitHub's runners are (CLAUDE.md rule 8).
  if (process.env.FV_THROTTLE) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_THROTTLE) });
  }
  await page.setViewportSize({ width: size.width, height: size.height });
  if (size.tablet) await page.addInitScript(() => document.documentElement.classList.add('fv-tablet'));
  await page.goto('/login.html?demo=1');
  // A short window can be sent to the phone app at sign-in; the desktop page is opened by its address.
  await page.waitForURL(/\/dashboard|teacher-mobile/, { timeout: 15000 });
  await appBooted(page);
  if (!/\/dashboard/.test(page.url())) await page.goto('/dashboard');
  await page.locator('.dash-glance').waitFor();
  if (size.tablet) await page.evaluate(() => document.documentElement.classList.add('fv-tablet'));
  // The sample class's question would show as a card above the row of a class that has no Inbox.
  if (noQuestion)
    await page.evaluate(() =>
      setCourseFeedbackOptions(getActiveCourse(), { reflect_on_feedback: false }, _newEntryId()),
    );
}

// A Send Work class's pieces with work waiting, and assignments due ahead.
async function shapeSendWork(page, { stacks, ahead }) {
  // The shapes count work stacks; the sample quizzes the quizCard switch counts would add stacks of their own.
  await dropSampleQuizzes(page);
  await page.evaluate(
    ({ stacks, ahead }) => {
      const cid = getActiveCourse();
      setStudentPageSwitch(cid, true, 'on_return');
      const work = getCourseSubmissions(cid);
      work.course.send_work = true;
      const lab = getAssessments(cid).find(a => a.id === 'sci8a21');
      const roster = getStudents(cid).map(x => x.id);
      const day = n => {
        const d = new Date(courseToday(cid) + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      const extra = [];
      for (let i = 0; i < stacks - 1; i++)
        extra.push({ id: 'xs' + i, title: 'Piece ' + (i + 1) + ' With a Longer Name' });
      for (let i = 0; i < ahead; i++)
        extra.push({
          id: 'xu' + i,
          title: 'Coming ' + (i + 1),
          dueDate: day(3 + i * 4),
          due_date: day(3 + i * 4),
          noWork: true,
        });
      saveAssessments(
        cid,
        getAssessments(cid).concat(
          extra.map(e => ({ ...lab, id: e.id, title: e.title, dueDate: e.dueDate, due_date: e.due_date })),
        ),
      );
      extra.forEach((e, k) => {
        work.assessments.push({ id: e.id, students_send: 'photos', after_due: 'keep', accept_until: null });
        if (e.noWork) return;
        roster.slice(5, 7).forEach((sid, i) => {
          work.submissions.push({
            ...work.submissions.find(s => s.assessment_id === 'sci8a21'),
            id: 'x' + e.id + i,
            assessment_id: e.id,
            enrollment_id: sid,
            sent_by: 'student',
            sent_at: new Date(Date.now() + (k + 1) * 3600000 + i * 60000).toISOString(),
          });
        });
      });
      saveDemoStudentWork(cid, work);
      PageDashboard.render();
    },
    { stacks, ahead },
  );
  // The sample as it was: Work Together and recordings are on by default (Dec 1 2026), see e2e/demo-settled.js.
  await page.evaluate(settleNewDemo);
  await page.evaluate(() => PageDashboard.render());
  await page.locator('#dash-inbox').waitFor();
}

// What must hold in every shape, at every size.
async function measure(page) {
  await page.waitForTimeout(450);
  return page.evaluate(() => {
    const r = s => {
      const e = document.querySelector(s);
      return e ? e.getBoundingClientRect() : null;
    };
    const row = r('.dash-row');
    const comp = r('.dash-comp-tile');
    const left = r('.dash-row-left');
    const stacked = !!left && !!comp && comp.top >= left.bottom - 1;
    const tiles = ['.dash-row-inbox', '.dash-row-bulletins'].map(r).filter(Boolean);
    const overlap = tiles.some((t, i) => i && t.top < tiles[i - 1].bottom - 0.5);
    const cutTiles = [...document.querySelectorAll('.dash-comp-tile, #dash-inbox, .dash-recent, .dash-bulletins-tile')]
      .filter(t => t.scrollWidth > t.clientWidth + 1)
      .map(t => (t.id || t.className) + ' ' + t.scrollWidth + '>' + t.clientWidth);
    const cut = cutTiles.length ? cutTiles.join(', ') : false;
    const cards = [
      ...document.querySelectorAll(
        '.dash-inbox-stacks-cards > .dash-inbox-stack-group, .dash-inbox-stacks-cards .dash-inbox-return, .dash-coming-card:not([hidden])',
      ),
    ];
    const cardsBox = document.querySelector('.dash-inbox-stacks-cards');
    const firstRow = cards.filter(
      c => Math.abs(c.getBoundingClientRect().top - cards[0].getBoundingClientRect().top) < 4,
    );
    const cb = cardsBox ? cardsBox.getBoundingClientRect() : null;
    return {
      winH: innerHeight,
      rowTop: row.top,
      rowBottom: row.bottom,
      rowH: row.height,
      stacked,
      overlap,
      cut,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ghosts: document.querySelectorAll('.dash-coming-card:not([hidden])').length,
      cardsAcross: firstRow.length,
      // The first row's cards share the width: the last one ends at the cards' right edge, within 1 px.
      edgeGap:
        cb && firstRow.length
          ? Math.abs(cb.right - 12 - Math.max(...firstRow.map(c => c.getBoundingClientRect().right)))
          : null,
      compW: comp.width,
      pageH: (() => {
        const st = document.querySelector('.dash-inbox-stacks');
        const v = st ? parseFloat(getComputedStyle(st).getPropertyValue('--dash-inbox-sh')) : NaN;
        return isNaN(v) ? null : v;
      })(),
      // Only whole cards show, and "+ N More" counts the stacks hidden.
      cardsCut: (() => {
        const t = document.querySelector('#dash-inbox');
        if (!t) return 0;
        const foot = t.getBoundingClientRect().bottom - 16 + 6;
        return [
          ...document.querySelectorAll(
            '.dash-inbox-stacks-cards .dash-inbox-stack-group, .dash-inbox-stacks-cards .dash-inbox-return',
          ),
        ].filter(e => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().bottom > foot).length;
      })(),
      hiddenStacks: [...document.querySelectorAll('.dash-inbox-stacks-cards .dash-inbox-stack-group')].filter(
        e => getComputedStyle(e).visibility === 'hidden',
      ).length,
      moreN: (() => {
        const e = document.querySelector('.dash-inbox-more');
        const m = e && /\+ (\d+) More/.exec(e.textContent || '');
        return m ? Number(m[1]) : 0;
      })(),
      // The pin sits 4 px over a note's top edge: the notes keep room above them.
      pinRoom: (() => {
        const ol = document.querySelector('.dash-bulletins-tile.is-notes .dash-bulletins-rows');
        const n = ol && [...ol.querySelectorAll('.dash-bulletins-row')].find(x => x.offsetParent);
        return n ? n.getBoundingClientRect().top - ol.getBoundingClientRect().top : null;
      })(),
      studentsTop: (() => {
        const h = [...document.querySelectorAll('h2, .dash-section-title')].find(e =>
          /^\s*Students/.test(e.textContent || ''),
        );
        return h ? h.getBoundingClientRect().top : null;
      })(),
      rowW: row.width,
    };
  });
}

async function check(page, size, key, expectGhosts) {
  for (const font of FONTS) {
    await useFont(page, font);
    const m = await measure(page);
    const where = `${size.name} ${key} ${font}`;
    expect(m.overlap, where).toBe(false);
    expect(m.cut, where).toBe(false);
    expect(m.docOverflow, where).toBe(0);
    // The row always fills the window (the Students bar starts below the fold, Colin Nov 28): it reaches
    // 12 px above the window's foot, or runs past it where stacks keep their 112 px floor.
    if (!m.stacked) {
      expect(m.rowBottom, where).toBeGreaterThanOrEqual(Math.min(m.winH - 12, m.rowTop + 420) - 1);
      if (m.winH - 12 - m.rowTop >= 420 && !(m.pageH <= 112))
        expect(m.rowBottom, where).toBeLessThanOrEqual(m.winH - 12 + 1);
      expect(m.studentsTop === null || m.studentsTop >= m.winH - 1, where + ' Students below the fold').toBe(true);
      expect(m.cardsCut, where + ' a card shown cut').toBe(0);
      expect(m.moreN, where + ' "+ N More" counts the hidden stacks').toBe(m.hiddenStacks);
      if (m.pinRoom !== null) expect(m.pinRoom, where + ' room for the pins').toBeGreaterThanOrEqual(4);
    }
    if (expectGhosts && !m.stacked) expect(m.ghosts, where).toBeGreaterThan(0);
    if (m.cardsAcross > 1 && m.ghosts === 0 && !m.stacked) expect(m.edgeGap, where).toBeLessThanOrEqual(13);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${key}-${size.name}-${font}.png` });
  }
}

for (const size of SIZES) {
  test(`${size.name}: a new class (Send Work off, nothing assessed)`, async ({ page }) => {
    test.setTimeout(120000);
    await demo(page, size, { noQuestion: true });
    const cid = await page.evaluate(() => {
      const c = createCourse({ name: 'New Class 9' });
      saveStudents(c.id, [
        { id: c.id + 's1', firstName: 'Ava', lastName: 'Chan' },
        { id: c.id + 's2', firstName: 'Ben', lastName: 'Diaz' },
      ]);
      setActiveCourse(c.id);
      return c.id;
    });
    await showClass(page, cid).catch(() => {});
    await page.waitForTimeout(300);
    const m = await measure(page);
    // Nothing assessed: the Competencies tile is narrow, 22% of the row between 260 and 340 px.
    if (!m.stacked) {
      expect(m.compW).toBeGreaterThanOrEqual(259);
      expect(m.compW).toBeLessThanOrEqual(341);
    }
    await check(page, size, 'new', false);
  });

  test(`${size.name}: most classes (Send Work off, some assessed, work due ahead)`, async ({ page }) => {
    test.setTimeout(120000);
    await demo(page, size, { noQuestion: true });
    const cid = await buildClass(page, { name: 'Career Education 8', tags: ['CAREE8'], self: false, students: 24 });
    await page.evaluate(id => {
      const day = n => {
        const d = new Date(courseToday(id) + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      saveAssessments(
        id,
        getAssessments(id).concat(
          [4, 9, 15].map((n, i) => ({
            id: id + '-up' + i,
            title: 'Upcoming ' + (i + 1),
            date: day(0),
            dueDate: day(n),
            type: 'summative',
            tagIds: getSections(id)
              .flatMap(sec => (sec.tags || []).map(t => t.id))
              .slice(0, 2),
          })),
        ),
      );
    }, cid);
    await showClass(page, cid);
    await expect(page.locator('.dash-coming-rows .dash-recent-row')).toHaveCount(3);
    // Something assessed this term: a third of the row.
    const m = await measure(page);
    if (!m.stacked) expect(Math.abs(m.compW - (m.rowW - 12) / 3)).toBeLessThanOrEqual(2);
    await check(page, size, 'most', false);
  });

  test(`${size.name}: Send Work on, quiet (2 to grade, 1 question)`, async ({ page }) => {
    test.setTimeout(120000);
    await demo(page, size);
    await shapeSendWork(page, { stacks: 1, ahead: 6 });
    await check(page, size, 'quiet', true);
  });

  test(`${size.name}: Send Work on, busy (9 stacks)`, async ({ page }) => {
    test.setTimeout(120000);
    await demo(page, size);
    await shapeSendWork(page, { stacks: 9, ahead: 0 });
    await check(page, size, 'busy', false);
  });
}
