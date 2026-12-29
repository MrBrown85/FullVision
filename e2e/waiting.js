// The new app's browser tests that don't run yet on the live data layer (docs/testing.md). Every other one guards a pull
// request. Run these: FV_WAITING=1 npx playwright test. One that passes comes off the list.
//
// By file, then by title ("group › title" inside a describe): [why, about, match].
//   why    fake    it answers for the old server, or swaps out a function of the old app
//          store   it looks in, or fills, a place only the old app kept things
//          fault   the live app is wrong here, and it is being put right
//          slow    it passes only on a faster machine
//          unsorted  not looked into yet
//   about  grade, save or access. Left out for anything else.
//   match  for those three, what guards the same on the live layer: 'file: words from its title', or 'none: what is missing'
/** @type {Record<string, Record<string, readonly [why: string, about?: 'grade' | 'save' | 'access', match?: string]>>} */
export const WAITING = {};

const plain = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Playwright matches a test by its project, file and titles, a space between each. */
export const waitingTests = Object.entries(WAITING).flatMap(([file, titles]) =>
  Object.keys(titles).map(title => new RegExp(`(?:^| )${plain(`${file} ${title.replaceAll(' › ', ' ')}`)}$`)),
);
