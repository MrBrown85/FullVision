// @ts-check
/* Demo Mode's sample recordings (docs/plans/audio-submissions-plan.md, "The seam").
   Priya sent a two-part recording on Plate Tectonics Presentation (sci8a5), which takes
   a recording; Liam pasted a link to his on the same piece. The sound is two short
   made-up clips in assets/sample-audio/ (the Mac's speech voice, never a real person).
   Two of the teacher's comments sit at a moment of Priya's. Called by seed-data.js,
   once per class: it runs after seedDemoStudentWork, and patches that piece's Student
   Work answers for a class seeded before this existed.

   With the recordings flag on, seedDemoWaitingRecordings also adds two pieces that are not graded
   yet, so Demo Mode shows work waiting: Plate Boundaries Explainer (Amara's and Tyler's recordings,
   three parts and two) and The Conscription Crisis (a group of eight, eleven parts, Fatima with none;
   names, parts and lengths as artboards 55 and 57 give them). Each has real submission rows, so every
   "to grade" rule counts them. With the flag off none of it is made. */

export var DEMO_RECORDING_PIECE = 'sci8a5';
export var DEMO_RECORDING_PARTS = [
  // [file, length ms, minutes after the day it was sent]
  [1, 11753, 0],
  [2, 10475, 4],
];

/** @param {any} s */
export function _demoMember(s) {
  var name = (s.firstName || '') + (s.lastName ? ' ' + s.lastName : '');
  var initials = (s.firstName || '?').charAt(0) + (s.lastName ? s.lastName.charAt(0) : '');
  return { id: s.id, name: name, initials: initials };
}

/** @param {string} cid @param {string} aid @param {any} s @param {any[]} parts @param {any} link @param {any[]=} members */
export function _demoRecordingOf(cid, aid, s, parts, link, members) {
  return {
    assessmentId: aid,
    parts: parts,
    members: members || [_demoMember(s)],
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
export function _demoRecordingParts(sid) {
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
export function _demoRecordingSettings(cid) {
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

/** The sample recording, then (flag on) the pieces with recordings waiting. @param {string} cid */
export function seedDemoRecordings(cid) {
  var made = _demoSeedSample(cid);
  if (typeof seedDemoWaitingRecordings === 'function') seedDemoWaitingRecordings(cid);
  return made;
}

/** @param {string} cid */
export function _demoSeedSample(cid) {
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

/* ── Recordings waiting to be graded (flag on only) ─────────────────── */
export var DEMO_REC_SOLO = 'sci8a22';
export var DEMO_REC_GROUP = 'sci8a23';
// Plate Boundaries Explainer: [student, [[sample file, seconds, part name], ...]]; Amara has three parts, Tyler two.
/** @type {any[]} */
export var DEMO_REC_SOLO_ROWS = [
  [
    'Amara',
    [
      [1, 100, 'What Makes a Quake'],
      [2, 130, 'Where Plates Meet'],
      [1, 75, 'Why It Matters'],
    ],
  ],
  [
    'Tyler',
    [
      [2, 150, 'Volcano Chains'],
      [1, 110, 'My Model'],
    ],
  ],
];
// The group of eight (artboards 55 and 57): the eleven parts and who spoke on each, the first speaker recorded it.
// They add to 18:20. Fatima has no part. Ali Hassan is not in Science 8, so Anisa takes his parts.
export var DEMO_REC_GROUP_FIRST = ['Priya', 'Jordan', 'Sam', 'Ines', 'Anisa', 'Noor', 'Mateo', 'Fatima'];
/** @type {any[]} */
export var DEMO_REC_GROUP_PARTS = [
  ['Opening', ['Priya', 'Jordan'], 110],
  ['Mackenzie King', ['Sam'], 125],
  ['Quebec Responds', ['Ines'], 100],
  ['Interview, Part 1', ['Anisa', 'Noor', 'Mateo'], 192],
  ['The 1944 Crisis', ['Jordan'], 118],
  ['My Take', ['Priya'], 80],
  ['Interview, Part 2', ['Noor'], 95],
  ['The Referendum', ['Jordan'], 75],
  ['Reading the Posters', ['Mateo'], 70],
  ['Anger in Quebec', ['Noor'], 75],
  ['What We Learned', ['Anisa'], 60],
];

/** @param {number} n days from today, as YYYY-MM-DD */
export function _demoRecDay(n) {
  return new Date(Date.parse(getTodayStr() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

/** One of the two pieces, not graded and taking work. @param {string} id @param {string} title @param {any} more */
export function _demoWaitingPiece(id, title, more) {
  return Object.assign(
    {
      id: id,
      title: title,
      date: _demoRecDay(-6),
      dateAssigned: _demoRecDay(-6),
      dueDate: _demoRecDay(-2),
      type: 'summative',
      tagIds: ['QAP', 'IP', 'EM', 'CA', 'SC'],
      evidenceType: 'observation',
      coreCompetencyIds: ['COM', 'CRT'],
      rubricId: 'rub_sci8_research',
      categoryId: 'sci8-cat-projects',
      category_id: 'sci8-cat-projects',
      // Older than every other sample piece: a new assessment's form starts on the scoring of the class's newest one.
      created: new Date('2025-10-01').toISOString(),
    },
    more,
  );
}

/** @param {string} cid @param {Record<string, any>} byName */
export function _demoAddWaitingPieces(cid, byName) {
  var list = (getAssessments(cid) || []).slice();
  var has = function (/** @type {string} */ id) {
    return list.some(a => a && a.id === id);
  };
  if (!has(DEMO_REC_SOLO))
    list.push(
      _demoWaitingPiece(DEMO_REC_SOLO, 'Plate Boundaries Explainer', { notes: 'Explain the three boundaries.' }),
    );
  if (!has(DEMO_REC_GROUP)) {
    var ids = DEMO_REC_GROUP_FIRST.map(n => byName[n].id);
    list.push(
      _demoWaitingPiece(DEMO_REC_GROUP, 'The Conscription Crisis', {
        notes: 'One recording for the group.',
        collaboration: 'group',
        groups: [ids],
      }),
    );
  }
  if (list.length !== (getAssessments(cid) || []).length) saveAssessments(cid, list);
}

/** A submission with no pages: the recording is the work. @param {string} aid @param {string} sid @param {string} by */
export function _demoWaitingSubmission(aid, sid, by) {
  var sentAt = _demoRecDay(-3) + 'T' + (aid === DEMO_REC_SOLO ? '17:40' : '19:05') + ':00.000Z';
  return {
    id: 'demo-sub-' + sid + '-' + aid,
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: by,
    on_paper: false,
    is_late: false,
    note: null,
    followed_plan: null,
    created_at: new Date(Date.parse(sentAt) - 120000).toISOString(),
    sent_at: sentAt,
    files: [],
  };
}

/** The pieces' Student Work answers and the sent rows, each added once. @param {string} cid @param {Record<string, any>} byName */
export function _demoAddWaitingWork(cid, byName) {
  if (typeof peekStudentWork !== 'function' || typeof saveDemoStudentWork !== 'function') return;
  var work = JSON.parse(JSON.stringify(peekStudentWork(cid) || { course: { send_work: false }, assessments: [] }));
  work.assessments = work.assessments || [];
  work.submissions = work.submissions || [];
  var ask = function (/** @type {string} */ id, /** @type {any} */ more) {
    if (work.assessments.some((/** @type {any} */ a) => a.id === id)) return;
    work.assessments.push(
      Object.assign(
        { id: id, students_send: 'photos', after_due: 'keep', accept_until: null },
        {
          takes_recording: true,
          recording_minutes_per: 'all',
          takes_link: false,
          self_groups: 'no',
          self_group_max: null,
        },
        more,
      ),
    );
  };
  ask(DEMO_REC_SOLO, { recording_minutes: 3, recording_minutes_per: 'each' });
  ask(DEMO_REC_GROUP, { recording_minutes: 20, group_work: 'group' });
  var rows = DEMO_REC_SOLO_ROWS.map(r => [DEMO_REC_SOLO, byName[r[0]].id, byName[r[0]].id]).concat([
    [DEMO_REC_GROUP, byName.Priya.id, byName.Priya.id],
  ]);
  rows.forEach(function (r) {
    var id = 'demo-sub-' + r[1] + '-' + r[0];
    if (!work.submissions.some((/** @type {any} */ s) => s.id === id))
      work.submissions.push(_demoWaitingSubmission(r[0], r[1], r[2]));
  });
  saveDemoStudentWork(cid, work);
}

/** @param {string} aid @param {any} s @param {any[]} spec [file, seconds, name] @param {string[]} who */
export function _demoWaitingParts(aid, s, spec, who) {
  return spec.map(function (row, i) {
    var ms = row[1] * 1000;
    return {
      id: 'demo-rec-' + aid + '-' + s.id + '-' + (i + 1),
      name: row[2],
      by: s.id,
      speakers: who && who[i] ? who[i] : [s.id],
      ms: ms,
      keep: [[0, ms]],
      peaks: RecordingModel.samplePeaks(i + 3 + s.id.length, Math.round(ms / 400)),
      mime: 'audio/wav',
      at: _demoRecDay(-4) + 'T' + String(8 + i).padStart(2, '0') + ':00:00.000Z',
      state: 'ready',
      sample: row[0],
    };
  });
}

/** The items for the store: two single recordings and the group's. @param {Record<string, any>} byName */
export function _demoWaitingItems(byName) {
  var items = DEMO_REC_SOLO_ROWS.map(function (r) {
    var s = byName[r[0]];
    var rec = _demoRecordingOf('sci8', DEMO_REC_SOLO, s, _demoWaitingParts(DEMO_REC_SOLO, s, r[1], []), null);
    rec.sentAt = _demoRecDay(-3) + 'T17:40:00.000Z';
    return { aid: DEMO_REC_SOLO, sid: s.id, rec: rec, comments: [], transcript: null };
  });
  var spec = DEMO_REC_GROUP_PARTS.map(p => [(p[1].length % 2) + 1, p[2], p[0]]);
  var who = DEMO_REC_GROUP_PARTS.map(p => p[1].map(n => byName[n].id));
  var members = DEMO_REC_GROUP_FIRST.map(n => _demoMember(byName[n]));
  var sender = byName.Priya;
  var parts = _demoWaitingParts(DEMO_REC_GROUP, sender, spec, who).map(function (p, i) {
    return Object.assign(p, { by: who[i][0], id: p.id.replace('-' + sender.id + '-', '-' + who[i][0] + '-') });
  });
  var rec = _demoRecordingOf('sci8', DEMO_REC_GROUP, sender, parts, null, members);
  rec.sentAt = _demoRecDay(-3) + 'T19:05:00.000Z';
  items.push({ aid: DEMO_REC_GROUP, sid: sender.id, rec: rec, comments: [], transcript: null });
  return items;
}

/** Recordings waiting to be graded, only with the recordings flag on, each added once to a class seeded before. @param {string} cid */
export function seedDemoWaitingRecordings(cid) {
  var data = /** @type {any} */ (window).RecordingData;
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('recordings') || !data || cid !== 'sci8') return false;
  if (typeof getStudents !== 'function' || typeof saveAssessments !== 'function' || !COURSES[cid]) return false;
  /** @type {Record<string, any>} */
  var byName = {};
  getStudents(cid).forEach(function (/** @type {any} */ s) {
    byName[s.firstName] = s;
  });
  if (!DEMO_REC_GROUP_FIRST.concat(['Amara', 'Tyler']).every(n => byName[n])) return false;
  _demoAddWaitingPieces(cid, byName);
  _demoAddWaitingWork(cid, byName);
  var have = [];
  try {
    have = JSON.parse(localStorage.getItem('gb-student-recordings-' + cid) || '{}').items || [];
  } catch (e) {
    have = [];
  }
  var fresh = _demoWaitingItems(byName).filter(
    i => !have.some((/** @type {any} */ h) => h.aid === i.aid && h.sid === i.sid),
  );
  if (fresh.length) data._seed(cid, have.concat(fresh));
  return true;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  DEMO_RECORDING_PIECE,
  DEMO_RECORDING_PARTS,
  _demoMember,
  _demoRecordingOf,
  _demoRecordingParts,
  _demoRecordingSettings,
  seedDemoRecordings,
  _demoSeedSample,
  DEMO_REC_SOLO,
  DEMO_REC_GROUP,
  DEMO_REC_SOLO_ROWS,
  DEMO_REC_GROUP_FIRST,
  DEMO_REC_GROUP_PARTS,
  _demoRecDay,
  _demoWaitingPiece,
  _demoAddWaitingPieces,
  _demoWaitingSubmission,
  _demoAddWaitingWork,
  _demoWaitingParts,
  _demoWaitingItems,
  seedDemoWaitingRecordings,
});
