/**
 * Work Together's live halves (s/team-data-live.ts, shared/data-teams-live.ts): what each sends and how the answers
 * are read, with the server stood in. The SQL itself is proven in migrations/local-test/teams.py.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const AID = '22222222-0000-4000-8000-000000000002';
const S1 = '44444444-0000-4000-8000-000000000001';

describe('TeamDataLive (student)', () => {
  it("reads a route's team into TeamData.get's shape", () => {
    const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
    const got = ctx.TeamDataLive.fromServer({
      state: 'asking',
      code: 'KTVM',
      members: [{ id: S1, name: 'Jordan Kim', joined_at: 'x', started_it: true }],
      can_start: false,
      needs_ok: true,
      max: 4,
      by_teacher: false,
      already_sent: true,
    });
    expect(got).toEqual({
      state: 'asking',
      code: 'KTVM',
      members: [{ id: S1, name: 'Jordan Kim', initials: 'JK', joinedAt: 'x', isMe: false, startedIt: true }],
      canStart: false,
      needsOk: true,
      max: 4,
      byTeacher: false,
      alreadySent: true,
    });
  });

  it('a refusal rejects with its code; with no page there is no one to ask', async () => {
    const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
    ctx.StudentPage.askClass = () => Promise.resolve({ ok: false, error: 'full' });
    await expect(ctx.TeamDataLive.join(AID, 'ktvm')).rejects.toMatchObject({ code: 'full' });
  });
});
