// @ts-check
/* Demo Mode's sample kept file (docs/plans/word-files-plan.md, "Keep .pages and .doc"; shared/kept-file.js).
   Behind the build flag keepFile: one student in the sample class handed in an older Word file (.doc) as it is,
   on the KMT & States of Matter Lab (sci8a4), with no pages and no writing. The teacher downloads it from the
   grader; the file is assets/sample-files/home-front-letter.doc, written by the Mac's own text converter (no real
   person's work). Called by seed-data.js, once per class: it runs after seedDemoStudentWork, and adds the one
   submission to that class's Student Work answers when they lack it. Nothing else is touched. */

export var DEMO_KEPT_PIECE = 'sci8a4';
export var DEMO_KEPT_STUDENT = 'st12';

export const KeptFileDemo = {
  /** The download's name, as the edge function names one: "<piece> - <student>.doc". @param {string} cid @param {string} id */
  nameOf: function (cid, id) {
    if (id !== 'demo-sub-' + DEMO_KEPT_STUDENT + '-kept') return '';
    var a = (typeof getAssessments === 'function' ? getAssessments(cid) || [] : []).filter(
      function (/** @type {any} */ x) {
        return x.id === DEMO_KEPT_PIECE;
      },
    )[0];
    var s = (typeof getStudents === 'function' ? getStudents(cid) || [] : []).filter(function (/** @type {any} */ x) {
      return x.id === DEMO_KEPT_STUDENT;
    })[0];
    var who = s ? [s.firstName, s.lastName].filter(Boolean).join(' ') : '';
    return [(a && a.title) || 'Handed In', who].filter(Boolean).join(' - ') + '.doc';
  },
};

/** @param {string} cid */
export function seedDemoKeptFile(cid) {
  var flags = /** @type {any} */ (window).BuildFlags;
  if (!flags || !flags.on('keepFile') || !cid || typeof peekStudentWork !== 'function') return false;
  if (typeof saveDemoStudentWork !== 'function' || typeof getStudents !== 'function') return false;
  if (
    !getStudents(cid).some(function (/** @type {any} */ s) {
      return s.id === DEMO_KEPT_STUDENT;
    })
  )
    return false;
  var stored = peekStudentWork(cid);
  if (!stored || !Array.isArray(stored.submissions)) return false;
  var id = 'demo-sub-' + DEMO_KEPT_STUDENT + '-kept';
  if (
    stored.submissions.some(function (/** @type {any} */ s) {
      return s.id === id || (s.assessment_id === DEMO_KEPT_PIECE && s.enrollment_id === DEMO_KEPT_STUDENT);
    })
  )
    return false;
  var next = JSON.parse(JSON.stringify(stored));
  var at = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  next.submissions.push({
    id: id,
    assessment_id: DEMO_KEPT_PIECE,
    enrollment_id: DEMO_KEPT_STUDENT,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    is_late: false,
    note: null,
    followed_plan: null,
    created_at: at,
    sent_at: at,
    files: [],
    writing: null,
    kept: { kind: 'doc', bytes: 19456 },
  });
  return saveDemoStudentWork(cid, next);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { DEMO_KEPT_PIECE, DEMO_KEPT_STUDENT, seedDemoKeptFile, KeptFileDemo });
