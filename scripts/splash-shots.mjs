#!/usr/bin/env node
/**
 * Retakes the splash page's pictures (assets/splash/*.jpg) from Demo Mode.
 *
 * Each shot opens a fresh Demo Mode at 1728 by 1117, a 16-inch MacBook Pro,
 * at 2x (a phone shot at 390 wide), walks to its screen, and saves the
 * element or area. macOS `sips` then scales it to 1800px on the long side as
 * JPEG quality 78, as
 * scripts/help-shots.mjs does for the help site.
 *
 * Shots of the student's side and of sent work turn the class's Student Page
 * on first, through the build address, as a tester would.
 *
 * Its computer pictures walk the old computer app's screens, deleted on Dec 29 2026: point those walks at the new app before
 * the next run. The printed card takes its look from teacher/, which is gone too.
 *
 * Run by hand after a UI change, not in CI:
 *   node scripts/splash-shots.mjs            every picture
 *   node scripts/splash-shots.mjs grader     one picture, by file name
 *
 * It builds dist/ (scripts/build-e2e.sh) and serves it through
 * scripts/e2e-server.mjs, so pages get the production CSP. Set
 * SPLASH_SHOTS_URL=http://localhost:<port> to use a server already running.
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'splash');
const TMP = join(ROOT, 'test-results', 'splash-shots');

if (spawnSync('which', ['sips']).status !== 0) {
  console.error('splash-shots needs macOS sips to scale the pictures.');
  process.exit(1);
}

const pause = (page, ms) => page.waitForTimeout(ms);

// A 16-inch MacBook Pro at its default size: what a teacher's screen shows.
const W = 1728;
const H = 1117;

// The class's Student Page, Send Work, Reflect on Feedback and Show My
// Learning on, and grades returned by hand: the setup the splash shows.
async function studentPageOn(page, base) {
  await page.goto(base + '/dashboard?manage=student-page');
  await page.waitForSelector('#sp-build-switch', { state: 'attached', timeout: 15000 });
  for (const id of ['sp-build-switch', 'sp-send-switch', 'sp-reflect-switch', 'sp-learning-switch']) {
    await page.waitForSelector('#' + id, { state: 'attached', timeout: 5000 });
    await page.evaluate(i => {
      const el = document.getElementById(i);
      if (el && !el.checked) el.click();
    }, id);
    await pause(page, 700);
  }
  await page
    .getByRole('button', { name: 'When I Return Them' })
    .click()
    .catch(() => {});
  await pause(page, 500);
}

// The Light Refraction Lab's sent work, open in the grader on the first
// student waiting.
async function openGrader(page, base) {
  await studentPageOn(page, base);
  await page.goto(base + '/assignments');
  await pause(page, 1200);
  await page
    .getByText(/^\d+ to grade$/)
    .first()
    .click();
  await pause(page, 800);
  await page.locator('[data-action=gradeSubmissions]').first().click();
  await pause(page, 1500);
}

// What a teacher ticks on the Advanced Rubric: Proficient on each
// criterion, and one Extending point on the first.
async function tickRubric(page) {
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll('#grader-overlay input[data-action=graderTick]')]
      .map(i => i.dataset.checkid)
      .filter(id => /_(2a|3a|3b|3c)$/.test(id) || /lab_inquiry_4a$/.test(id)),
  );
  // The Overall Comment is pinned to the foot of the scoring column, so a box
  // low in the column sits under it until scrolled to the middle.
  for (const id of ids) {
    const box = page.locator('#grader-overlay input[data-checkid="' + id + '"]').first();
    await box.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await pause(page, 200);
    if (!(await box.isChecked())) await box.click({ force: true });
    await pause(page, 300);
  }
  await page.locator('.grader-dialog .rsg-crit, .grader-dialog [data-critid]').first().scrollIntoViewIfNeeded();
  return ids.length;
}

async function openPreview(page, base) {
  await studentPageOn(page, base);
  await page.locator('#sp-preview-open').click();
  await page.waitForSelector('.ps-screen', { timeout: 10000 });
  await pause(page, 1500);
}

// Class Settings › Reflect for the sample class, with its reflections.
async function openReflect(page, base) {
  await page.goto(base + '/dashboard?manage=questionnaires');
  await page.getByRole('button', { name: 'New Reflection' }).waitFor({ timeout: 15000 });
  await pause(page, 1200);
}

// Write Comments on Cece: her six work habits rated, the comment generated
// from her whole record, then every part closed.
async function writeComments(page, base) {
  await page.goto(base + '/reports?tab=questionnaire');
  await page.locator('.qn-hs[role=slider]').first().waitFor({ timeout: 15000 });
  await pause(page, 1200);
  const habits = [4, 3, 4, 3, 3, 4];
  for (let i = 0; i < habits.length; i++) {
    const slider = page.locator('.qn-hs[role=slider]').nth(i);
    await slider.focus();
    await page.keyboard.press('End');
    for (let k = habits[i]; k < 4; k++) await page.keyboard.press('ArrowLeft');
    await pause(page, 300);
  }
  await page
    .getByRole('button', { name: /^Generate/ })
    .first()
    .click();
  // Its Undo toast, gone before the picture.
  await page.locator('#undo-toast').waitFor({ state: 'detached', timeout: 15000 });
  for (const head of await page.locator('.wc-head[aria-expanded=true]').all()) {
    await head.click();
    await pause(page, 400);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(0, 0);
  await pause(page, 800);
}

// The parts and the comment, from the student's name down, with 16 px of
// page round them: the same 4:3 frame for every part.
async function writeCommentsFrame(page) {
  return page.evaluate(() => {
    const parts = document.querySelector('.wc-boxes').getBoundingClientRect();
    const comment = document.querySelector('.wc-comment').getBoundingClientRect();
    const left = parts.left - 16;
    const width = comment.right + 16 - left;
    return [left, comment.top - 16, width, Math.round((width * 3) / 4)];
  });
}

const SHOTS = [
  {
    file: 'grader.jpg',
    async run(page, base) {
      await openGrader(page, base);
      await tickRubric(page);
      await pause(page, 600);
      return page.locator('.grader-dialog');
    },
  },
  {
    file: 'rubric.jpg',
    async run(page, base) {
      await openGrader(page, base);
      await tickRubric(page);
      await pause(page, 600);
      // The rubric half of the grader: ticks and the suggested level, from
      // the first criterion to the foot of the second, or of the last one that shows whole
      // above the pinned Overall Comment, so no criterion is cut off.
      return {
        clip: await page.evaluate(() => {
          const crits = [...document.querySelectorAll('.grader-panel-col .grdt-crit[data-critid]')].map(c =>
            c.getBoundingClientRect(),
          );
          const foot = document.querySelector('.grader-panel-col .grdt-overall').getBoundingClientRect();
          // Two at most, so the picture stays wider than it is tall.
          const whole = crits.filter(r => r.bottom <= foot.top).slice(0, 2);
          const first = crits[0];
          const last = whole[whole.length - 1] || first;
          // Half the gap between criteria above and below, so neither the
          // panel's header nor the next criterion shows at the edge.
          const pad = 12;
          const edge = 6;
          return [first.left - pad, first.top - edge, first.width + 2 * pad, last.bottom - first.top + 2 * edge];
        }),
      };
    },
  },
  {
    file: 'markup.jpg',
    async run(page, base) {
      await openGrader(page, base);
      await page.locator('[data-grader=work-markup]').click();
      await page.waitForSelector('.markup-img', { timeout: 10000 });
      await pause(page, 800);
      const img = await page.locator('.markup-img').boundingBox();
      const at = (fx, fy) => ({ x: img.x + img.width * fx, y: img.y + img.height * fy });
      await page.locator('[data-mk-color=green]').click();
      await page.locator('[data-mk-tool=tick]').click();
      for (const [fx, fy] of [
        [0.6, 0.605],
        [0.6, 0.655],
        [0.6, 0.705],
      ]) {
        const p = at(fx, fy);
        await page.mouse.click(p.x, p.y);
        await pause(page, 200);
      }
      await page.locator('[data-mk-color=red]').click();
      await page.locator('[data-mk-tool=pen]').click();
      // A ring around the refracted ray's angle.
      const c = at(0.405, 0.35);
      await page.mouse.move(c.x + 44, c.y);
      await page.mouse.down();
      for (let a = 0; a <= 370; a += 10) {
        const r = (a * Math.PI) / 180;
        await page.mouse.move(c.x + 44 * Math.cos(r), c.y + 22 * Math.sin(r));
      }
      await page.mouse.up();
      await page.locator('[data-mk-tool=note]').click();
      const n = at(0.8, 0.9);
      await page.mouse.click(n.x, n.y);
      await pause(page, 500);
      await page.keyboard.type('Great pattern! Can you explain why light bends toward the normal?');
      await pause(page, 300);
      await page.getByRole('button', { name: 'Save Note' }).click();
      await pause(page, 800);
      return null;
    },
  },
  {
    file: 'write-comments.jpg',
    async run(page, base) {
      // Write Comments on Cece with every part closed: all that feeds her
      // comment, each part saying how many of its sentences are in it.
      await writeComments(page, base);
      return { clip: [0, 0, W, H] };
    },
  },
  // Write Comments, one part open: the part's evidence and sentences, and
  // those sentences marked in the comment beside it, in the same frame.
  // A 1440 window makes the frame narrower, so the words read larger on the
  // front page; Strength keeps 1728, where each skill's row is one line.
  ...[
    ['wc-strength.jpg', 'Strength', 1728, 1250],
    ['wc-habits.jpg', 'Work Habits', 1440, 1000],
    ['wc-voice.jpg', 'Cece’s Voice', 1440, 1000],
  ].map(([file, part, width, height]) => ({
    file,
    width,
    height,
    async run(page, base) {
      await writeComments(page, base);
      await page.locator('.wc-head', { hasText: part }).first().click();
      await pause(page, 900);
      await page.mouse.move(0, 0);
      return { clip: await writeCommentsFrame(page) };
    },
  })),
  {
    file: 'reflect-build.jpg',
    async run(page, base) {
      // The Unit 2 Exit Reflection in its builder, question 3 open to edit:
      // its kind, options and switches among the questions as students see them.
      await openReflect(page, base);
      await page.getByRole('button', { name: 'Show Questions' }).click();
      await pause(page, 600);
      await page.getByRole('button', { name: 'Edit Questions' }).click();
      await pause(page, 1200);
      await page.locator('.rb-build').getByRole('button', { name: 'Edit question 3' }).click();
      await pause(page, 900);
      await page.mouse.move(0, 0);
      // From the builder's top bar to the foot of the open question.
      return {
        clip: await page.evaluate(() => {
          const build = document.querySelector('.rb-build');
          const open = build.querySelector('.rb-q-on');
          // The builder's top bar 24 px below the top of the column that
          // scrolls (the page's main column, not the window), then the frame.
          const head = build.querySelector('.rb-top');
          let col = build.parentElement;
          while (col && col.scrollHeight <= col.clientHeight) col = col.parentElement;
          col.scrollTop += head.getBoundingClientRect().top - col.getBoundingClientRect().top - 24;
          const b = build.getBoundingClientRect();
          const top = head.getBoundingClientRect().top - 20;
          const bottom = open.getBoundingClientRect().bottom + 20;
          return [b.left - 20, top, b.width + 40, bottom - top];
        }),
      };
    },
  },
  {
    file: 'reflect-answers.jpg',
    async run(page, base) {
      // See Answers on the same reflection: who has not answered, the
      // written answers and the class's choices at a glance.
      await openReflect(page, base);
      await page.getByRole('button', { name: 'See Answers' }).last().click();
      await pause(page, 1500);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.move(0, 0);
      return {
        clip: await page.evaluate(() => {
          const ra = document.querySelector('.ra').getBoundingClientRect();
          const helped = [...document.querySelectorAll('.ra-card')].find(c => c.textContent.includes('Which helped'));
          const bottom = helped.getBoundingClientRect().bottom + 20;
          return [ra.left - 20, ra.top - 20, ra.width + 40, bottom - ra.top + 20];
        }),
      };
    },
  },
  {
    file: 'student-reflect.jpg',
    width: 390,
    height: 844,
    async run(page, base) {
      // The student's side: Cece's card, her Reflect tab, and the Unit 2
      // Exit Reflection with three answers given. Nothing is sent.
      await page.goto(base + '/s/#demo-card');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Student Number').fill('1234567');
      await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
      await pause(page, 1500);
      await page.locator('.sp-tabs-bottom').getByRole('button', { name: 'Reflect' }).click();
      await pause(page, 800);
      await page
        .locator('.sp-forms-phone .sp-form-card', { hasText: 'Unit 2 Exit Reflection' })
        .getByRole('button', { name: 'Start' })
        .click();
      await pause(page, 1200);
      await page
        .locator('.sp-main textarea')
        .first()
        .fill('Why the numbers in front change but the small numbers never do.');
      // The visible buttons by their words (the rating's carry longer names).
      const tap = words => page.locator('.sp-main button:visible', { hasText: words }).first().click();
      await tap(/^4$/);
      await tap(/^Labs$/);
      await page.locator('.sp-main textarea').first().blur();
      await pause(page, 600);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.move(0, 0);
      return { clip: [0, 0, 390, 844] };
    },
  },
  {
    file: 'progress-report.jpg',
    async run(page, base) {
      await page.goto(base + '/reports');
      await pause(page, 1200);
      await page.getByRole('tab', { name: 'Print Reports' }).click();
      await page.waitForSelector('#studio.studio-one', { timeout: 10000 });
      await pause(page, 800);
      await page.locator('.one-setup-btn').click();
      await pause(page, 300);
      await page.locator('.one-setup-item[data-value="report-card"]').click();
      await pause(page, 1500);
      // One student on the page, picked by name so the shot does not move.
      await page.getByRole('button', { name: 'Select students' }).click();
      const list = page.locator('#picker-dropdown');
      await list.getByRole('button', { name: 'Deselect All' }).click();
      await list.locator('.student-picker-item', { hasText: 'Cece Adeyemi' }).click();
      await page.getByRole('button', { name: 'Select students' }).click();
      await page.locator('#rb-preview .sheet-student').first().waitFor({ timeout: 10000 });
      // The Setup change's Undo toast, gone before the picture.
      await page.locator('#undo-toast').waitFor({ state: 'detached', timeout: 15000 });
      await page.mouse.move(0, 0);
      await pause(page, 2500);
      // The parts panel and the student's first page, side by side.
      return {
        clip: await page.evaluate(h => {
          const r = document.getElementById('studio').getBoundingClientRect();
          return [r.left, r.top, r.width, Math.min(r.height, h - r.top)];
        }, H),
      };
    },
  },
  {
    file: 'curriculum.jpg',
    async run(page, base) {
      // New Class, English Language Arts 8: its competencies in the
      // Ministry's words, ready to untick (Name Your Class › Competencies).
      await page.locator('[data-action="openClassManager"]').first().click();
      await page.locator('[data-action="cmStartCreate"]').first().click();
      await page.getByRole('radio', { name: 'Grade 8' }).click();
      await page.locator('.cw-course-item[data-tag="ELA8"]').click();
      await page.locator('[data-action="cwGoToStep2"]').click();
      await page.getByRole('button', { name: 'Change Competencies' }).click();
      await page.locator('.cw-cc-check').first().waitFor();
      await page.mouse.move(0, 0);
      await pause(page, 800);
      return {
        clip: await page.evaluate(h => {
          const r = document.querySelector('.cw-steps').parentElement.getBoundingClientRect();
          const pad = 20;
          return [r.left - pad, r.top - pad, r.width + 2 * pad, Math.min(r.height + 2 * pad, h - r.top + pad)];
        }, H),
      };
    },
  },
  {
    file: 'student-learning.jpg',
    async run(page, base) {
      await openPreview(page, base);
      await page.locator('.ps-screen').getByText('My Learning', { exact: true }).last().click();
      await pause(page, 1200);
      return page.locator('.ps-screen');
    },
  },
  {
    file: 'student-feedback.jpg',
    async run(page, base) {
      await openPreview(page, base);
      // The newest returned piece, opened from My Learning.
      await page.locator('.ps-screen').getByText('My Learning', { exact: true }).last().click();
      await pause(page, 1200);
      await page.locator('.ps-screen').getByText('Science Fair Proposal').first().click();
      await pause(page, 1500);
      return page.locator('.ps-screen');
    },
  },
  {
    file: 'student-card.jpg',
    async run(page) {
      // One printed Student Card, drawn by the app's own card (cardHtml)
      // at its printed size, with Demo Mode's sample code. The QR opens the
      // student page's demo, as a Demo Mode card does.
      await page.evaluate(() => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/teacher/qr-slips.css';
        document.head.appendChild(link);
        /** @type {any} */ (window).Router.withScripts('qrcode', () => {});
      });
      await page.waitForFunction(() => typeof (/** @type {any} */ (window).qrcode) === 'function', null, {
        timeout: 15000,
      });
      await pause(page, 600);
      await page.evaluate(() => {
        const w = /** @type {any} */ (window);
        const url = 'https://fullvision.ca/s/#demo-card';
        const item = { name: 'Cece Adeyemi', seq: 1, url, code: 'P3R8-WDK4' };
        const card = document.createElement('div');
        card.id = 'splash-card';
        card.className = 'qs-slip';
        card.style.cssText =
          'position:fixed;top:40px;left:40px;z-index:99999;width:4in;height:2.625in;background:#fff;color:#000;border:0;';
        card.innerHTML = w.StudentCards.cardHtml(item, 'Science 8 · Block A', w.QrSlips.qrSvg(url));
        document.body.appendChild(card);
      });
      await pause(page, 400);
      return page.locator('#splash-card');
    },
  },
  {
    file: 'student-assignments.jpg',
    async run(page, base) {
      // The Light Refraction Lab waiting, with Hand In My Work.
      await openPreview(page, base);
      await page.locator('.ps-screen').getByText('Assignments', { exact: true }).last().click();
      await pause(page, 1500);
      return page.locator('.ps-screen');
    },
  },
  {
    file: 'student-bulletins.jpg',
    async run(page, base) {
      await openPreview(page, base);
      await page.locator('.ps-screen').getByText('Bulletins', { exact: true }).last().click();
      await pause(page, 1500);
      return page.locator('.ps-screen');
    },
  },
  {
    file: 'teacher-students.jpg',
    width: 390,
    height: 844,
    async run(page, base) {
      if (!/teacher-mobile/.test(page.url())) await page.goto(base + '/teacher-mobile/');
      await pause(page, 2000);
      return { clip: [0, 0, 390, 844] };
    },
  },
  // The front page's tile grid (assets/splash/tiles.css).
  {
    file: 'tile-observe.jpg',
    width: 390,
    height: 844,
    async run(page, base) {
      // The phone's Observe tab: the class's notes, newest first.
      if (!/teacher-mobile/.test(page.url())) await page.goto(base + '/teacher-mobile/');
      await pause(page, 1500);
      await page.locator('.m-tab-item[data-tab=observe]').click();
      await pause(page, 1500);
      return { clip: [0, 0, 390, 844] };
    },
  },
  {
    file: 'tile-quiz.jpg',
    async run(page, base) {
      // The sample quiz's Results: levels suggested from the answers, dashed until confirmed.
      await page.goto(base + '/assignments?course=sci8');
      const line = page.locator('[data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]');
      await line.waitFor({ timeout: 15000 });
      await line.scrollIntoViewIfNeeded();
      await line.click();
      await page.locator('.quiz-results-overlay').waitFor();
      await pause(page, 1200);
      await page.mouse.move(0, 0);
      return { clip: [0, 0, W, 560] };
    },
  },
  {
    file: 'teacher-grade.jpg',
    width: 390,
    height: 844,
    async run(page, base) {
      // The phone's grader on the first sent piece of work, scored Proficient.
      if (!/teacher-mobile/.test(page.url())) await page.goto(base + '/teacher-mobile/');
      await pause(page, 1500);
      await page.locator('.m-tab-item[data-tab=grade]').click();
      await pause(page, 1000);
      // The first piece with a photo: a quiz's pill opens its card on a computer.
      await page.locator('.m-tg-pill:has(svg)').first().click();
      await pause(page, 1800);
      await page.locator('.m-level-btn[aria-label="3, Proficient"]:visible').first().click();
      await pause(page, 1500);
      return { clip: [0, 0, 390, 844] };
    },
  },
];

const only = process.argv.slice(2).map(s => s.replace(/\.jpg$/, ''));
const shots = SHOTS.filter(s => !only.length || only.includes(s.file.replace(/\.jpg$/, '')));
if (!shots.length) {
  console.log('No shots to take.');
  process.exit(0);
}

let server = null;
let base = process.env.SPLASH_SHOTS_URL;
if (!base) {
  const port = Number(process.env.PORT) || 8479;
  const build = spawnSync('bash', ['scripts/build-e2e.sh'], { cwd: ROOT, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status || 1);
  server = spawn(process.execPath, ['scripts/e2e-server.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((ok, fail) => {
    server.stdout.on('data', d => String(d).includes('E2E server') && ok());
    server.on('exit', code => fail(new Error('e2e-server exited ' + code)));
  });
  base = 'http://localhost:' + port;
}

mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });
const browser = await chromium.launch();
let failed = 0;
try {
  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: shot.width || W, height: shot.height || H },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    page.on('dialog', d => d.accept());
    try {
      await page.goto(base + '/login.html?demo=1');
      await page.waitForURL(/\/(dashboard|teacher-mobile)/, { timeout: 20000 });
      await pause(page, 1200);
      const target = await shot.run(page, base);
      await pause(page, 500);
      const png = join(TMP, shot.file.replace(/\.jpg$/, '.png'));
      // The Demo Mode badge is not on a signed-in teacher's screen.
      const opts = {
        path: png,
        animations: 'disabled',
        caret: 'hide',
        style: '.tb-demo-pill { display: none !important; } .m-tabbar-demo { visibility: hidden !important; }',
      };
      if (target && typeof target.screenshot === 'function') {
        await target.first().screenshot(opts);
      } else {
        if (target && target.clip) {
          const [x, y, width, height] = target.clip;
          opts.clip = { x, y, width, height };
        }
        await page.screenshot(opts);
      }
      const out = join(OUT, shot.file);
      const sips = spawnSync('sips', [
        '-Z',
        '1800',
        '-s',
        'format',
        'jpeg',
        '-s',
        'formatOptions',
        '78',
        png,
        '--out',
        out,
      ]);
      if (sips.status !== 0) throw new Error(String(sips.stderr));
      console.log('✓ assets/splash/' + shot.file);
    } catch (e) {
      failed++;
      console.error('✗', shot.file, e.message.split('\n')[0]);
    }
    await context.close();
  }
} finally {
  await browser.close();
  if (server) server.kill();
  if (existsSync(TMP)) rmSync(TMP, { recursive: true });
}
process.exit(failed ? 1 : 0);
