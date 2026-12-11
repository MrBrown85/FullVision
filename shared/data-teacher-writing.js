// @ts-check
/* data-teacher-writing.js — a teacher hands in writing for a student (docs/plans/word-files-plan.md, slice 2).

   Add Work with a Word file: shared/add-work-files.js turns the file into Write Your Work writing in the browser
   (shared/word-writing.js), and this records it as the student's work, as addStudentWorkPages records pages
   (shared/data-student-work.js, "Work a teacher adds"). Nothing about the Word file is kept or sent: only the
   writing, the JSON the student page makes.

   addStudentWorkWriting(cid, sid, aid, doc, opts)   opts.mode 'new' (the default: nothing is in yet) or 'add'
     (the writing joins the work that is in). → Promise of { result: 'sent', submission } or, as Add Work's
     other answers, 'already_sent' (with submission), 'nothing_sent', 'on_paper', 'has_writing', 'not_found',
     'invalid', 'offline', 'store_failed', 'not_available'. Never rejects.

   Demo Mode keeps the writing whole on the submission (writing: { chars, start, body }), as the sample class's
   writing is kept (shared/seed-data.js). A signed-in class calls add_student_writing
   (migrations/2026113001_teacher_adds_writing.sql) at once, with its own idempotency key, and takes the
   submission it answers into the class's list; it is not queued, so offline it answers 'offline' and nothing is
   kept. One write at a time per class, with the photos' (_teacherWorkQueued). */

/** The writing as a submission carries it: its length in characters and its first 280 of plain text.
    @param {any} doc */
export function _teacherWritingSummary(doc) {
  var M = /** @type {any} */ (window).WritingModel;
  var plain = M.plainText(doc);
  return { chars: M.cpLength(plain), start: Array.from(plain).slice(0, 280).join('') };
}

/** @param {any} doc */
export function _teacherWritingOk(doc) {
  var w = /** @type {any} */ (window);
  return !!(
    w.WritingRule &&
    w.WritingModel &&
    doc &&
    !w.WritingRule.validate(doc) &&
    w.WritingModel.charCount(doc) > 0
  );
}

/** Demo Mode: the answers the server gives, from what the class holds. */
export function _demoTeacherWriting(
  /** @type {string} */ cid,
  /** @type {string} */ sid,
  /** @type {string} */ aid,
  /** @type {any} */ doc,
  /** @type {string} */ mode,
) {
  var draft = _studentWorkDraft(cid);
  var sent = _teacherWorkSent(draft, sid, aid);
  if (mode === 'new' && sent) return { result: 'already_sent', submission: getStudentSubmission(cid, sid, aid) };
  if (mode === 'add' && !sent) return { result: 'nothing_sent' };
  if (mode === 'add' && sent.on_paper) return { result: 'on_paper', submission: getStudentSubmission(cid, sid, aid) };
  if (mode === 'add' && sent.writing && sent.writing.chars > 0) {
    return { result: 'has_writing', submission: getStudentSubmission(cid, sid, aid) };
  }
  var stamp = new Date().toISOString();
  var writing = Object.assign(_teacherWritingSummary(doc), { body: doc });
  if (mode === 'add') {
    sent.writing = writing;
    sent.updated_at = stamp;
    sent.demo_added = true; // shown with the student page off, as Add as More Pages' work is
  } else {
    draft.submissions.push({
      id: _teacherWorkId(),
      assessment_id: aid,
      enrollment_id: sid,
      version: 1,
      state: 'sent',
      sent_by: 'teacher',
      on_paper: false,
      is_late: false,
      note: null,
      followed_plan: null,
      created_at: stamp,
      sent_at: stamp,
      files: [],
      writing: writing,
      demo_added: true,
    });
  }
  _studentWorkWrite(cid, draft);
  return { result: 'sent', submission: getStudentSubmission(cid, sid, aid) };
}

/** A signed-in class: add_student_writing, at once. */
export function _serverTeacherWriting(
  /** @type {string} */ cid,
  /** @type {string} */ sid,
  /** @type {string} */ aid,
  /** @type {any} */ doc,
  /** @type {string} */ mode,
) {
  var sent = getStudentSubmission(cid, sid, aid);
  if (mode === 'new' && sent) return Promise.resolve({ result: 'already_sent', submission: sent });
  if (mode === 'add' && !sent) return Promise.resolve({ result: 'nothing_sent' });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve({ result: 'offline' });
  return Promise.resolve(
    _callRpcWithAuthGuard(
      'add_student_writing',
      { p_assessment_id: aid, p_enrollment_id: sid, p_body: doc, p_mode: mode, p_idempotency_key: _newEntryId() },
      { suppressSessionExpiredModal: true },
    ),
  ).then(
    function (/** @type {any} */ res) {
      if (!res || res.error) {
        var code = String((res && res.error && res.error.code) || '');
        if (code === 'P0002') return { result: 'not_found' };
        if (code === '22023') return { result: 'invalid' };
        return { result: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'store_failed' };
      }
      var data = _rpcObject(res.data) || {};
      if (data.submission) _workServerTake(cid, data.submission);
      if (data.result === 'sent') _invalidateAndRerender();
      return {
        result: String(data.result || 'store_failed'),
        submission: data.submission ? getStudentSubmission(cid, sid, aid) : undefined,
      };
    },
    function () {
      return { result: 'store_failed' };
    },
  );
}

/** @param {string} cid @param {string} sid @param {string} aid @param {any} doc @param {{mode?: string}} [opts] */
export function addStudentWorkWriting(cid, sid, aid, doc, opts) {
  var mode = opts && opts.mode === 'add' ? 'add' : 'new';
  var server = _workOnServer(cid);
  if (!server && (!cid || !_isDemoSession())) return Promise.resolve({ result: 'not_available' });
  if (!_teacherWritingOk(doc)) return Promise.resolve({ result: 'invalid' });
  return _teacherWorkQueued(cid, function () {
    if (!_teacherWorkInClass(cid, sid, aid)) return { result: 'not_found' };
    return server ? _serverTeacherWriting(cid, sid, aid, doc, mode) : _demoTeacherWriting(cid, sid, aid, doc, mode);
  });
}

/* ── The Word file itself, kept for the teacher (Colin, Dec 1 2026) ──────────────────────────────────────────
   keepStudentWorkOriginal(cid, sub, file)   after the writing is in: the .docx kept with its submission. Signed
     in, through the student-submit edge function (teacher-original-start, the file to its one-time link,
     teacher-original-finish), which checks the bytes are a Word document before it is kept (migrations/
     2026113001_word_files.sql). Demo Mode keeps it in this tab's memory. → Promise of { result: 'kept' } or
     { result: 'failed' }; never rejects, and says nothing on screen (the writing is in either way).
   studentWorkOriginal(sub, got)   { bytes } when a submission has a kept original: Demo Mode's, or what the
     grader's reader said (got.original from get_submission_writing's original_bytes); else null.
   studentWorkOriginalLink(cid, sub)   → Promise of { url, name } that downloads it, or null. Signed in, a
     60-second link the edge function makes (teacher-original-link), served as a download, never shown. */
export var _demoOriginals = {}; // submission id → { blob, name }, Demo Mode only, gone with the tab
export var _DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** One call to the student-submit edge function as the signed-in teacher. → Promise of its answer, or null. */
export function _teacherEdge(/** @type {string} */ route, /** @type {any} */ body) {
  var sb = typeof getSupabase === 'function' ? getSupabase() : null;
  var w = /** @type {any} */ (window);
  var base = ((w.__ENV && w.__ENV.SUPABASE_URL) || '').replace(/\/$/, '');
  if (!sb || !sb.auth || !base || typeof fetch !== 'function') return Promise.resolve(null);
  return Promise.resolve(sb.auth.getSession())
    .then(function (/** @type {any} */ r) {
      var token = r && r.data && r.data.session && r.data.session.access_token;
      if (!token) return null;
      return fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ route: route, access_token: token }, body)),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      }).then(function (/** @type {any} */ res) {
        return res.json();
      });
    })
    .then(null, function () {
      return null;
    });
}

/** @param {string} cid @param {string} sub @param {any} file */
export function keepStudentWorkOriginal(cid, sub, file) {
  if (!file || !sub) return Promise.resolve({ result: 'failed' });
  if (!_workOnServer(cid)) {
    if (!_isDemoSession()) return Promise.resolve({ result: 'failed' });
    _demoOriginals[sub] = { blob: file, name: String(file.name || 'Writing.docx') };
    return Promise.resolve({ result: 'kept' });
  }
  return _teacherEdge('teacher-original-start', { submission_id: sub, bytes: file.size })
    .then(function (/** @type {any} */ r) {
      if (!r || r.ok !== true || typeof r.upload_url !== 'string' || !/^https:\/\//.test(r.upload_url)) return null;
      return fetch(r.upload_url, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': _DOCX_TYPE },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      }).then(function (/** @type {any} */ res) {
        return res.ok ? _teacherEdge('teacher-original-finish', { submission_id: sub }) : null;
      });
    })
    .then(
      function (/** @type {any} */ r) {
        return { result: r && r.ok === true ? 'kept' : 'failed' };
      },
      function () {
        return { result: 'failed' };
      },
    );
}

/** @param {any} sub @param {any} got */
export function studentWorkOriginal(sub, got) {
  var id = sub && String(sub.id);
  if (id && _demoOriginals[id]) return { bytes: _demoOriginals[id].blob.size };
  return got && got.original > 0 ? { bytes: got.original } : null;
}

/** @param {string} cid @param {any} sub */
export function studentWorkOriginalLink(cid, sub) {
  var id = sub && String(sub.id);
  var demo = id ? _demoOriginals[id] : null;
  if (demo) return Promise.resolve({ url: URL.createObjectURL(demo.blob), name: demo.name, local: true });
  if (!_workOnServer(cid)) return Promise.resolve(null);
  return _teacherEdge('teacher-original-link', { submission_id: id }).then(function (/** @type {any} */ r) {
    return r && r.ok === true && typeof r.url === 'string' && /^https:\/\//.test(r.url)
      ? { url: r.url, name: String(r.name || 'Writing.docx') }
      : null;
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _teacherWritingSummary,
  _teacherWritingOk,
  _demoTeacherWriting,
  _serverTeacherWriting,
  addStudentWorkWriting,
  _demoOriginals,
  _DOCX_TYPE,
  _teacherEdge,
  keepStudentWorkOriginal,
  studentWorkOriginal,
  studentWorkOriginalLink,
});
