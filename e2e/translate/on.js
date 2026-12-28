// For a run with FV_LAYER=new: every page a test opens has page.js between it and the test. playwright.config.js imports this, and
// each worker reads that before it opens a browser.
import { chromium } from '@playwright/test';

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
  await context.addInitScript(goPast, NEW_CALLS);
  const newPage = context.newPage.bind(context);
  context.newPage = async () => between(await newPage(), signed);
  return context;
}

if (process.env.FV_LAYER === 'new' && process.env.FV_TODAYS_DEMO) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async options => {
    const browser = await launch(options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async asks => between(await newContext(asks));
    return browser;
  };
}
