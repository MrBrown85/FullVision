// New Assessment on the iPhone (ios/TeacherApp/NewAssessment): the web's own form and its rules, by the names the Mac app
// calls them (door.mjs, rules.mjs), and none of the pages the phone has its own way of reading.
import { lookInClass } from '../../data-api/rubricElsewhere.ts';
import { talkAnswered, talkStep } from '../../data-api/talk.ts';
import * as door from '../../features/new-assessment/mac/door.ts';
import * as rules from '../../features/new-assessment/mac/rules.ts';

// A browser has this. The app hears of a failure nobody waits for as it hears of the data layer's own (Engine+Host.swift).
globalThis.reportError = failure => globalThis.Sentry.captureException(failure);

/** The teacher's own words for a level, and the curriculum bank's, which a rubric made from a competency takes. The bank
 * is a megabyte, so it is read once a form is open and not as the app starts. */
async function loadWording() {
  await Promise.all([import('../../shared/bank-comment.js'), import('../../shared/bank-proficiency.js')]);
  await door.loadWording();
}

globalThis.FullVisionDoor = { ...door, loadWording, lookInClass, talkAnswered, talkStep };
globalThis.FullVisionRules = { ...rules };
