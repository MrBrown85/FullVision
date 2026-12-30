/** `count` scores for work out of 20 that are none of `had`, and not each other. What the shared class holds is what the
    tests before left, and marks.spec.js leaves one by chance. */
export const newScores = (count, had) =>
  [11, 12, 13, 14, 15, 16, 17, 18, 19].filter(score => !had.includes(score)).slice(0, count);
