// What the iPhone gives the door (door.mjs) for New Assessment, beside what the Mac asks.
import { lookInClass } from '../../data-api/rubricElsewhere.ts';
import { talkAnswered, talkStep } from '../../data-api/talk.ts';
import { loadWording as loadOwn } from '../../features/new-assessment/mac/door.ts';

// A browser has this. The app hears of a failure nobody waits for as it hears of the data layer's own (Engine+Host.swift).
globalThis.reportError = failure => globalThis.Sentry.captureException(failure);

/** The teacher's own words for a level, and the curriculum bank's, which a rubric made from a competency takes. The bank
 * is a megabyte, so it is read once a form is open and not as the app starts. */
async function loadWording() {
  await Promise.all([import('../../shared/bank-comment.js'), import('../../shared/bank-proficiency.js')]);
  await loadOwn();
}

Object.assign(globalThis.FullVisionDoor, { loadWording, lookInClass, talkAnswered, talkStep });
