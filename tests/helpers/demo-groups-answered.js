/**
 * Demo Mode's Light Refraction Lab has three groups asking to work together (shared/data-teams-demo.js), and the
 * Inbox shows them as cards until the teacher answers (teacher/team-hooks.js). Work Together has been on by default
 * since Dec 1 2026, so a test of the Inbox's stacks, its quiet line or the phone's All Caught Up, which wants a class
 * with nothing waiting but work, has the teacher answer them first: OK All, as the card's button does. The groups
 * stay on the piece, as they are from the moment they are made; only the asking is over.
 */
export async function answerDemoGroups(cid = 'sci8', aid = 'sci8a21') {
  await window.TeamRequests.okAll(cid, aid);
}
