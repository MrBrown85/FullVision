// The browser tests that may skip themselves on GitHub, by file, then by title or group ("group › title"), and why. A pull request
// runs each test on one machine, so one that skips there has run nowhere: scripts/skipped-tests.mjs fails that machine
// unless the test is here.
const PICTURES = 'takes pictures for a person to look at, when asked';
/** @type {Record<string, Record<string, string>>} */
export const SKIPPED = {
  'audio-squeeze-numbers.spec.js': { numbers: 'measures, on a person’s own computer' },
  'new-app-accessibility.spec.js': {
    'every page’s colours meet 4.5:1 (waiting on the owner’s choice of colours)': 'waits for the colours to be chosen',
  },
  'new-grader-levels.spec.js': {
    'picking and pointing at a level moves nothing else on Circuit Design Challenge (L32)':
      'a fault not put right yet: at 800 wide the line naming the day a grade was returned wraps on some days, and moves the comment',
  },
  'scan-label-worker.spec.js': { 'full-size pages (STICKER_COMPARE=all)': 'too slow for GitHub: run on a Mac' },
  'student-handout-out.spec.js': {
    'shots: the open handout at 390 × 844, sheet closed and open, light and dark': PICTURES,
  },
};
