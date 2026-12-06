/**
 * The student's side, as the student page does it: a printed card's code and
 * password to the student-submit function, then whatever route the test
 * needs with the session it gives back. Used by specs that need a student's
 * work to exist before the teacher's write (a quiz try, a group, a recording).
 */

/** The class's student page turned on, so a card works. Resolves the app's answer. */
export async function turnStudentPageOn(page, courseId) {
  const on = await page.evaluate(
    cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
    courseId,
  );
  if (!on || !on.ok) throw new Error('student page not turned on: ' + JSON.stringify(on));
}

/**
 * A card for the student, then card → verify with the card's own password.
 * Resolves { token } for studentAsk.
 */
export async function studentLogin(page, courseId, enrollmentId) {
  const res = await page.evaluate(
    async ({ cid, sid }) => {
      const made = await window.makeStudentCards(cid, [{ enrollment_id: sid, replaces: null }]);
      const card = made && made.data && made.data.results && made.data.results[0];
      if (!card || card.result !== 'made' || !card.code || !card.password) {
        return { ok: false, step: 'card', result: card && card.result };
      }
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
    },
    { cid: courseId, sid: enrollmentId },
  );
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
