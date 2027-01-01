// `test` for a spec of the new web app that adds files. Demo Mode keeps them in the browser's database, and Playwright's
// Safari can't keep a file there in the context it gives a test, which is as a private window is: it says "Error
// preparing Blob/File data to be stored". A profile on disk can, as a teacher's Safari does.
import { test as base } from '@playwright/test';

export const test = base.extend({
  context: async (
    { context, browserName, playwright, viewport, reducedMotion, hasTouch, userAgent, serviceWorkers },
    use,
  ) => {
    if (browserName !== 'webkit') return use(context);
    // Only what a spec here sets with `test.use`. '' is a folder of Playwright's own, gone when it closes.
    const kept = await playwright.webkit.launchPersistentContext('', {
      viewport,
      reducedMotion,
      hasTouch,
      userAgent,
      serviceWorkers,
    });
    await use(kept);
    await kept.close();
  },
});
