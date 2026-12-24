// What a class scan may be, and when a page of it is blank. The web measures a page in workPages.ts, and the Mac app itself.

/** A class scan is the one upload that may be this long (docs/DECISIONS.md, "Add Work for the Class" 7). */
export const MOST_SCAN_PAGES = 150;
export const TOO_BIG =
  'This scan is too big to split here: 150 pages or 20 MB at most. Scan the pile in two halves and split each one.';
/** A page whose picture changes less than this is blank (teacher/add-work-split-model.ts, BLANK_BELOW: measured on made-up
 * scans and real copier pages). */
export const BLANK_BELOW = 2.6;
export const UNREADABLE = "That file couldn't be used. Try another photo.";
