import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';
import { turnStudentPageOn, studentLogin, studentAsk } from '../helpers/student.js';

/**
 * A piece's recording settings, and answering a group students made.
 *
 * Production write paths:
 *   RecordingData.saveSettings (shared/data-recordings.js, what the
 *     assessment form calls) → set_assessment_recording through the outbox;
 *   TeamRequests.answer (shared/data-teams.js, the OK and Say No buttons)
 *     → answer_team_request. The group is made the way a student makes it:
 *     a printed card, then the team-start route of student-submit.
 * Read back from the assessment row (the app's own Student Work answer
 * carries the same columns) and through list_team_requests (TeamRequests).
 *
 * Server rules these tests read back (migrations/baseline/30-functions.sql):
 * turning a recording or a link on for a piece that takes no work also
 * turns its Student Work to Photos or PDFs; a group is asked to the teacher
 * when the piece says Yes With My OK; OK keeps the group listed as ok; Say
 * No ends it and it leaves the list; an answer on a group that changed
 * since the teacher saw it is "changed" and does nothing.
 *
 * Not covered: save_recording_comments and save_recording_transcript. A
 * sent recording needs a real audio file uploaded to the student-audio
 * bucket, and a sent part's file cannot be deleted by a teacher, so a run
 * would leave files behind.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Recording settings and group answers — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  async function setup(page, suffix, n = 1) {
    const courseId = await createTestCourse(page, makeCourseName(`rec-${suffix}`));
    const students = Array.from({ length: n }, (_, i) => makeStudent({ firstName: 'Rec' + i, lastName: 'Probe' }));
    await page.evaluate(
      ({ cid, students, a }) => {
        window.saveStudents(cid, students);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, students, a: makeAssessment({ title: 'Recording Probe' }) },
    );
    await page.waitForFunction(
      ({ cid, n }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === n && s.every(x => ok(x.id)) && a && a.length === 1 && ok(a[0].id);
      },
      { cid: courseId, n },
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    await turnStudentPageOn(page, courseId);
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentIds: window.getStudents(cid).map(s => s.id),
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  const saveSettings = (page, ctx, patch) =>
    page.evaluate(
      async ({ cid, aid, patch }) => {
        const r = await window.RecordingData.saveSettings(cid, aid, patch).then(
          () => ({ ok: true }),
          e => ({ ok: false, error: String(e && e.message) }),
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, patch },
    );

  const settingsRow = (page, ctx) =>
    page.evaluate(async aid => {
      const r = await window._supabase
        .from('assessment')
        .select(
          'takes_recording, recording_minutes, recording_minutes_per, takes_link, self_groups, self_group_max, students_send',
        )
        .eq('id', aid)
        .maybeSingle();
      if (r.error) throw new Error('assessment read: ' + r.error.message);
      return r.data;
    }, ctx.assessmentId);

  test('recording settings — set, changed and turned off across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'settings');
    expect(
      await saveSettings(page, ctx, {
        takes_recording: true,
        recording_minutes: 5,
        recording_minutes_per: 'each',
        self_groups: 'yes',
        self_group_max: 4,
      }),
    ).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    let row = await settingsRow(page, ctx);
    expect(row).toMatchObject({
      takes_recording: true,
      recording_minutes: 5,
      recording_minutes_per: 'each',
      self_groups: 'yes',
      self_group_max: 4,
    });
    expect(row.students_send, 'a recording turned the piece to take work').not.toBe('nothing');

    expect(
      await saveSettings(page, ctx, {
        takes_link: true,
        recording_minutes: null,
        self_groups: 'ok',
        self_group_max: null,
      }),
    ).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    row = await settingsRow(page, ctx);
    expect(row).toMatchObject({ takes_recording: true, takes_link: true, recording_minutes: null, self_groups: 'ok' });
    expect(row.self_group_max).toBeNull();

    expect(await saveSettings(page, ctx, { takes_recording: false })).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    row = await settingsRow(page, ctx);
    expect(row).toMatchObject({ takes_recording: false, takes_link: true });
  });

  test('race-immediate-signOut — settings must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    await page.evaluate(
      ({ cid, aid }) => {
        window.RecordingData.saveSettings(cid, aid, { takes_recording: true, recording_minutes: 7 });
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
    await recycleSession(page);
    expect(await settingsRow(page, ctx)).toMatchObject({ takes_recording: true, recording_minutes: 7 });
  });

  /** Two students each start a group on the piece (Yes With My OK); resolves the groups the teacher sees. */
  async function twoGroups(page, ctx) {
    expect(await saveSettings(page, ctx, { takes_recording: true, self_groups: 'ok' })).toMatchObject({ ok: true });
    for (const sid of ctx.enrollmentIds) {
      const student = await studentLogin(page, ctx.courseId, sid);
      const made = await studentAsk(page, student, 'team-start', { assessment_id: ctx.assessmentId });
      expect(made.ok, 'group started: ' + JSON.stringify(made)).toBe(true);
      expect(made.team.state).toBe('asking');
      await studentAsk(page, student, 'done');
    }
    await cycle(page, ctx.courseId);
    return page.evaluate(
      async ({ cid, aid }) => {
        await window.TeamRequests.refresh(cid);
        const r = await window._supabase.rpc('list_team_requests', { p_course_id: cid });
        return r.data.teams.filter(t => t.assessment_id === aid).map(t => ({ id: t.id, asked_at: t.asked_at }));
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
  }

  const answer = (page, ctx, team, said) =>
    page.evaluate(
      async ({ cid, aid, team, said }) => {
        const r = await window.TeamRequests.answer(cid, aid, team.id, said, team.asked_at).then(
          x => ({ ok: true, x }),
          e => ({ ok: false, code: e && e.code }),
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, team, said },
    );

  /** The groups standing on the piece, as list_team_requests lists them (the table is not selectable): id → state. */
  const teamStates = (page, ctx) =>
    page.evaluate(
      async ({ cid, aid }) => {
        const r = await window._supabase.rpc('list_team_requests', { p_course_id: cid });
        if (r.error) throw new Error('list_team_requests: ' + r.error.message);
        return Object.fromEntries(r.data.teams.filter(t => t.assessment_id === aid).map(t => [t.id, t.state]));
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );

  test('group answers — one OK, one Say No, both kept across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'teams', 2);
    const teams = await twoGroups(page, ctx);
    expect(teams).toHaveLength(2);
    expect(await answer(page, ctx, teams[0], 'ok')).toMatchObject({ ok: true });
    expect(await answer(page, ctx, teams[1], 'no')).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    const states = await teamStates(page, ctx);
    expect(states, 'OK stands, the group told No does not').toEqual({ [teams[0].id]: 'ok' });
  });

  test('race-immediate-signOut — a group answer must drain', async ({ page }) => {
    const ctx = await setup(page, 'teamrace', 1);
    const [team] = await twoGroups(page, ctx);
    await page.evaluate(
      ({ cid, aid, team }) => {
        window.TeamRequests.answer(cid, aid, team.id, 'ok', team.asked_at);
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, team },
    );
    await recycleSession(page);
    expect((await teamStates(page, ctx))[team.id]).toBe('ok');
  });
});
