/**
 * Work Together's live halves (s/team-data-live.js, shared/data-teams-live.js): what each sends and how the answers
 * are read, with the server stood in. The SQL itself is proven in migrations/local-test/teams.py.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const CID = '11111111-0000-4000-8000-000000000001';
const AID = '22222222-0000-4000-8000-000000000002';
const T1 = '33333333-0000-4000-8000-000000000003';
const S1 = '44444444-0000-4000-8000-000000000001';
const S2 = '44444444-0000-4000-8000-000000000002';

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
      last: { from_title: 'Lab', members: [{ id: S2, name: 'Liam Chen' }] },
    });
    expect(got).toEqual({
      state: 'asking',
      code: 'KTVM',
      members: [{ id: S1, name: 'Jordan Kim', initials: 'JK', joinedAt: 'x', isMe: false, startedIt: true }],
      canStart: false,
      needsOk: true,
      max: 4,
      byTeacher: false,
      last: { members: [{ id: S2, name: 'Liam Chen', initials: 'LC' }], fromTitle: 'Lab' },
    });
  });

  it('a refusal rejects with its code; with no page there is no one to ask', async () => {
    const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
    ctx.StudentPage.askClass = () => Promise.resolve({ ok: false, error: 'full' });
    await expect(ctx.TeamDataLive.join(AID, 'ktvm')).rejects.toMatchObject({ code: 'full' });
  });
});

describe('TeamRequestsLive (teacher)', () => {
  const saved = {};
  const calls = [];
  beforeEach(() => {
    for (const k of ['_rpcOrNoop', '_writeRpc', 'getStudents', 'getAssessments', '_trackPendingSync'])
      saved[k] = globalThis[k];
    calls.length = 0;
    globalThis.getStudents = () => [
      { id: S1, firstName: 'Jordan', lastName: 'Kim' },
      { id: S2, preferred: 'Liam', firstName: 'William', lastName: 'Chen' },
    ];
    globalThis.getAssessments = () => [{ id: AID, title: 'Density Lab Report', collaboration: 'individual' }];
    globalThis._trackPendingSync = () => {};
    globalThis._rpcOrNoop = (name, params) => {
      calls.push([name, params]);
      return Promise.resolve({
        data: {
          teams: [
            {
              id: T1,
              assessment_id: AID,
              code: 'KTVM',
              state: 'asking',
              started_by: S1,
              asked_at: '2026-12-01T17:42:00Z',
              members: [{ enrollment_id: S1 }, { enrollment_id: S2 }],
              removed: [{ enrollment_id: 'x', by: S1, at: 'y' }],
              added: { photos: 2, writing: false },
            },
          ],
        },
        error: null,
      });
    };
  });
  afterEach(() => Object.assign(globalThis, saved));

  it('asking reads list_team_requests for the class, with names and initials from the roster', async () => {
    const list = await window.TeamRequestsLive.asking(CID);
    expect(calls).toEqual([['list_team_requests', { p_course_id: CID }]]);
    expect(list).toEqual([
      {
        assessmentId: AID,
        title: 'Density Lab Report',
        groups: [
          {
            id: T1,
            code: 'KTVM',
            members: [
              { id: S1, name: 'Jordan Kim', initials: 'JK' },
              { id: S2, name: 'Liam Chen', initials: 'LC' },
            ],
            startedBy: S1,
            askedAt: '2026-12-01T17:42:00Z',
            added: { photos: 2, writing: false, parts: 0 },
          },
        ],
      },
    ]);
    expect(window.TeamRequestsLive.count(CID, AID)).toBe(1);
    expect(window.TeamRequestsLive.madeByStudents(CID, AID)[0].removed).toEqual([{ id: 'x', by: S1, at: 'y' }]);
  });

  it('answer sends answer_team_request with a key; answered is a refusal', async () => {
    globalThis._writeRpc = (name, params) => {
      calls.push([name, params]);
      return Promise.resolve({ data: { result: 'answered', team_id: T1, state: 'no' }, error: null });
    };
    await expect(window.TeamRequestsLive.answer(CID, AID, T1, 'ok')).rejects.toMatchObject({ code: 'answered' });
    const sent = calls.find(c => c[0] === 'answer_team_request')[1];
    expect(sent).toMatchObject({ p_team_id: T1, p_answer: 'ok' });
    expect(sent.p_idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("changeGroups sends change_groups and answers the server's moved and stayed", async () => {
    globalThis._writeRpc = (name, params) => {
      calls.push([name, params]);
      return Promise.resolve({
        data: { result: 'saved', groups: [[S1, S2]], moved: [{ id: S1, from: null, to: 0 }], stayed: [] },
        error: null,
      });
    };
    const r = await window.TeamRequestsLive.changeGroups(CID, AID, [[S1, S2]]);
    expect(calls.find(c => c[0] === 'change_groups')[1]).toMatchObject({ p_assessment_id: AID, p_groups: [[S1, S2]] });
    expect(r).toEqual({ moved: [{ id: S1, from: null, to: 0 }], joined: [], stayed: [] });
  });
});
