# Checks of the live site

`new-site.spec.js` checks fullvision.ca itself after each release and each night (`.github/workflows/live-site.yml`; "Live
checks" in `docs/testing.md`). To run it on a Mac: `npx playwright test --config=playwright.live.config.js`.

It signs in to a test account of its own in `gradebook-prod`, with a made-up class it makes and deletes. One run at a time:
nobody runs it at 10:30 UTC. It reads `TEST_USER_EMAIL` and `TEST_USER_PASSWORD` from `.env` at the root of the repository,
which git ignores, or from the repository's secrets on GitHub, and skips without them.
