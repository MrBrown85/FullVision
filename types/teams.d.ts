// Globals for the teams slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

/** A member of the student's own group (s/team-data.ts). */
interface TeamMember {
  id: string;
  name: string;
  initials: string;
  joinedAt: string;
  isMe: boolean;
  startedIt: boolean;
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
}
type TeamRefusal =
  | 'wrong_code'
  | 'full'
  | 'closed'
  | 'too_many_tries'
  | 'already_in_group'
  | 'not_in_group'
  | 'not_allowed'
  | 'already_sent'
  | 'graded'
  | 'changed'
  | 'off'
  | 'signed_out';
/** One member of a group as the team routes send it (supabase/functions/student-submit/team-routes.ts). */
interface TeamServerMember {
  id: string | number;
  name?: string | null;
  joined_at?: string | null;
  started_it?: boolean;
}
/** A group as the team routes send it, before s/team-data-live.ts turns it into a TeamState. */
interface TeamServerState {
  state: TeamState['state'];
  code?: string | null;
  members?: TeamServerMember[];
  can_start?: boolean;
  needs_ok?: boolean;
  max?: number | null;
  by_teacher?: boolean;
  already_sent?: boolean;
}
interface TeamDataApi {
  get(aid: string): Promise<TeamState>;
  start(aid: string): Promise<TeamState>;
  join(aid: string, code: string): Promise<TeamState>;
  leave(aid: string): Promise<TeamState>;
  remove(aid: string, memberId: string): Promise<TeamState>;
}
/** A group asking for the teacher's OK (shared/data-teams.ts). */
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
  // The student's own group (s/team-data.ts) and its live half (s/team-data-live.ts).
  TeamData: TeamDataApi & {
    REFUSALS: TeamRefusal[];
    LETTERS: string;
    cleanCode(text: string): string;
    initials(name: unknown): string;
    me(): string;
    refuse(code: string): Promise<never>;
    demo(preset: 'none' | 'started' | 'waiting' | 'ok' | 'refused' | 'closed' | 'sent'): void;
  };
  // Change Groups' rules, with no data (shared/team-groups.ts).
  TeamGroups: {
    plan(
      before: string[][],
      asked: string[][],
      isGraded: (sid: string) => boolean,
    ): { groups: string[][]; moved: TeamChange['moved']; stayed: TeamChange['stayed'] };
    joinedParts(before: string[][], groups: string[][], hasStarted: (sid: string) => boolean): TeamChange['joined'];
  };
}
