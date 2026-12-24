// @ts-check
/* data-teams.js — groups students make themselves, as the teacher sees them, on the desktop and the phone
   (docs/plans/audio-submissions-plan.md, "The teams seam"). Behind the build flag workTogether with the screens.

   TeamRequests.asking(cid)          Promise of [{ assessmentId, title, groups: [TeamAsk] }]: the groups asking
                                     for the teacher's OK, by piece, the piece with the oldest ask first.
   TeamRequests.count(cid, aid?)     how many groups are asking on one piece (or the whole class), from what
                                     was last loaded; 0 with the flag off.
   TeamRequests.refresh(cid)         Promise: read again (signed in; Demo Mode has nothing to fetch).
   TeamRequests.answer(cid, aid, teamId, 'ok' | 'no', askedAt)   askedAt: the group's askedAt as the teacher saw it;
                                     a group that changed since is refused with `changed`. OK keeps the group on the piece's groups (it is there
                                     from the moment it is made); No takes it off and each student keeps
                                     what they added (call 6).
   TeamRequests.okAll(cid, aid)      OK every group asking on the piece, each as it was last loaded.
   TeamRequests.changeGroups(cid, aid, groups)   the Change Groups dialog's save. `groups` is a list of lists
                                     of student ids; a list of fewer than two is "Not in a Group". A graded
                                     student stays where they were. Answers { moved, joined, stayed }.
   TeamRequests.madeByStudents(cid, aid)   [TeamMade]: the groups students made on the piece that still stand.

   A group students make is one of the piece's groups like any other (assessment.groups, saved as
   collab_config), so grading units, the grader and the student page's group work read it unchanged. A piece
   that was Individual becomes Group; a Pair piece becomes Group with its pairs kept as groups.

   Signed in, window.TeamRequestsLive answers (shared/data-teams-live.js: list_team_requests,
   answer_team_request, change_groups); in Demo Mode, window.TeamRequestsDemo (shared/data-teams-demo.js). */
/** A half of the team calls, reached by the name of the call. */
type TeamCall = (...args: unknown[]) => unknown;
/** What a call answers, by its name. */
type TeamAnswer<K extends keyof TeamRequestsApi> = ReturnType<TeamRequestsApi[K]>;
export const TeamRequests: TeamRequestsApi & { refuse(code: string): Promise<never> } = (function () {
  'use strict';
  'use strict';

  function refuse(code: string) {
    var err = new Error(code) as Error & { code: string };
    err.code = code;
    return Promise.reject(err);
  }

  /* ── The calls ─────────────────────────────────────────────── */

  // The Demo Mode half (shared/data-teams-demo.js), loaded after this file.
  function D() {
    return window.TeamRequestsDemo;
  }

  function flagOn() {
    var BF = window.BuildFlags;
    return !!(BF && BF.on('workTogether'));
  }

  function live() {
    if (_isDemoSession()) return null;
    return window.TeamRequestsLive || null;
  }

  function ask<K extends keyof TeamRequestsApi>(name: K, args: unknown[], offValue?: unknown) {
    if (!flagOn()) return (offValue === undefined ? refuse('off') : Promise.resolve(offValue)) as TeamAnswer<K>;
    var L = live();
    if (L) return (L[name] as TeamCall).apply(L, args) as TeamAnswer<K>;
    if (!_isDemoSession())
      return (offValue === undefined ? refuse('signed_out') : Promise.resolve(offValue)) as TeamAnswer<K>;
    return (D()[name] as TeamCall).apply(null, args) as TeamAnswer<K>;
  }

  function now<K extends keyof TeamRequestsApi>(name: K, args: unknown[], offValue: unknown) {
    if (!flagOn()) return offValue as TeamAnswer<K>;
    var L = live();
    if (L) return (L[name] as TeamCall).apply(L, args) as TeamAnswer<K>;
    return (_isDemoSession() ? (D()[name] as TeamCall).apply(null, args) : offValue) as TeamAnswer<K>;
  }

  return {
    refuse: refuse,
    asking: function (cid: string) {
      return ask('asking', [cid], []);
    },
    count: function (cid: string, aid: string) {
      return now('count', [cid, aid], 0);
    },
    refresh: function (cid: string) {
      return ask('refresh', [cid], null);
    },
    answer: function (cid: string, aid: string, teamId: string, answer: 'ok' | 'no', askedAt: string) {
      if (answer !== 'ok' && answer !== 'no') return refuse('bad_answer');
      return ask('answer', [cid, aid, teamId, answer, askedAt]);
    },
    okAll: function (cid: string, aid: string) {
      return ask('okAll', [cid, aid]);
    },
    changeGroups: function (cid: string, aid: string, groups: string[][]) {
      return ask('changeGroups', [cid, aid, groups]);
    },
    madeByStudents: function (cid: string, aid: string) {
      return now('madeByStudents', [cid, aid], []);
    },
  };
})();

window.TeamRequests = TeamRequests; // bridge until the classic files that read it import it

/** The groups asking in a class, read again: a list the new app's door checks for itself (data-api/asking.ts). */
export async function readTeamsAsking(cid: string): Promise<unknown> {
  await TeamRequests.refresh(cid);
  return TeamRequests.asking(cid);
}

/* The same two, typed for data-api/. */
export const countAsking = (cid: string, aid: string): number => Number(TeamRequests.count(cid, aid)) || 0;
export const refreshAsking = (cid: string): Promise<unknown> => Promise.resolve(TeamRequests.refresh(cid));

/* What the new app's Groups Asking and Change Groups ask (data-api/groupsAsking.ts, changeGroups.ts). */
export const answerTeam = (
  cid: string,
  aid: string,
  team: string,
  answer: 'ok' | 'no',
  askedAt: string,
): Promise<unknown> => TeamRequests.answer(cid, aid, team, answer, askedAt);
export const okEveryTeam = (cid: string, aid: string): Promise<unknown> => TeamRequests.okAll(cid, aid);
export const changeTeams = (cid: string, aid: string, groups: string[][]): Promise<unknown> =>
  TeamRequests.changeGroups(cid, aid, groups);
export const teamsMade = (cid: string, aid: string): unknown => TeamRequests.madeByStudents(cid, aid);
/** The students of each group a save of `asked` would make whose own work it joins, the first one's first. */
export function joinedTeams(
  before: string[][],
  asked: string[][],
  isGraded: (sid: string) => boolean,
  hasStarted: (sid: string) => boolean,
): string[][] {
  const { groups } = window.TeamGroups.plan(before, asked, isGraded);
  return window.TeamGroups.joinedParts(before, groups, hasStarted).map(joined => joined.order);
}
