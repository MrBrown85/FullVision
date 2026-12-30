#!/usr/bin/env node
/**
 * Looks at the app while a Help page is being written: opens Demo Mode, plays some steps, and saves a picture and the
 * names of everything on screen (roles and labels, as a screen reader hears them) after each one.
 *
 *   node scripts/help-look.mjs [--at /assignments] [--open /s/#demo-card] [--window 390x844] [--out folder] '<step>' '<step>' …
 *
 * Steps are the ones an article's `walk:` takes (scripts/help-steps.mjs). Needs the site running:
 * node scripts/help-site.mjs (HELP_URL names another address). Writes look-<n>.png and look-<n>.txt in the folder
 * (default test-results/help-look/<process number>), and prints the folder.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { countOf, openDemo, parseStep, playStep } from './help-steps.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.HELP_URL || 'http://localhost:8600';
const args = process.argv.slice(2);
const flag = name => {
  const i = args.indexOf('--' + name);
  return i < 0 ? '' : args.splice(i, 2)[1];
};
const at = flag('at');
const open = flag('open');
const window = flag('window');
const out = resolve(flag('out') || join(ROOT, 'test-results', 'help-look', String(process.pid)));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const { page } = await openDemo(browser, BASE, { window, open, demo: at });
let n = 0;
const look = async label => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(out, `look-${n}.png`), animations: 'disabled', caret: 'hide' });
  writeFileSync(
    join(out, `look-${n}.txt`),
    `${label}\n${page.url()}\n\n` + (await page.locator('body').ariaSnapshot()),
  );
  console.log(`look-${n}: ${label}`);
  n++;
};
let failed = 0;
try {
  await look('start');
  for (const step of args) {
    const { sel, verb, targets } = parseStep(step);
    const count = targets ? await countOf(page, sel, verb === 'upload') : 1;
    if (count > 1) console.log(`! ${count} things on screen match, and the first is used: ${sel}`);
    await playStep(page, parseStep(step));
    await look(step);
  }
} catch (e) {
  failed = 1;
  console.error('✗ ' + e.message.split('\n')[0]);
  await look('where it stopped');
}
await browser.close();
console.log(out);
process.exit(failed);
