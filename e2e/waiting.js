// The new app's browser tests that don't pass yet on the live data layer (docs/testing.md). Every other one runs on it after each
// merge to main and nightly. Run these: FV_LAYER=new FV_WAITING=1 npx playwright test. One that passes comes off the list, and
// none may go on it: scripts/waiting-shrinks.mjs.
//
// By file, then by title ("group › title" inside a describe): [why, about, match].
//   why    fake    it answers for the old server, or swaps out a function of the old app
//          store   it looks in, or fills, a place only the old app kept things
//          fault   the live app is wrong here, and it is being put right
//          wanted  the live app rightly does otherwise, by a decision, and the test still asks for the old way
//          never   what it starts from can't come about on the live layer, or no server ever held it
//          carry   e2e/translate/ can't carry the class it starts from
//          slow    it passes only on a faster machine
//          being sorted since <day>    it failed, and nobody has said why yet: it may be a fault in the live app
//   about  grade, save or access. Left out for anything else.
//   match  for those three, what guards the same on the live layer: 'file: words from its title', or 'none: what is missing'
/** @type {Record<string, Record<string, readonly [why: string, about?: 'grade' | 'save' | 'access', match?: string]>>} */
export const WAITING = {};

const plain = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Playwright matches a test by its project, file and titles, a space between each. */
export const waitingTests = Object.entries(WAITING).flatMap(([file, titles]) =>
  Object.keys(titles).map(title => new RegExp(`(?:^| )${plain(`${file} ${title.replaceAll(' › ', ' ')}`)}$`)),
);
