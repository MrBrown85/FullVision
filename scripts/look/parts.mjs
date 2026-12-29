// The shared parts' web half: every story of ui/*.stories.tsx, at rest and as its control is pointed at, pressed and
// focused. The buttons have no story of their own, so they are drawn here from ui/Button.module.css.
import { keep, settled } from './web.mjs';
import { isAsked } from './place.mjs';

const kebab = name => name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();
const CONTROL = 'button:not(:disabled), a[href], input:not(:disabled), select, textarea, summary, [tabindex="0"]';

const BUTTONS = [
  ['main', 'Create Assessment'],
  ['tinted', 'Save and Create Another'],
  ['outline', 'Save as Draft'],
  ['more', '⋯'],
];

/** One part's picture is of what it draws, with room round it for a shadow and a focus ring. */
async function clipOf(page) {
  return page.evaluate(() => {
    const boxes = [...document.querySelectorAll('body *')]
      .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.matches('script, style, #storybook-docs *'))
      .filter(el => el.id !== 'storybook-root' && !el.matches('[data-overlay-container]'))
      .map(el => el.getBoundingClientRect())
      .filter(({ width, height }) => width > 1 && height > 1 && !(width >= innerWidth && height < 1));
    const edge = (side, pick) => pick(...boxes.map(box => box[side]));
    const left = Math.max(0, edge('left', Math.min) - 16);
    const top = Math.max(0, edge('top', Math.min) - 16);
    return {
      x: left,
      y: top,
      width: Math.min(innerWidth, edge('right', Math.max) + 24) - left,
      height: Math.min(innerHeight, edge('bottom', Math.max) + 24) - top,
    };
  });
}

/** The same picture with its first control pointed at, held down and focused. */
async function takeTouched(page, id, commit, control) {
  const box = await control.boundingBox();
  if (!box) return;
  await control.hover();
  await page.waitForTimeout(350);
  const clip = await clipOf(page);
  await keep(page, `${id}-hover`, commit, clip);
  await page.mouse.down();
  await page.waitForTimeout(250);
  await keep(page, `${id}-pressed`, commit, clip);
  // Let go of elsewhere, so nothing is chosen.
  await page.mouse.move(1430, 890);
  await page.mouse.up();
  await page.keyboard.press('Shift');
  await control.focus();
  await page.waitForTimeout(250);
  await keep(page, `${id}-focused`, commit, clip);
}

async function takeStory(page, story, commit) {
  await page.goto(`${page.site}/iframe.html?id=${story.key}&viewMode=story`);
  await page.locator('body.sb-show-main').waitFor(); // a box is drawn outside the story's own root
  await settled(page);
  await keep(page, story.id, commit, await clipOf(page));
  const control = page.locator('#storybook-root').locator(CONTROL).first();
  if (story.isFirst && (await control.count())) await takeTouched(page, story.id, commit, control);
}

/** Drawn with the classes the app's own buttons take. */
async function takeButtons(page, story, commit, only) {
  await page.goto(`${page.site}/iframe.html?id=${story}&viewMode=story`);
  await page.locator('#storybook-root button').first().waitFor();
  for (const [look, words] of BUTTONS)
    for (const isOff of [false, true]) {
      const id = `button-${look}--${isOff ? 'disabled' : 'resting'}`;
      if (!isAsked(only, id)) continue;
      const isDrawn = await page.evaluate(
        ([name, text, off]) => {
          const rules = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules]);
          const sheet = rules.find(rule => /^\._main_\w+_\d+\[data-joined\]/.test(rule.selectorText ?? ''));
          const hash = /^\._main_(\w+)_\d+/.exec(sheet?.selectorText ?? '')?.[1];
          const own = rules
            .map(rule => new RegExp(`\\._${name}_${hash}_\\d+`).exec(rule.selectorText ?? '')?.[0])
            .find(Boolean);
          if (!hash || !own) return false;
          const root = document.getElementById('storybook-root');
          root.replaceChildren(Object.assign(document.createElement('button'), { textContent: text, disabled: off }));
          root.firstChild.className = own.slice(1);
          return true;
        },
        [look, words, isOff],
      );
      if (!isDrawn) throw new Error(`ui/Button.module.css has no .${look}`);
      await page.waitForTimeout(250);
      await keep(page, id, commit, await clipOf(page));
      if (!isOff) await takeTouched(page, `button-${look}--resting`, commit, page.locator('#storybook-root button'));
    }
}

/** Every story, as { key, id: 'segments--tabs', isFirst }. */
export async function storiesAt(page) {
  const { entries } = await (await page.request.get(`${page.site}/index.json`)).json();
  const seen = new Set();
  return Object.values(entries)
    .filter(({ type }) => type === 'story')
    .map(({ id: key, importPath, exportName, name }) => {
      const part = kebab(/([^/]+)\.stories/.exec(importPath)[1]);
      const isFirst = !seen.has(part);
      seen.add(part);
      return { key, part, id: `${part}--${kebab(exportName ?? name.replaceAll(' ', ''))}`, isFirst };
    });
}

export async function takeParts(page, commit, only) {
  const failed = [];
  const stories = await storiesAt(page);
  const joined = stories.find(({ id }) => id === 'action-menu--joined');
  const take = async (id, how) => {
    try {
      await how();
      console.log(`  ${id}`);
    } catch (error) {
      failed.push(id);
      console.log(`  ${id}: NOT TAKEN. ${error.message.split('\n').slice(0, 3).join(' ')}`);
    }
  };
  if (!only || BUTTONS.some(([look]) => isAsked(only, `button-${look}--resting`)))
    await take('buttons', () => takeButtons(page, joined.key, commit, only));
  for (const story of stories.filter(({ id }) => isAsked(only, id)))
    await take(story.id, () => takeStory(page, story, commit));
  return failed;
}
