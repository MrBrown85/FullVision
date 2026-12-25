// The web's half: the new app built from one commit, opened in Demo Mode, with a picture and the measurements of each
// state. It has no keys, and whatever it asks of any other address is refused.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { measure } from './measure.mjs';
import { takeParts } from './parts.mjs';
import { isAsked, OUT, treeOf } from './place.mjs';
import { serve } from './serve.mjs';
import { PAGES } from './states.mjs';

const WINDOW = { width: 1440, height: 900 };

/** Two dots to a point, as a Mac's own screen has: the web draws a page darker on a plainer one (shared/tokens.css). */
export const SCREEN = {
  viewport: WINDOW,
  deviceScaleFactor: 2,
  colorScheme: 'light',
  timezoneId: 'America/Vancouver',
  locale: 'en-CA',
};

function build(tree, folder, words) {
  if (existsSync(join(tree, folder))) return;
  console.log(`Building ${folder}…`);
  const env = { ...process.env, SUPABASE_URL: 'https://look-boards.invalid', SUPABASE_KEY: 'none' };
  execFileSync('npx', words, { cwd: tree, env, stdio: ['ignore', 'ignore', 'inherit'] });
}

async function pageAt(browser, site, isDark = false) {
  const context = await browser.newContext({ ...SCREEN, colorScheme: isDark ? 'dark' : 'light' });
  await context.route(
    url => url.hostname !== 'localhost',
    route => route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  return Object.assign(page, { site });
}

/** Still, with its fonts in and nothing moving. */
export async function settled(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    const moving = document.getAnimations().filter(each => each.effect?.getTiming().iterations !== Infinity);
    await Promise.race([
      Promise.allSettled(moving.map(each => each.finished)),
      new Promise(done => setTimeout(done, 2000)),
    ]);
  });
  await page.waitForTimeout(300);
}

/** Writes web/<id>.png and .json. */
export async function keep(page, id, commit, clip) {
  const parts = await page.evaluate(measure);
  await page.screenshot({ path: join(OUT, 'web', `${id}.png`), clip, caret: 'initial' });
  const { width, height } = clip ?? page.viewportSize();
  const said = { commit, width, height, parts };
  writeFileSync(join(OUT, 'web', `${id}.json`), JSON.stringify(said, null, 1));
}

/** `grader`, or `grader--points`: a page's, so no part has to be drawn. */
const isPage = asks => PAGES.some(({ states }) => states.some(({ id }) => id === asks || id.startsWith(`${asks}--`)));

async function takePages(browser, tree, commit, only) {
  const states = PAGES.flatMap(each => each.states).filter(({ id }) => isAsked(only, id));
  const failed = [];
  if (!states.length) return failed;
  build(tree, 'dist-app', ['vite', 'build', '--config', 'vite.app.config.mjs']);
  const { site, close } = await serve(join(tree, 'dist-app'), 'app/index.html');
  for (const { id, go, isSignedOut, isDark } of states) {
    const page = await pageAt(browser, site, isDark);
    try {
      if (!isSignedOut) {
        await page.goto(`${site}/login.html?demo=1`);
        await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
      }
      await go(page);
      await settled(page);
      await keep(page, id, commit);
      console.log(`  ${id}`);
    } catch (error) {
      failed.push(id);
      console.log(`  ${id}: NOT TAKEN. ${error.message.split('\n').slice(0, 4).join(' ')}`);
    }
    await page.context().close();
  }
  close();
  return failed;
}

export async function takeWeb(commit, only) {
  mkdirSync(join(OUT, 'web'), { recursive: true });
  const tree = treeOf(commit);
  const browser = await chromium.launch();
  try {
    const failed = await takePages(browser, tree, commit, only);
    if (only && only.split(',').every(asks => isPage(asks))) return failed;
    build(tree, 'storybook-static', ['storybook', 'build', '--quiet', '-o', 'storybook-static']);
    const { site, close } = await serve(join(tree, 'storybook-static'), 'index.html');
    const page = await pageAt(browser, site);
    failed.push(...(await takeParts(page, commit, only)));
    close();
    return failed;
  } finally {
    await browser.close();
  }
}
