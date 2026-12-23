// What a cell says of work that is opened, or marked, in the grader. An app with no grader yet says what it can do.
let hasGrader = true;

/** For the Mac and iPad app, until its grader is built (scripts/teacher-pack/mac.mjs). */
export const leaveOutGrader = (): void => {
  hasGrader = false;
};

/** `opens` is whether the words may send the teacher to the grader: false for Return's own, where there is none to open. */
const either =
  (words: string, without: string) =>
  (opens = hasGrader): string =>
    opens ? words : without;

/** The last words of a cell's tip. */
export const opensWords = either('Click to open in the grader.', '');
export const completeWords = either(
  'Complete or Incomplete work is marked in the grader. Press Return to open it.',
  'Mark this Complete or Incomplete in Competencies.',
);
export const benchmarkWords = either('Press Return to enter the scores.', 'Enter these scores in today’s FullVision.');
export const rubricWords = either(
  'Scored on the rubric. Press Return to open it.',
  'Scored on the rubric. Open it in today’s FullVision.',
);
