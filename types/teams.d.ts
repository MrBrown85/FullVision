// Globals for the teams slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

/** A member of the student's own group (s/team-data.js). */
interface TeamMember {
  id: string;
  name: string;
  initials: string;
  joinedAt: string | null;
  isMe: boolean;
  startedIt: boolean;
  invited: boolean;
}
/** The student's group on one piece, as TeamData.get answers it. */
interface TeamState {
  state: 'none' | 'asking' | 'ok' | 'no';
  code: string | null;
  members: TeamMember[];
  canStart: boolean;
  needsOk: boolean;
  max: number | null;
  byTeacher: boolean;
  alreadySent: boolean;
  invite: {
    from: { id: string; name: string; initials: string };
    members: { id: string; name: string; initials: string }[];
  } | null;
  last: { members: { id: string; name: string; initials: string }[]; fromTitle: string } | null;
}
type TeamRefusal =
  | 'wrong_code'
  | 'full'
  | 'closed'
  | 'too_many_tries'
  | 'already_in_group'
  | 'not_in_group'
  | 'not_allowed'
  | 'no_last_group'
  | 'already_sent'
  | 'not_invited'
  | 'graded'
  | 'changed'
  | 'off'
  | 'signed_out';
interface TeamDataApi {
  get(aid: string): Promise<TeamState>;
  start(aid: string): Promise<TeamState>;
  join(aid: string, code: string): Promise<TeamState>;
  leave(aid: string): Promise<TeamState>;
  remove(aid: string, memberId: string): Promise<TeamState>;
  again(aid: string): Promise<TeamState>;
  accept(aid: string): Promise<TeamState>;
  decline(aid: string): Promise<TeamState>;
}
/** A group asking for the teacher's OK (shared/data-teams.js). */
interface TeamAsk {
  id: string;
  code: string;
  members: { id: string; name: string; initials: string }[];
  startedBy: string;
  askedAt: string;
  added: { photos: number; writing: boolean; parts: number };
}
/** A group students made that still stands on a piece. */
interface TeamMade {
  id: string;
  code: string;
  state: 'asking' | 'ok';
  members: string[];
  startedBy: string;
  removed: { id: string; by: string; at: string }[];
}
interface TeamChange {
  moved: { id: string; from: number | null; to: number | null }[];
  joined: { group: number; order: string[] }[];
  stayed: { id: string }[];
}
interface TeamRequestsApi {
  asking(cid: string): Promise<{ assessmentId: string; title: string; groups: TeamAsk[] }[]>;
  count(cid: string, aid?: string): number;
  refresh(cid: string): Promise<unknown>;
  answer(
    cid: string,
    aid: string,
    teamId: string,
    answer: 'ok' | 'no',
    askedAt?: string,
  ): Promise<{ ok: true; state: 'ok' | 'no' }>;
  okAll(cid: string, aid: string): Promise<{ ok: true; count: number }>;
  changeGroups(cid: string, aid: string, groups: string[][]): Promise<TeamChange>;
  madeByStudents(cid: string, aid: string): TeamMade[];
}

interface Window {
  // The student's own group (s/team-data.js) and its live half (s/team-data-live.js).
  TeamData: TeamDataApi & {
    REFUSALS: TeamRefusal[];
    LETTERS: string;
    cleanCode(text: string): string;
    initials(name: string): string;
    demo(preset: 'none' | 'started' | 'waiting' | 'ok' | 'refused' | 'closed' | 'invited' | 'sent'): void;
  };
  TeamDataLive?: TeamDataApi;
  // Demo Mode's made-up world on the student page (s/team-data-demo.js).
  TeamDataDemo: TeamDataApi & { reset(preset: string | null): void; setClock(fn: () => number): void; world(): any };
  // Groups students make, for the teacher (shared/data-teams.js) and its live half (shared/data-teams-live.js).
  TeamRequests: TeamRequestsApi;
  TeamRequestsLive?: TeamRequestsApi;
  TeamRequestsDemo: TeamRequestsApi;
  // Change Groups' rules, with no data (shared/team-groups.js).
  TeamGroups: {
    plan(
      before: string[][],
      asked: string[][],
      isGraded: (sid: string) => boolean,
    ): { groups: string[][]; moved: TeamChange['moved']; stayed: TeamChange['stayed'] };
    joinedParts(before: string[][], groups: string[][], hasStarted: (sid: string) => boolean): TeamChange['joined'];
  };
}
