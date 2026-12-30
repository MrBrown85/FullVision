// On the live layer, every page a test of the new app opens has page.js between it and the test. playwright.config.js imports this, and each worker
// reads that before it opens a browser. The old app's tests are left alone.
import { readFileSync } from 'node:fs';
import { chromium, firefox, test, webkit } from '@playwright/test';
import { ON_LIVE_LAYER } from '../new-app.js';

const OLD_APP = String(Number(process.env.PORT) || 8347);
const isOurs = page => page.url().startsWith('http') && new URL(page.url()).port !== OLD_APP;

const known = new Map();
/** Whether the test running now is one of the new app's: its file, or a helper it opens the app with, says where that is. */
function isNewAppTest() {
  let file;
  try {
    ({ file } = test.info());
  } catch {
    return false; // no test is running
  }
  if (!known.has(file)) {
    const code = readFileSync(file, 'utf8');
    known.set(file, /from '\.\/(?:new-|dashboard-quizzes)/.test(code));
  }
  return known.get(file);
}

async function between(context) {
  const { between, fullToo, reader, refusal } = await import('./page.js');
  const { goPast, NEW_CALLS, SignedIn } = await import('./signed.js');
  const signed = new SignedIn(reader, refusal);
  await context.exposeFunction('__newServer', (name, asks, kept) =>
    signed.ask(name, asks, kept).catch(error => {
      console.log(`translator: ${name}: ${error.stack}`);
      throw error;
    }),
  );
  await context.addInitScript(fullToo);
  await context.addInitScript(goPast, { calls: NEW_CALLS, oldApp: OLD_APP });
  const newPage = context.newPage.bind(context);
  const note = description => {
    const { annotations } = test.info();
    if (!annotations.some(each => each.description === description))
      annotations.push({ type: 'not carried', description });
  };
  context.newPage = async () => between(await newPage(), signed, isOurs, note);
  return context;
}

for (const engine of ON_LIVE_LAYER ? [chromium, webkit, firefox] : []) {
  const launch = engine.launch.bind(engine);
  engine.launch = async options => {
    const browser = await launch(options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async asks => {
      const context = await newContext(asks);
      return isNewAppTest() ? between(context) : context;
    };
    return browser;
  };
}
