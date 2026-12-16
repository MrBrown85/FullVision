/* A small server for the server move's browser specs (e2e/offline-student-records.spec.js and
   e2e/two-devices-newer-wins.spec.js). Tests only.

   It lives in the test's own process, so two browser contexts ("two devices") talk to one server, and it outlasts a
   reload. It keeps a class's students, goals, reflections, self-assessments, term ratings and report layout, and
   settles two saves of one thing as migrations/2026121601_newer_change_wins.sql does:

   - a save says how long ago its change was made (p_made_ms_ago); the server takes its own clock less that age as
     the change's time (null or negative: now; over 180 days: 180 days);
   - a goal, a reflection, a self-assessment and a layout are one row each: the save applies unless the row holds a
     newer change (Rule N);
   - a term rating settles group by group (Rule G): a comment does not undo a work-habit tick;
   - a key it has seen gets the first answer again, and an id that is not a uuid is refused, as the database does.

   Everything else the page asks goes to helpers.js mockAuth's server; this one fills the class download's student
   list, profiles, term ratings and layout with what it holds, and answers "not modified" by its own version. Goal
   dates and self-assessments do not move that version, so a spec can show they arrive without it. */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAP = 180 * 86_400_000;
const GROUPS = {
  narrative_html: 'comment',
  approved: 'comment',
  draft_meta: 'comment',
  reporting_basis: 'basis',
  ie_deadline: 'basis',
};

/** @param {{ cid: string, students: Array<Record<string, any>> }} seed the class and the students the server has */
export function makeServer(seed) {
  let seq = 0;
  const newId = () => 'd0000000-0000-4000-8000-' + String((seq += 1)).padStart(12, '0');
  const iso = ms => new Date(ms).toISOString();
  const db = {
    version: 1,
    students: seed.students.map(s => ({
      enrollment_id: s.id,
      student_id: s.personId || s.id,
      first_name: s.firstName,
      last_name: s.lastName,
    })),
    goals: {}, // sid → section → { body, at }
    reflections: {}, // sid → section → { body, confidence, at }
    coreSelf: {}, // sid → term → core → { level, text, goal, at }
    ratings: {}, // sid|term → { row, changed: { group: at } }
    layout: null, // { blocks, preset, at }
    answers: {},
    downloads: [], // how each class download was answered
    calls: [],
    refused: [],
  };
  const changeTime = p =>
    Date.now() - (p.p_made_ms_ago == null || p.p_made_ms_ago < 0 ? 0 : Math.min(p.p_made_ms_ago, CAP));
  const slot = (map, a, b) => ((map[a] = map[a] || {}), (map[a][b] = map[a][b] || {}));

  const writes = {
    create_student_and_enroll(p) {
      const row = {
        enrollment_id: newId(),
        student_id: newId(),
        first_name: p.p_first_name,
        last_name: p.p_last_name || '',
      };
      db.students.push(row);
      db.version += 1;
      return { student_id: row.student_id, enrollment_id: row.enrollment_id };
    },
    upsert_goal(p) {
      const at = changeTime(p);
      const held = (db.goals[p.p_enrollment_id] || {})[p.p_section_id];
      if (!held || at >= held.at) {
        slot(db.goals, p.p_enrollment_id, p.p_section_id);
        db.goals[p.p_enrollment_id][p.p_section_id] = { body: p.p_body, at };
        db.version += 1;
      }
      return p.p_enrollment_id + ':' + p.p_section_id;
    },
    upsert_reflection(p) {
      const at = changeTime(p);
      const held = (db.reflections[p.p_enrollment_id] || {})[p.p_section_id];
      if (!held || at >= held.at) {
        slot(db.reflections, p.p_enrollment_id, p.p_section_id);
        db.reflections[p.p_enrollment_id][p.p_section_id] = { body: p.p_body, confidence: p.p_confidence, at };
        db.version += 1;
      }
      return p.p_enrollment_id + ':' + p.p_section_id;
    },
    // Not in the class download: the class's version does not move.
    upsert_core_self_assessment(p) {
      const at = changeTime(p);
      const term = slot(db.coreSelf, p.p_enrollment_id, p.p_term_key || '');
      if (!term[p.p_core_id] || at >= term[p.p_core_id].at) {
        term[p.p_core_id] = { level: p.p_level, text: p.p_body, goal: p.p_goal, at };
      }
      return null;
    },
    save_report_config(p) {
      const at = changeTime(p);
      if (!db.layout || at >= db.layout.at) {
        db.layout = { blocks: p.p_blocks_config, preset: p.p_preset, at };
        db.version += 1;
      }
      return null;
    },
    save_term_rating(p) {
      const at = changeTime(p);
      const key = p.p_enrollment_id + '|' + p.p_term;
      const held = (db.ratings[key] = db.ratings[key] || {
        row: { enrollment_id: p.p_enrollment_id, term: p.p_term },
        changed: {},
      });
      // Each group against the time it held before this save, so two fields of one group settle together.
      const next = {};
      Object.keys(p.p_payload || {}).forEach(field => {
        const group = GROUPS[field] || field;
        if (held.changed[group] != null && at < held.changed[group]) return;
        held.row[field] = p.p_payload[field];
        next[group] = at;
      });
      Object.assign(held.changed, next);
      held.row.updated_at = iso(Date.now());
      db.version += 1;
      return key;
    },
  };

  /** What a page's request gets: { res } when this server answers it, { bundle } for a class download to fill in,
   *  or {} when it is mockAuth's to answer. */
  function handle(name, p) {
    p = p || {};
    if (name === 'get_class_bundle' && p.p_course_id === seed.cid) {
      if (p.p_if_version != null && Number(p.p_if_version) === db.version) {
        db.downloads.push('not modified');
        return { res: { data: { not_modified: true, version: db.version }, error: null } };
      }
      db.downloads.push('whole');
      return { bundle: bundle() };
    }
    if (name === 'list_course_goal_dates') {
      const out = {};
      Object.keys(db.goals).forEach(sid =>
        Object.keys(db.goals[sid]).forEach(
          sec => db.goals[sid][sec].body && (slot(out, sid, sec), (out[sid][sec] = iso(db.goals[sid][sec].at))),
        ),
      );
      return { res: { data: out, error: null } };
    }
    if (name === 'list_course_core_self_assessments') {
      const out = {};
      Object.keys(db.coreSelf).forEach(sid =>
        Object.keys(db.coreSelf[sid]).forEach(term =>
          Object.keys(db.coreSelf[sid][term]).forEach(core => {
            const e = db.coreSelf[sid][term][core];
            if (e.level == null && !e.text && !e.goal) return; // an emptied row is kept and not listed
            slot(out, sid, term)[core] = { level: e.level, text: e.text || '', goal: e.goal || '', date: iso(e.at) };
          }),
        ),
      );
      return { res: { data: out, error: null } };
    }
    if (!writes[name]) return {};
    db.calls.push({ name, params: p });
    if (p.p_idempotency_key && p.p_idempotency_key in db.answers)
      return { res: { data: db.answers[p.p_idempotency_key], error: null } };
    const bad = ['p_enrollment_id', 'p_section_id', 'p_course_id']
      .map(k => p[k])
      .concat(((p.p_payload || {}).dimensions || []).map(d => d.section_id))
      .filter(id => id != null && !UUID.test(id));
    if (bad.length) {
      db.refused.push(name + ' ' + bad[0]);
      return {
        res: { data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid: "' + bad[0] + '"' } },
      };
    }
    const data = writes[name](p);
    if (p.p_idempotency_key) db.answers[p.p_idempotency_key] = data;
    return { res: { data, error: null } };
  }

  // The parts of the class download this server owns, in the shapes the page's load reads.
  function bundle() {
    const profile = sid => {
      const goals = {};
      const reflections = {};
      Object.keys(db.goals[sid] || {}).forEach(
        sec => db.goals[sid][sec].body && (goals[sec] = db.goals[sid][sec].body),
      );
      Object.keys(db.reflections[sid] || {}).forEach(sec => {
        const r = db.reflections[sid][sec];
        if (r.body) reflections[sec] = { text: r.body, confidence: r.confidence, date: iso(r.at) };
      });
      return { goals, reflections };
    };
    return {
      version: db.version,
      students: db.students,
      profiles: Object.fromEntries(db.students.map(s => [s.enrollment_id, profile(s.enrollment_id)])),
      term_ratings: Object.values(db.ratings).map(r => r.row),
      report_config: db.layout ? { blocks_config: db.layout.blocks, preset: db.layout.preset } : null,
    };
  }

  return { db, handle, sent: name => db.calls.filter(c => c.name === name).map(c => c.params) };
}

/** Puts the server behind a page's Supabase client. Call it after mockAuth: it wraps the client mockAuth made.
 *  While localStorage has 'e2e-server-down' (or the browser is offline) nothing reaches the server. */
export async function serveTo(page, server) {
  // FV_SLOW=4 runs the page with the CPU slowed four times (Chromium), as GitHub's runners are.
  if (process.env.FV_SLOW) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  await page.exposeFunction('__e2eNewerWins', (name, params) => server.handle(name, params));
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    const down = () => localStorage.getItem('e2e-server-down') === '1' || !navigator.onLine;
    window._supabase.rpc = async function (name, params) {
      if (down()) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
      const mine = await window.__e2eNewerWins(name, params || {});
      if (mine.res) return mine.res;
      if (!mine.bundle) return ask(name, params);
      // The class download: mockAuth's, whole, with this server's students and their records in it.
      const res = await ask(name, Object.assign({}, params, { p_if_version: null }));
      const data = res && res.data;
      if (!data || !data.gradebook) return res;
      const b = mine.bundle;
      const like = data.gradebook.students[0] || {};
      const known = id => data.gradebook.students.find(s => s.enrollment_id === id);
      data.gradebook.students = b.students.map((s, i) =>
        Object.assign({}, like, { student_number: '', preferred_name: '', email: '' }, known(s.enrollment_id), s, {
          roster_position: i + 1,
        }),
      );
      data.profiles = data.gradebook.students.map((s, i) => ({
        student: {
          id: s.student_id,
          first_name: s.first_name,
          last_name: s.last_name,
          preferred_name: s.preferred_name || '',
        },
        enrollment: { id: s.enrollment_id, roster_position: i + 1, designations: [] },
        goals: b.profiles[s.enrollment_id].goals,
        reflections: b.profiles[s.enrollment_id].reflections,
        section_overrides: {},
        is_flagged: false,
        recent_observations: [],
        notes: [],
      }));
      data.term_ratings = b.term_ratings;
      data.report_config = b.report_config;
      data.version = b.version;
      // Step 2's server (e2e/step-2-server.js) also keeps each piece's dates, so a date moved on one device reaches the
      // other, and can turn the class's student page on (a class with quizzes has it on).
      if (b.pieces) data.gradebook.assessments.forEach(a => Object.assign(a, b.pieces[a.id] || {}));
      if (b.course) Object.assign(data.gradebook.course, b.course);
      return res;
    };
  });
}

/** A class with real ids, seeded once on a device: the server's students and a two-competency learning map. */
export const CLASS = {
  cid: 'c1a55e00-0000-4000-8000-0000005e17e1',
  students: [
    {
      id: 'e0000000-0000-4000-8000-000000000101',
      personId: 'e0000000-0000-4000-8000-000000000201',
      firstName: 'Maya',
      lastName: 'Okafor',
    },
    {
      id: 'e0000000-0000-4000-8000-000000000102',
      personId: 'e0000000-0000-4000-8000-000000000202',
      firstName: 'Noor',
      lastName: 'Haddad',
    },
  ],
  sections: ['e0000000-0000-4000-8000-000000000701', 'e0000000-0000-4000-8000-000000000702'],
};
export async function seedClass(page) {
  await page.addInitScript(c => {
    if (localStorage.getItem('e2e-newer-wins-seeded')) return;
    localStorage.setItem('e2e-newer-wins-seeded', '1');
    const SUBJECT = 'e0000000-0000-4000-8000-000000000601';
    const section = (id, name) => ({
      id,
      subject: SUBJECT,
      name,
      shortName: name,
      color: '#0891b2',
      tags: [
        {
          id: id.replace(/7(\d\d)$/, '8$1'),
          label: name,
          text: '',
          color: '#0891b2',
          subject: SUBJECT,
          name,
          shortName: name,
          i_can_statements: [],
        },
      ],
    });
    localStorage.setItem(
      'gb-courses',
      JSON.stringify({
        [c.cid]: { id: c.cid, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' },
      }),
    );
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: c.cid }));
    localStorage.setItem(
      'gb-learningMaps-' + c.cid,
      JSON.stringify({
        _flatVersion: 2,
        subjects: [{ id: SUBJECT, name: 'Science 8', color: '#0891b2' }],
        sections: [
          section(c.sections[0], 'Questioning and Predicting'),
          section(c.sections[1], 'Planning and Conducting'),
        ],
      }),
    );
    localStorage.setItem(
      'gb-students-' + c.cid,
      JSON.stringify(
        c.students.map(s =>
          Object.assign({ preferred: s.firstName, designations: [], sortName: s.lastName + ' ' + s.firstName }, s),
        ),
      ),
    );
    localStorage.setItem('gb-assessments-' + c.cid, JSON.stringify([]));
  }, CLASS);
}

/** The network goes for one device: the server's switch first, then the browser, and the page has heard. */
export async function goOffline(page, context) {
  await expect_quiet(page);
  await page.evaluate(() => localStorage.setItem('e2e-server-down', '1'));
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
}
export async function goOnline(page, context) {
  await page.evaluate(() => localStorage.removeItem('e2e-server-down'));
  await context.setOffline(false);
}
// The class's once-a-day opened note goes out after its load: sent first, so a count of what waits is the test's own.
async function expect_quiet(page) {
  await page.waitForFunction(
    () => !!localStorage.getItem('gb-class-opened') && window.v2Queue.stats().queued === 0,
    null,
    {
      timeout: 15_000,
    },
  );
}
