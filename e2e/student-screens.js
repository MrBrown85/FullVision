import { expect } from '@playwright/test';
import { resolve } from 'node:path';

/* Every student screen Demo Mode reaches, each with how to get there and a
   mark only that screen has (`marker`): a step that does not reach its
   screen fails, so a screen is never checked by mistake on the one before.
   Used by e2e/student-text-size-sweep.spec.js. The steps also work on the
   page before Settings (the class picker and the header's Sign Out), so a
   copy of `main` can be photographed screen for screen beside this one.

   go(page, { base, desk, size }): base is '' under Playwright's own server;
   desk is true at Chromebook width; size is the Text Size to choose
   ('normal' chooses none). `gear` screens exist only with Settings.

   The sample class has bulletins, so the demo card opens on Bulletins
   (B1g); openDemo then presses Assignments, where every screen but the
   Bulletins ones starts, as it did before Bulletins. ctx.onBulletins
   leaves it there. */

const PHOTO = resolve('assets/sample-work/cell-lab-cece-1.jpg');

export async function openDemo(page, ctx, hash) {
  // No reflection's draft from the screen before, and no demo kept signed in (s/app.js, demoKept): each screen
  // starts fresh at Continue. Cleared on a page of the site first, as the student page signs a kept demo in at once.
  await page.goto((ctx.base || '') + '/s/manifest.json');
  await page.evaluate(() => sessionStorage.clear());
  await page.goto((ctx.base || '') + '/s/#' + hash);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-view').first().waitFor();
  if (!ctx.onBulletins && (await page.locator('.sp-tab-on[data-tab="bulletins"]').locator('visible=true').count()))
    await tab(page, 'assignments');
  if (ctx.size && ctx.size !== 'normal') {
    await page.locator('.sp-gear').click();
    await page.locator('.sp-set-size[data-size="' + ctx.size + '"]').click();
    await page.locator('.sp-set-done').click();
    await expect(page.locator('.sp-view.sp-text-' + ctx.size)).toBeVisible();
  }
}

const visible = (page, sel) => page.locator(sel).locator('visible=true').first();
const tab = (page, id) => visible(page, '.sp-tab[data-tab="' + id + '"]').click();

// Add Another Card: from Settings, or from the class picker before Settings.
async function openAddCard(page) {
  if (await page.locator('.sp-gear').count()) {
    await page.locator('.sp-gear').click();
    await page.locator('.sp-set [data-act="card-add"]').click();
  } else {
    await page.locator('.sp-head-switch').click();
    await page.locator('.sp-sheet [data-act="card-add"]').click();
  }
}

// A photo too soft to read: a flat grey page.
async function blurryJpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 1200;
    const g = c.getContext('2d');
    g.fillStyle = '#9a9a9a';
    g.fillRect(0, 0, 900, 1200);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

async function yourFeedback(p, c) {
  await openDemo(p, c, 'demo-card-send');
  await tab(p, 'learning');
  await p.locator('[data-act="feedback"]').locator('visible=true').nth(2).click();
}

async function sendWork(p, c) {
  await openDemo(p, c, 'demo-card-send');
  await p.getByRole('button', { name: 'Coming Up 1' }).click();
  if (c.desk) await p.locator('.sp-side-row', { hasText: 'Science Fair Proposal' }).click();
  await p
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In My Work' })
    .click();
}

async function reflectCore(p, c) {
  await openDemo(p, c, 'demo-card-reflect');
  await tab(p, 'questionnaires');
  await visible(p, '[data-act="q-start"]').click();
}

export const SCREENS = [
  { name: 'assignments', marker: '.sp-deck', go: (p, c) => openDemo(p, c, 'demo-card') },
  {
    name: 'assignments, upcoming',
    marker: '.sp-segment[aria-pressed="true"][data-segment="upcoming"]',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await visible(p, '[data-act="segment"][data-segment="upcoming"]').click();
    },
  },
  { name: 'assignments, new work', marker: '.sp-deck', go: (p, c) => openDemo(p, c, 'demo-card-feed') },
  { name: 'assignments, revision', marker: '.sp-deck', go: (p, c) => openDemo(p, c, 'demo-card-revise') },
  { name: 'assignments, group', marker: '.sp-deck', go: (p, c) => openDemo(p, c, 'demo-card-group') },
  {
    name: 'carousel, page 2',
    marker: '.sp-car-track',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await visible(p, '.sp-car-track').evaluate(el => {
        el.style.scrollBehavior = 'auto';
        el.scrollLeft = el.scrollWidth;
      });
    },
  },
  {
    name: 'a handout open',
    marker: '#sp-handout-title',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await visible(p, '.sp-car-slide').click();
    },
  },
  ...[
    ['my learning', 'demo-card'],
    ['my learning, letter and proficiency', 'demo-card-both'],
    ['my learning, letter', 'demo-card-letter'],
    ['my learning, group', 'demo-card-group'],
  ].map(([name, hash]) => ({
    name,
    marker: '.sp-ml-work',
    go: async (p, c) => {
      await openDemo(p, c, hash);
      await tab(p, 'learning');
    },
  })),
  { name: 'your feedback', marker: '#sp-fb-title', go: yourFeedback },
  {
    // The longest result word the sample class returns, drawn 30 px bold: it has to fit a 246 px screen too.
    name: 'your feedback, developing',
    marker: '.sp-fb-big:text-is("Developing")',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card-send');
      await tab(p, 'learning');
      await p.locator('[data-act="feedback"]').locator('visible=true').nth(3).click();
    },
  },
  {
    // The lab opens on Your Work (notes on its page); Your Rubric is the switch's other half.
    name: 'your rubric',
    marker: '.sp-fbr',
    go: async (p, c) => {
      await yourFeedback(p, c);
      await visible(p, '[data-act="fb-rubric"]').click();
    },
  },
  {
    name: 'your work, a note open',
    marker: '.sp-work-inline .sp-work-pop',
    go: async (p, c) => {
      await yourFeedback(p, c);
      await visible(p, '.sp-work-over .sp-work-pin').click();
    },
  },
  {
    // See Your Work from My Learning: the quiz the teacher scanned in, two pages, no marks.
    name: 'see your work, no marks',
    marker: '#sp-work-title',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card-send');
      await tab(p, 'learning');
      await visible(p, '.sp-ml-row[data-piece="demo-quiz"]').click();
      await visible(p, '[data-act="work"]').click();
    },
  },
  {
    name: 'before and after',
    marker: '.sp-ba-card',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card-revise');
      await tab(p, 'learning');
      await p.locator('[data-act="feedback"]').locator('visible=true').nth(1).click();
      await visible(p, '[data-act="compare"]').click();
    },
  },
  { name: 'send my work', marker: '.sp-send-head', go: sendWork },
  {
    name: 'send my work, a photo',
    marker: 'img[alt="Photo of page 1"]',
    go: async (p, c) => {
      await sendWork(p, c);
      await p.locator('input.sp-send-input:not([capture])').setInputFiles(PHOTO);
    },
  },
  {
    name: 'blurry photo',
    marker: '#sp-send-blurry-title',
    go: async (p, c) => {
      await sendWork(p, c);
      const buffer = await blurryJpeg(p);
      await p
        .locator('input.sp-send-input:not([capture])')
        .setInputFiles({ name: 'b.jpg', mimeType: 'image/jpeg', buffer });
    },
  },
  {
    name: 'unsend your work?',
    marker: '.sp-send-ask',
    go: async (p, c) => {
      await sendWork(p, c);
      await p.locator('input.sp-send-input:not([capture])').setInputFiles(PHOTO);
      await p.getByRole('button', { name: 'Hand It In' }).click();
      await p.getByRole('button', { name: 'Back to Assignments' }).click();
      await tab(p, 'learning');
      await p.locator('.sp-ml-work .sp-ml-row').first().click();
      await p.getByRole('button', { name: 'Unsend' }).click();
    },
  },
  {
    name: 'reflect',
    marker: '.sp-page-title',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await tab(p, 'questionnaires');
      await expect(visible(p, '.sp-page-title')).toHaveText('Reflect');
    },
  },
  { name: 'reflection, step 1', marker: '.sp-foot', go: reflectCore },
  {
    name: 'reflection, step 2',
    marker: '.sp-foot [data-act="send"]',
    go: async (p, c) => {
      await reflectCore(p, c);
      await visible(p, '[data-act="next"]').click();
    },
  },
  {
    name: 'reflect on feedback',
    marker: '.sp-reflect',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card-reflect');
      await tab(p, 'learning');
      await p.locator('[data-act="feedback"]').locator('visible=true').first().click();
      await visible(p, '[data-act="reflect-open"]').click();
    },
  },
  {
    name: 'add another card',
    marker: '.sp-card-add',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await openAddCard(p);
    },
  },
  {
    name: 'add another card, is this you',
    marker: '#sp-ident',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await openAddCard(p);
      await p.locator('#sp-code').fill('ABCD-EFGH');
      await p.getByRole('button', { name: 'Continue' }).click();
    },
  },
  {
    name: 'settings',
    gear: true,
    marker: '.sp-set',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await p.locator('.sp-gear').click();
    },
  },
  {
    name: 'settings, two classes',
    gear: true,
    marker: '.sp-set .sp-class',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await openAddCard(p);
      await p.locator('#sp-code').fill('ABCD-EFGH');
      await p.getByRole('button', { name: 'Continue' }).click();
      await p.getByLabel('Student Number').fill('1234567');
      await p.getByRole('button', { name: 'Yes, That’s Me' }).click();
      await p.locator('.sp-gear').click();
    },
  },
  {
    name: 'log out?',
    gear: true,
    marker: '.sp-logout',
    go: async (p, c) => {
      await openDemo(p, c, 'demo-card');
      await p.locator('.sp-gear').click();
      await p.locator('.sp-set-out').click();
    },
  },
];

/* Bulletins (docs/plans/bulletins-plan.md B1d; on since B1g): the demo card
   opens on them. They come last, and a copy of `main` from before Bulletins
   has none of them (`bulletins`). */
async function bulletinsDemo(p, c) {
  await openDemo(p, Object.assign({}, c, { onBulletins: true }), 'demo-card');
  await expect(p.locator('.sp-tab-on[data-tab="bulletins"]').locator('visible=true')).toBeVisible();
}

SCREENS.push(
  { name: 'bulletins, the new line', bulletins: true, marker: '#sp-bulletin-new', go: bulletinsDemo },
  {
    name: 'bulletins, a file’s pages',
    bulletins: true,
    marker: '.sp-bulletin-file-pdf .sp-bulletin-file-count',
    go: async (p, c) => {
      await bulletinsDemo(p, c);
      const track = p.locator('.sp-bulletin-file-pdf .sp-bulletin-file-track');
      await track.scrollIntoViewIfNeeded();
      await track.evaluate(el => el.scrollTo({ left: el.clientWidth, behavior: 'auto' }));
      await expect(p.locator('.sp-bulletin-file-pdf .sp-bulletin-file-count')).toHaveText('2 / 2');
    },
  },
  {
    name: 'bulletins, a page full size',
    bulletins: true,
    marker: '.sp-bulletin-viewer-img',
    go: async (p, c) => {
      await bulletinsDemo(p, c);
      await p.locator('.sp-bulletin-file-pdf .sp-bulletin-file-slide[data-page="0"]').click();
    },
  },
  {
    name: 'bulletins, the link question',
    bulletins: true,
    marker: '.sp-bulletin-ask',
    go: async (p, c) => {
      await bulletinsDemo(p, c);
      await p.locator('.sp-bulletin-link').click();
    },
  },
  {
    name: 'bulletins, the reminder bar',
    bulletins: true,
    marker: '.sp-bulletin-reminder',
    go: async (p, c) => {
      await bulletinsDemo(p, c);
      await p.locator('.sp-bulletin-pinbar-open').click();
      await expect(p.locator('.sp-bulletin-pinbar')).toBeInViewport();
      await expect(p.locator('.sp-bulletin-reminder')).toBeInViewport();
    },
  },
);

/* A quiz (docs/plans/quizzes-plan.md Q3b), behind the `quizzes` build switch: the sample
   quiz in Demo Mode, in every state a student sees it. A copy of `main` has none (`quizzes`). */
async function quizDemo(p, c) {
  await p.goto('about:blank');
  await p.goto((c.base || '') + '/s/');
  await p.evaluate(() => {
    localStorage.setItem('fv-build-quizzes', '1');
    // The sample's progress is kept on the device: each screen starts from a first try.
    localStorage.removeItem('gb-student-quiz-demo');
  });
  await openDemo(p, c, 'demo-card');
  await p.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
  await expect(p.locator('.sp-quiz-q').first()).toBeVisible();
}
/* The sample with the first four kinds only, as it was before the quizTypes switch went on (Dec 8 2026), for a spec
   whose counts and marks are the six-question sample's: the switch turned off on the device, as a teacher can. Called
   before the page loads. The sample with every kind: the Text Size sweep below and each kind's own spec. */
export function fourKinds(page) {
  return page.addInitScript(() => {
    try {
      localStorage.setItem('fv-build-quizTypes', '0');
    } catch (e) {
      /* about:blank has no storage */
    }
  });
}

// One question answered, whatever its kind (the order is each try's own shuffle). With quizTypes on (Dec 8 2026) the
// sample has every kind: a box or boxes to type in, a drop-down for each item to match, items to move, or a pick.
export async function quizAnswer(q) {
  const boxes = q.locator('input[data-kind="number"], input[data-kind="short"], input[data-kind="blanks"]');
  const picks = q.locator('select[data-kind="match"]');
  if (await boxes.count()) for (const b of await boxes.all()) await b.fill('10');
  else if (await picks.count()) for (const s of await picks.all()) await s.selectOption({ index: 1 });
  else if (await q.locator('[data-act="quiz-move"]').count())
    await q.locator('[data-act="quiz-move"][data-d="1"][aria-disabled="false"]').first().click();
  else if (await q.locator('textarea').count()) await q.locator('textarea').fill('The line goes up each week.');
  else await q.locator('[data-act="quiz-pick"]').first().click();
}
async function quizAnswerAll(p) {
  for (const q of await p.locator('.sp-quiz-q').all()) await quizAnswer(q);
}
/* A quiz that came back (Q5b): the sample taken and sent, then closed, confirmed and returned by the demo teacher
   (StudentPage._test.quizDemoReturn), the page opened again, and the returned view opened from Your Feedback. */
async function quizReturned(p, c, opts) {
  await quizDemo(p, c);
  await quizAnswerAll(p);
  await p.locator('[data-act="quiz-send-ask"]').click();
  await p.locator('[data-act="quiz-send"]').click();
  await expect(p.locator('#sp-quiz-sent')).toBeVisible();
  expect(await p.evaluate(o => StudentPage._test.quizDemoReturn(o), opts)).toBe(true);
  await openDemo(p, c, 'demo-card');
  await p.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await p
    .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
    .locator('visible=true')
    .first()
    .click();
  await p.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
}
SCREENS.push(
  { name: 'quiz, taking it', quizzes: true, marker: '.sp-quiz-progress', go: quizDemo },
  {
    name: 'quiz, send check with questions left',
    quizzes: true,
    marker: '.sp-quiz-todo-list',
    go: async (p, c) => {
      await quizDemo(p, c);
      await p.locator('[data-act="quiz-send-ask"]').click();
    },
  },
  {
    name: 'quiz, ready to send',
    quizzes: true,
    marker: '.sp-quiz-check .sp-quiz-actions',
    go: async (p, c) => {
      await quizDemo(p, c);
      await quizAnswerAll(p);
      await p.locator('[data-act="quiz-send-ask"]').click();
    },
  },
  {
    name: 'quiz, sent',
    quizzes: true,
    marker: '#sp-quiz-sent',
    go: async (p, c) => {
      await quizDemo(p, c);
      await quizAnswerAll(p);
      await p.locator('[data-act="quiz-send-ask"]').click();
      await p.locator('[data-act="quiz-send"]').click();
    },
  },
  {
    name: 'quiz, log out with an answer waiting',
    quizzes: true,
    marker: '.sp-logout',
    go: async (p, c) => {
      await quizDemo(p, c);
      await quizAnswer(p.locator('.sp-quiz-q').first());
      await p.locator('[data-act="quiz-back"]').click();
      // Demo Mode's saves always land: one is made to wait, as it would offline.
      await p.evaluate(() => {
        StudentPage.quizWaiting = () => 1;
      });
      await p.locator('.sp-gear').click();
      await p.locator('.sp-set-out').click();
    },
  },
  {
    name: 'quiz, pick up where you left off',
    quizzes: true,
    marker: '#sp-quiz-resume',
    go: async (p, c) => {
      await quizDemo(p, c);
      await quizAnswer(p.locator('.sp-quiz-q').first());
      await p.locator('[data-act="quiz-back"]').click();
      await p.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    },
  },
);

// When a quiz comes back (docs/plans/quizzes-plan.md Q5b), behind the same switch: the last screens.
SCREENS.push(
  {
    name: 'quiz, returned with the answers and a total',
    quizzes: true,
    returned: true,
    marker: '.sp-quiz-ras',
    go: (p, c) => quizReturned(p, c, { shows: 'answers', addTotal: true }),
  },
  {
    name: 'quiz, returned with which were right',
    quizzes: true,
    returned: true,
    marker: '.sp-quiz-ras',
    go: (p, c) => quizReturned(p, c, { shows: 'right' }),
  },
  {
    name: 'quiz, returned, grade only',
    quizzes: true,
    returned: true,
    marker: '.sp-quiz-gradeonly',
    go: (p, c) => quizReturned(p, c, { shows: 'grade', addTotal: true }),
  },
  {
    // The teacher's word on each answer (2026120501): a long comment, an answer that Doesn't Count, other answers
    // that count. The reply is what quiz-result sends, drawn by the page's own reader and view.
    name: 'quiz, returned with comments and an answer that does not count',
    quizzes: true,
    returned: true,
    marker: '.sp-quiz-ra-note',
    go: async (p, c) => {
      await quizReturned(p, c, { shows: 'answers' });
      await p.evaluate(() => {
        const q = (id, kind, more) => ({
          id,
          kind,
          prompt: 'Which unit measures how tall a plant grows after four weeks in the window?',
          points: 1,
          multiple: false,
          choices: null,
          your_answer: null,
          why: null,
          ...more,
        });
        const reply = {
          ok: true,
          returned: true,
          shows: 'answers',
          questions: [
            q('x1', 'number', {
              your_answer: 9,
              result: 'wrong',
              answer: 10,
              accepted: [10.5, 11, 12345678.5],
              why: 'Add 2.5, 3.5 and 4.',
              note: 'Check the addition again, then write the total with its unit: centimetres, not millimetres.',
            }),
            q('x2', 'true_false', {
              your_answer: true,
              result: 'out',
              answer: false,
              note: 'Photosynthesis was not on the sheet, so this does not count.',
            }),
            q('x3', 'text', { your_answer: 'More light.', result: 'right', note: 'Good.' }),
          ],
        };
        const back = StudentQuizModel.resultFrom(reply);
        document.querySelector('.sp-quiz').outerHTML = StudentQuizView.html({
          mode: 'returned',
          title: 'Data Patterns Quick Check',
          back,
        });
      });
    },
  },
);

/* Go to `screen` and wait for its mark, and for motion to end (a sheet rises in about 220 ms), then for two frames
   to be drawn. Not a fixed wait alone: Linux WebKit draws in software, and 350 ms after its mark the sweep found
   Settings still rising from below the screen ("sheet past the screen: div.sp-sheet 568..1013", its first frame;
   issue 2587). And WebKit takes a finished animation off an element only at the next frame it draws: read before
   it, Settings measured 484..877 on a 640 px screen with its animation over and its transform none, and 247..640
   two frames later. A motion that never ends (none on the page now) is not waited for. */
export async function reach(page, screen, ctx) {
  await screen.go(page, ctx);
  await expect(page.locator(screen.marker).locator('visible=true').first()).toBeVisible();
  await page.waitForTimeout(350);
  await page.waitForFunction(
    () =>
      document
        .getAnimations()
        .every(a => a.playState !== 'running' || !a.effect || a.effect.getComputedTiming().endTime === Infinity),
    null,
    { timeout: 10_000 },
  );
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
