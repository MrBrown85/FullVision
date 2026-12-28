// For a run with FV_LAYER=new: every page a test opens has page.js between it and the test. playwright.config.js imports this, and
// each worker reads that before it opens a browser.
import { chromium } from '@playwright/test';

if (process.env.FV_LAYER === 'new' && process.env.FV_TODAYS_DEMO) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async options => {
    const { between, fullToo } = await import('./page.js');
    const browser = await launch(options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async asks => {
      const context = await newContext(asks);
      await context.addInitScript(fullToo);
      const newPage = context.newPage.bind(context);
      context.newPage = async () => between(await newPage());
      return context;
    };
    return browser;
  };
}
