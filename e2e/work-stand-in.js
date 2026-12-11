/**
 * A signed-in class with student work in, on a stand-in server: helpers.js `mockAuth` answers the class load, and
 * this adds the work list and Storage. Every fetch of a signed link is counted here, in Node.
 * Used by the specs that count picture requests (work-thumbs-requests, grader-page-requests).
 */
import path from 'path';
import { mockAuth } from './helpers.js';

export const id = n => 'e2e00000-0000-4000-8000-' + String(n).padStart(12, '0');
export const CID = id(1);
export const ALICE = id(11);
export const BOB = id(12);
const SUBJECT = id(40);
const SECTION = id(41);
const TAG = id(51);
const THUMB = path.resolve(__dirname, '../assets/sample-work/cell-lab-cece-1-thumb.jpg');
const PAGE = path.resolve(__dirname, '../assets/sample-work/cell-lab-cece-1.jpg');

const student = (sid, first, last) => ({
  id: sid,
  firstName: first,
  lastName: last,
  preferred: first,
  pronouns: '',
  studentNumber: '',
  email: '',
  dateOfBirth: '',
  designations: [],
  enrolledDate: '',
  attendance: [],
  sortName: last + ' ' + first,
});

const piece = n => ({
  id: id(1000 + n),
  title: 'Piece ' + (n + 1),
  date: '2026-11-03',
  type: 'summative',
  tagIds: [TAG],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: '',
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
});

// One photo from each student for every piece.
const sent = (sid, who, n) => {
  const sub = id(who * 10000 + n);
  const file = id(who * 10000 + 5000 + n);
  const base = [CID, id(1000 + n), sid, sub, file].join('/');
  return {
    id: sub,
    assessment_id: id(1000 + n),
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    is_late: false,
    note: null,
    created_at: '2026-11-05T17:40:00Z',
    sent_at: new Date(Date.UTC(2026, 10, 5, 17, 41) + n * 60000).toISOString(),
    files: [{ id: file, page: 1, path: base + '.jpg', thumb_path: base + '-thumb.jpg', sha256: 'a'.repeat(64) }],
  };
};

// A class of two students with one photo from each for every one of `pieces` pieces.
export function workSeed(pieces) {
  const assessments = Array.from({ length: pieces }, (_, n) => piece(n));
  return {
    cid: CID,
    course: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' },
    students: [student(ALICE, 'Alice', 'Anderson'), student(BOB, 'Bob', 'Baker')],
    assessments,
    learningMap: {
      _flatVersion: 2,
      subjects: [{ id: SUBJECT, name: 'Science 8', color: '#0891b2' }],
      sections: [
        {
          id: SECTION,
          subject: SUBJECT,
          name: 'Questioning and Predicting',
          shortName: 'Questioning',
          color: '#0891b2',
          tags: [{ id: TAG, label: 'Question and Predict', text: '', color: '#0891b2', subject: SUBJECT }],
        },
      ],
    },
    submissions: assessments.flatMap((_, n) => [sent(ALICE, 1, n), sent(BOB, 2, n)]),
  };
}

/* The stand-in server. Answers each signed link after `delay` ms (a number, or a function of the path that
   gives the ms or a promise to wait for) and keeps every fetch: { path, at }. A path ending -thumb.jpg gets a
   thumbnail (150 by 200), any other a whole page (900 by 1,200). */
export async function server(page, seed, delay) {
  const fetched = [];
  // FV_CPU=5 slows the page's CPU five times (docs/testing.md, "Timing"): the counts must not change.
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
  await mockAuth(page);
  await page.addInitScript(seed => {
    const cid = seed.cid;
    if (!localStorage.getItem('gb-courses')) {
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: seed.course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-lastActiveCourse', cid);
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(seed.learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify(seed.students));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify(seed.assessments));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
    }
    const ok = data => Promise.resolve({ data, error: null });
    const client = window._supabase;
    const real = client.rpc;
    const settings = { student_page_enabled: true, return_grades: 'on_return', send_work: true };
    window.__signed = [];
    client.rpc = function (name, params) {
      params = params || {};
      if (name === 'get_class_bundle') {
        return real(name, { p_course_id: params.p_course_id, p_if_version: null }).then(res => {
          if (res.data && res.data.gradebook) Object.assign(res.data.gradebook.course, settings);
          return res;
        });
      }
      if (name === 'list_course_grade_returns') return ok({});
      if (name === 'list_course_submissions_since') {
        return ok({
          bucket: 'student-photos',
          course: { send_work: true, keep_photos_until: 'end_of_year' },
          assessments: seed.assessments.map(a => ({
            id: a.id,
            students_send: 'photos',
            after_due: 'keep',
            accept_until: null,
            group_work: 'each',
            students_see_markup: true,
          })),
          submissions: seed.submissions,
          uploads: [],
        });
      }
      return real(name, params);
    };
    const link = p => 'https://e2e-test.supabase.co/storage/sign/' + p;
    client.storage = {
      from: () => ({
        createSignedUrl: p => {
          window.__signed.push([p]);
          return ok({ signedUrl: link(p) });
        },
        createSignedUrls: paths => {
          window.__signed.push(paths.slice());
          return ok(paths.map(p => ({ path: p, signedUrl: link(p), error: null })));
        },
      }),
    };
  }, seed);
  await page.route('https://e2e-test.supabase.co/storage/sign/**', async route => {
    const file = new URL(route.request().url()).pathname.replace('/storage/sign/', '');
    fetched.push({ path: file, at: Date.now() });
    const wait = typeof delay === 'function' ? delay(file) : delay;
    if (wait) await (typeof wait === 'number' ? new Promise(r => setTimeout(r, wait)) : wait);
    const body = /-thumb\.jpg$/.test(file) ? THUMB : PAGE;
    await route.fulfill({ status: 200, contentType: 'image/jpeg', path: body }).catch(() => {});
  });
  await page.route('https://e2e-test.supabase.co/functions/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
  return fetched;
}
