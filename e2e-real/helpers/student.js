/**
 * The student's side, as the student page does it: a printed card's code and
 * password to the student-submit function, then whatever route the test
 * needs with the session it gives back. Used by specs that need a student's
 * work to exist before the teacher's write (a quiz try, a group, a recording).
 * Also the teacher's side of the student-page browser specs (e2e-real/student/):
 * the class they use, and the teacher's own reads of what the student sent.
 */
import { createTestCourse, makeCourseName, openClass } from './course.js';
import { makeStudent, makeAssessment } from './fixtures.js';

/** The class's student page turned on, so a card works. Resolves the app's answer. */
export async function turnStudentPageOn(page, courseId) {
  const on = await page.evaluate(
    cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
    courseId,
  );
  if (!on || !on.ok) throw new Error('student page not turned on: ' + JSON.stringify(on));
}

/**
 * A printed card for the student, as Make and Print makes one (makeStudentCards → the teacher-cards function).
 * A test student has no birthday or student number, so the card carries a password. Resolves { code, password }.
 */
export async function makeCard(page, courseId, enrollmentId) {
  const card = await page.evaluate(
    async ({ cid, sid }) => {
      const made = await window.makeStudentCards(cid, [{ enrollment_id: sid, replaces: null }]);
      const c = made && made.data && made.data.results && made.data.results[0];
      return c ? { result: c.result, code: c.code, password: c.password } : { result: made && made.error };
    },
    { cid: courseId, sid: enrollmentId },
  );
  if (card.result !== 'made' || !card.code || !card.password) {
    throw new Error('card not made: ' + JSON.stringify({ result: card.result, code: !!card.code }));
  }
  return { code: card.code, password: card.password };
}

/**
 * A card for the student, then card → verify with the card's own password.
 * Resolves { token } for studentAsk.
 */
export async function studentLogin(page, courseId, enrollmentId) {
  const card = await makeCard(page, courseId, enrollmentId);
  const res = await page.evaluate(async card => {
    const base = String(window.__ENV.SUPABASE_URL).replace(/\/$/, '');
    const ask = body =>
      fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
        cache: 'no-store',
      }).then(r => r.json());
    const seen = await ask({ route: 'card', code: card.code });
    if (!seen || seen.ok !== true) return { ok: false, step: 'card route', error: seen && seen.error };
    const who = await ask({ route: 'verify', code: card.code, password: card.password });
    if (!who || who.ok !== true || !who.session_token) return { ok: false, step: 'verify', error: who && who.error };
    return { ok: true, token: who.session_token };
  }, card);
  if (!res.ok) throw new Error('student sign-in failed: ' + JSON.stringify(res));
  return { token: res.token, enrollmentId };
}

/** One student-submit route, with the student's session and enrollment filled in. */
export async function studentAsk(page, student, route, body = {}) {
  return page.evaluate(
    async ({ token, sid, route, body }) => {
      const base = String(window.__ENV.SUPABASE_URL).replace(/\/$/, '');
      const r = await fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ route, session: token, enrollment_id: sid }, body)),
        credentials: 'omit',
        cache: 'no-store',
      });
      return r.json();
    },
    { token: student.token, sid: student.enrollmentId, route, body },
  );
}

/**
 * The teacher's side of a student-page browser spec: a test class with one student and one piece per title, made
 * through the app's own writers; the student page on with Return Grades "on return", as Class Settings does; and,
 * with `sendWork` (the default), Send Work on and each piece taking photos and typed work, as the Student Work card
 * does. Resolves { courseId, enrollmentId, first, pieces: { title: assessmentId } }.
 */
export async function setupStudentClass(page, suffix, { titles = ['Probe Assignment'], sendWork = true } = {}) {
  const first = 'Avery';
  const courseId = await createTestCourse(page, makeCourseName(`stu-${suffix}`));
  await page.evaluate(
    ({ cid, s, list }) => {
      window.saveStudents(cid, [s]);
      window.saveAssessments(cid, list);
    },
    {
      cid: courseId,
      s: makeStudent({ firstName: first, lastName: 'Probe' }),
      list: titles.map(title => makeAssessment({ title })),
    },
  );
  await page.waitForFunction(
    ({ cid, n }) => {
      const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
      const s = window.getStudents(cid);
      const a = window.getAssessments(cid);
      return s && s.length === 1 && ok(s[0].id) && a && a.length === n && a.every(x => ok(x.id));
    },
    { cid: courseId, n: titles.length },
    { timeout: 15_000 },
  );
  await openClass(page, courseId);
  const on = await page.evaluate(
    async ({ cid, sendWork }) => {
      const settings = await window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' });
      if (!sendWork) return { settings, work: { ok: true }, pieces: [] };
      const work = window.setCourseSendWork(cid, { send_work: true });
      const pieces = window
        .getAssessments(cid)
        .map(a =>
          window.saveAssessmentStudentWork(
            cid,
            a.id,
            Object.assign({}, window.getAssessmentStudentWork(cid, a.id), {
              students_send: 'photos',
              takes_photos: true,
            }),
          ),
        );
      await window.waitForPendingSyncs(15_000);
      return { settings, work, pieces };
    },
    { cid: courseId, sendWork },
  );
  if (!on.settings || !on.settings.ok) throw new Error('student page not turned on: ' + JSON.stringify(on.settings));
  if (!on.work.ok || on.pieces.some(p => !p.ok)) throw new Error('Send Work not turned on: ' + JSON.stringify(on));
  return page.evaluate(
    ({ cid, first }) => ({
      courseId: cid,
      enrollmentId: window.getStudents(cid)[0].id,
      first,
      pieces: Object.fromEntries(window.getAssessments(cid).map(a => [a.title, a.id])),
    }),
    { cid: courseId, first },
  );
}

/** One of the teacher's own reads of a class: list_course_submissions, list_course_feedback, list_course_responses. */
export async function teacherRead(page, rpc, courseId) {
  return page.evaluate(
    async ({ rpc, cid }) => {
      const r = await window._supabase.rpc(rpc, { p_course_id: cid });
      if (r.error) throw new Error(rpc + ': ' + r.error.message);
      return r.data;
    },
    { rpc, cid: courseId },
  );
}

/** The work the class's student has handed in for one piece, as the teacher's app reads it, oldest first. */
export async function handedIn(page, ctx, assessmentId) {
  const work = await teacherRead(page, 'list_course_submissions', ctx.courseId);
  return work.submissions.filter(s => s.enrollment_id === ctx.enrollmentId && s.assessment_id === assessmentId);
}
