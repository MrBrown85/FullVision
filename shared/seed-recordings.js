// @ts-check
/* Demo Mode's sample recordings (docs/plans/audio-submissions-plan.md, "The seam").
   Priya sent a two-part recording on Plate Tectonics Presentation (sci8a5), which takes
   a recording; Liam pasted a link to his on the same piece. The sound is two short
   made-up clips in assets/sample-audio/ (the Mac's speech voice, never a real person).
   Two of the teacher's comments sit at a moment of Priya's. Called by seed-data.js,
   once per class: it runs after seedDemoStudentWork, and patches that piece's Student
   Work answers for a class seeded before this existed. Nothing else is touched. */

var DEMO_RECORDING_PIECE = 'sci8a5';
var DEMO_RECORDING_PARTS = [
  // [file, length ms, minutes after the day it was sent]
  [1, 11753, 0],
  [2, 10475, 4],
];

/** @param {string} cid @param {string} aid @param {any} s @param {any[]} parts @param {any} link */
function _demoRecordingOf(cid, aid, s, parts, link) {
  var name = (s.firstName || '') + (s.lastName ? ' ' + s.lastName : '');
  var initials = (s.firstName || '?').charAt(0) + (s.lastName ? s.lastName.charAt(0) : '');
  return {
    assessmentId: aid,
    parts: parts,
    members: [{ id: s.id, name: name, initials: initials }],
    me: s.id,
    status: 'sent',
    sentAt: '2026-12-03T22:10:00.000Z',
    sentBy: s.id,
    link: link,
    transcript: null,
    targetMs: null,
    targetPer: 'all',
    canUnsend: false,
    lastDevice: parts.length ? 'computer' : null,
  };
}

/** @param {string} sid */
function _demoRecordingParts(sid) {
  return DEMO_RECORDING_PARTS.map(function (row, i) {
    var ms = row[1];
    return {
      id: 'demo-rec-' + sid + '-' + (i + 1),
      name: i ? 'The Boundaries' : 'What Plates Are',
      by: sid,
      speakers: [sid],
      ms: ms,
      keep: [[0, ms]],
      peaks: RecordingModel.samplePeaks(i + 7, Math.round(ms / 400)),
      mime: 'audio/wav',
      at: '2026-12-03T22:0' + row[2] + ':00.000Z',
      state: 'ready',
      sample: row[0],
    };
  });
}

/** The piece takes a recording: its Student Work answers, patched only when they lack it. @param {string} cid */
function _demoRecordingSettings(cid) {
  if (typeof peekStudentWork !== 'function' || typeof saveDemoStudentWork !== 'function') return;
  var stored = JSON.parse(
    JSON.stringify(peekStudentWork(cid) || { course: { send_work: false }, assessments: [], submissions: [] }),
  );
  var own = (stored.assessments || []).filter(function (/** @type {any} */ a) {
    return a.id === DEMO_RECORDING_PIECE;
  })[0];
  if (own && own.takes_recording === true) return;
  if (!own) stored.assessments.push((own = { id: DEMO_RECORDING_PIECE, after_due: 'keep', accept_until: null }));
  Object.assign(own, {
    students_send: 'photos',
    takes_recording: true,
    recording_minutes: 2,
    recording_minutes_per: 'all',
    takes_link: true,
    self_groups: 'no',
    self_group_max: null,
  });
  saveDemoStudentWork(cid, stored);
}

/** @param {string} cid */
function seedDemoRecordings(cid) {
  var data = /** @type {any} */ (window).RecordingData;
  if (!data || !cid || typeof getStudents !== 'function' || !COURSES[cid]) return false;
  if (typeof getAssessments !== 'function' || !(getAssessments(cid) || []).some(a => a.id === DEMO_RECORDING_PIECE))
    return false;
  _demoRecordingSettings(cid);
  if (data._has(cid)) return false;
  var roster = {};
  getStudents(cid).forEach(function (/** @type {any} */ s) {
    /** @type {any} */ (roster)[s.id] = s;
  });
  var priya = /** @type {any} */ (roster).st9;
  var liam = /** @type {any} */ (roster).st4;
  if (!priya || !liam) return false;
  var a = DEMO_RECORDING_PIECE;
  var comments = [
    {
      id: 'demo-rc-1',
      at: 6000,
      crit: 'crit_sci8_res_present',
      text: 'You explain this clearly. Slow down a little here.',
    },
    {
      id: 'demo-rc-2',
      at: 15000,
      crit: 'crit_sci8_res_analysis',
      text: 'Good use of your model to show why the rock slips.',
    },
  ];
  var link = { url: 'https://example.org/liam-plate-model', at: '2026-12-03T21:30:00.000Z' };
  data._seed(cid, [
    {
      aid: a,
      sid: 'st9',
      rec: _demoRecordingOf(cid, a, priya, _demoRecordingParts('st9'), null),
      comments: comments,
      transcript: null,
    },
    { aid: a, sid: 'st4', rec: _demoRecordingOf(cid, a, liam, [], link), comments: [], transcript: null },
  ]);
  return true;
}
