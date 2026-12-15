/* shared/sentry-init.js run on a stub page: the scripts it adds, the window
   listeners it holds, and Sentry.init's options once the SDK has arrived. */
import { runInNewContext } from 'node:vm';

export function runSentryInit(
  src,
  { hostname = 'fullvision.ca', path = '/dashboard', console: stubConsole = console } = {},
) {
  const added = [];
  const listeners = {};
  const head = { appendChild: el => added.push(el) };
  const page = {
    location: { hostname, href: 'https://' + hostname + path },
    document: { head, documentElement: head, createElement: () => ({}), querySelector: () => null },
    addEventListener: (type, fn) => (listeners[type] = fn),
    removeEventListener: type => delete listeners[type],
    console: stubConsole,
  };
  page.window = page;
  runInNewContext(src, page);
  return { page, added, listeners };
}

/* The SDK arriving: it adds itself to window.Sentry, then the script's load fires. */
export function sdkArrives({ page, added }, sdk) {
  Object.assign(page.Sentry, sdk);
  added[0].onload();
}

export function sentryOptions(src, where) {
  const run = runSentryInit(src, where);
  let opts;
  run.page.Sentry.captureMessage('first');
  sdkArrives(run, { init: o => (opts = o), captureMessage() {} });
  return opts;
}
