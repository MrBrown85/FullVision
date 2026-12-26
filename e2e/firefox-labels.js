/* Playwright's Firefox (159) goes down when Playwright and the page's own scripts both read an element's
   ariaLabelledByElements, whatever the page: seen on one of a single labelled <section>, Dec 25 2026. getByRole reads it,
   then so does the accessibility checker, or evaluateAll. The app never does. So no page in the tests' Firefox has it, and
   both follow aria-labelledby itself. playwright.config.js imports this, and each worker reads that before it opens a
   browser: every spec has it with nothing to remember. */
import { firefox } from '@playwright/test';

const launch = firefox.launch.bind(firefox);
firefox.launch = async options => {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async asks => {
    const context = await newContext(asks);
    await context.addInitScript(() => delete Element.prototype.ariaLabelledByElements);
    return context;
  };
  return browser;
};
