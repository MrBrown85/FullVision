# Sentry's browser SDK, for error reports

Sentry's own CDN build of `@sentry/browser`, unchanged. `shared/sentry-init.js` loads it from this site the first time there is something to report (an uncaught error, a rejected promise, or a `Sentry.captureMessage` or `captureException` call), never on page load, as Sentry's loader script did. Until Dec 2026 the pages loaded it from `js-de.sentry-cdn.com` and `browser.sentry-cdn.com` with no integrity check, so a change on Sentry's CDN would have run in a signed-in teacher's page; now the page's policy allows scripts from this site only. Licence: MIT (`LICENSE`).

## Version

- **10.78.0**, the version Sentry's loader for FullVision's key served on 2026-12-10 (the project's SDK setting is major version 10).
- Source: https://browser.sentry-cdn.com/10.78.0/bundle.min.js (the npm package carries no browser bundle since version 10).
- SHA-384, as Sentry's release registry publishes it (https://release-registry.services.sentry.io/sdks/sentry.javascript.browser/10.78.0, `files["bundle.min.js"]`): `5/nIGpuat0ibsfxpyjRqSdTH87b7gz39FKNgRmCjSBU1CZ4e0MjlG40zWTQEYtXw`
- SHA-256 of `bundle.min.js` as copied: `48a38ab5d6cc0239316c863c70897e701b9db4930f8ce5fbe9cda8db5b9573b8` (`tests/sentry-loader.test.js` checks it)
- `LICENSE`: from the npm package `@sentry/browser@10.78.0`.

## Updating

1. Download `https://browser.sentry-cdn.com/<version>/bundle.min.js` and check its SHA-384 against the release registry's entry for that version.
2. Replace `bundle.min.js`, and update the version and both hashes here.
3. Run `tests/sentry-loader.test.js` and `e2e/sentry-vendored.spec.js`: the spec loads the copy under the live site's policy and checks an error report goes out to the ingest host.

Prettier, ESLint and the type check skip `vendor/`, as they do the other vendor files.
