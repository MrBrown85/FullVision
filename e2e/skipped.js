// The browser tests that may skip themselves on GitHub, by file, then by title or group ("group › title"), and why. A pull request
// runs each test on one machine, so one that skips there has run nowhere: scripts/skipped-tests.mjs fails that machine
// unless the test is here.
const PICTURES = 'takes pictures for a person to look at, when asked';
const NEEDS_A_MAC = 'needs Helvetica Neue, which only Macs have';
/** @type {Record<string, Record<string, string>>} */
export const SKIPPED = {
  'audio-squeeze-numbers.spec.js': { numbers: 'measures, on a person’s own computer' },
  'dashboard-competencies.spec.js': { screenshots: PICTURES },
  'grader-transcript-real.spec.js': {
    'the real model writes out the Demo recording on this computer, under the live policy':
      'needs the real model, a large download',
  },
  'new-app-accessibility.spec.js': {
    'every page’s colours meet 4.5:1 (waiting on the owner’s choice of colours)': 'waits for the colours to be chosen',
  },
  'new-report-paper.spec.js': {
    'sheets that lost their own typeface are caught, though Arial makes every part as tall': NEEDS_A_MAC,
    'letter in Helvetica Neue: each side prints once, whole, on its own page, and as the list has it (AB1 AB2 AB5 AB10 AB15 AB16)':
      NEEDS_A_MAC,
    'legal in Helvetica Neue: each side prints once, whole, on its own page, and as the list has it (AB1 AB2 AB5 AB10 AB15 AB16)':
      NEEDS_A_MAC,
  },
  'scan-label-worker.spec.js': { 'full-size pages (STICKER_COMPARE=all)': 'too slow for GitHub: run on a Mac' },
  'student-handout-out.spec.js': {
    'shots: the open handout at 390 × 844, sheet closed and open, light and dark': PICTURES,
  },
};
