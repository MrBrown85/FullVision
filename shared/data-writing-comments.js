// @ts-check
/* data-writing-comments.js — the teacher's comments pinned to passages of a student's writing (Write Your Work,
   W6; docs/plans/student-writing-plan.md, "The teacher: reading and commenting in the grader"). Behind the build
   flag studentWriting with the screens that use it.

   A submission's writing has one list of comments, kept as Mark Up keeps a page's marks (shared/data-markup.js):
   - the teacher's working list (`comments`, with `rev`), which every save replaces whole and which is never shown
     to a student;
   - the list the student was last given (`given`, with `given_rev`). In a class that holds grades (its student
     page on and When I Return Them) it is set only by a Return (returnWork); in any other class at each save.
   A comment is { id, start, end, text }: start and end are code-point offsets into the writing's plain text
   (WritingModel.plainText), so it stays on its words at any width or zoom; text is 1 to 1000 characters, trimmed;
   at most 300, sorted by start (WritingRule.checkComments, the database's _writing_comment_list).

   Signed in, the lists are the server's: get_submission_writing gives the working list, its rev and whether it is
   waiting to be given (shared/writing-work.js reads it), and save_writing_comments saves through the outbox with
   an idempotency key and the rev the screen last read; Return (return_work) gives them with the marks
   (migrations/2026112702_student_writing.sql). Demo Mode keeps them in localStorage under
   gb-student-writing-<cid>, by submission id, kept out of class backups as the photos and marks are. */

/** @typedef {{ id?: string | number, assessment_id?: string, enrollment_id?: string, [key: string]: unknown }} WritingCommentSub */
/** @typedef {{ comments?: unknown[], rev?: number, given?: unknown[] | null, given_rev?: number | null, waiting?: boolean, saved_at?: string }} WritingKept */
/** @typedef {{ comments: unknown[], rev: number, waiting: boolean }} WritingLiveRow */
export var _WRITING_SAVE_WAIT_MS = 1500; // a signed-in save answered as queued after this long
/** @type {Record<string, { raw: string | null, value: Record<string, WritingKept> }>} */
export var _writingStore = {}; // cid → { raw, value }: Demo Mode's stored comments as last read
/** @type {Record<string, WritingLiveRow>} */
export var _writingLive = {}; // submission id → { comments, rev, waiting } as the server last gave them

/** @param {string} cid */
export function _writingStored(cid) {
  if (!cid || !_isDemoSession()) return {};
  /** @type {string | null} */
  var raw = null;
  try {
    raw = localStorage.getItem('gb-student-writing-' + cid);
  } catch (e) {
    raw = null;
  }
  var held = _writingStore[cid];
  if (!held || held.raw !== raw) {
    /** @type {Record<string, WritingKept> | null} */
    var value = null;
    try {
      value = raw == null ? null : JSON.parse(raw);
    } catch (e) {
      value = null;
    }
    held = _writingStore[cid] = {
      raw: raw,
      value: _plainObject(value) ? /** @type {Record<string, WritingKept>} */ (value) : {},
    };
  }
  return held.value;
}

/**
 * @param {string} cid
 * @param {Record<string, WritingKept>} value
 */
export function _writingWrite(cid, value) {
  var raw = JSON.stringify(value);
  _safeLSSet('gb-student-writing-' + cid, raw);
  _writingStore[cid] = { raw: raw, value: value };
}

/* One submission's comments as the screens read them: { comments, rev, given, given_rev, waiting }. */
/** @param {WritingKept | null | undefined} kept */
export function _writingRow(kept) {
  var k = kept || {};
  var rev = k.rev || 0;
  var comments = Array.isArray(k.comments) ? k.comments : [];
  var given = Array.isArray(k.given) ? k.given : null;
  return {
    comments: _studentWorkCopy(comments),
    rev: rev,
    given: given ? _studentWorkCopy(given) : null,
    given_rev: k.given_rev == null ? null : k.given_rev,
    // As get_submission_writing says it: a list not yet given that holds a comment, or empties a given one.
    waiting:
      typeof k.waiting === 'boolean' ? k.waiting : rev > 0 && k.given_rev !== rev && (comments.length > 0 || !!given),
  };
}

/* The working comments on a submission's writing: a Promise of the row above, or null when the writing cannot be
   read. Signed in, from get_submission_writing (WritingWork.load). */
/**
 * @param {string} cid
 * @param {WritingCommentSub} sub
 */
export function getWritingComments(cid, sub) {
  if (!sub || !sub.id) return Promise.resolve(null);
  if (_isDemoSession()) return Promise.resolve(_writingRow(_writingStored(cid)[String(sub.id)]));
  return WritingWork.load(cid, sub).then(function (got) {
    if (!got) return null;
    var held = _writingLive[String(sub.id)];
    return _writingRow(held || { comments: got.comments, rev: got.rev, waiting: got.waiting });
  });
}

/* The comments the screen holds now, without waiting: Demo Mode's, or the server's last answer. */
/**
 * @param {string} cid
 * @param {string | number | null | undefined} subId
 */
export function peekWritingComments(cid, subId) {
  if (_isDemoSession()) return _writingRow(_writingStored(cid)[String(subId)]);
  var held = _writingLive[String(subId)];
  return held ? _writingRow(held) : null;
}

/* Save the whole list (save_writing_comments). `list` is [{ id, start, end, text }]; `baseRev` the rev the screen
   last read; `key` an idempotency key made once per save and sent again on a retry; `chars` the writing's length.
   A Promise, never rejected, of:
     { result: 'saved', rev, given }      given: the student already has them (a class that does not hold grades);
     { result: 'changed', rev, comments } another save came first; nothing written;
     { result: 'invalid' }                a list the rule refuses, or no key;
     { result: 'failed' }                 signed in: the save could not be queued, or the server refused it. */
/**
 * @param {string} cid
 * @param {WritingCommentSub} sub
 * @param {unknown[]} list
 * @param {number | null | undefined} baseRev
 * @param {string} key
 * @param {number} chars
 */
export function saveWritingComments(cid, sub, list, baseRev, key, chars) {
  var checked = WritingRule.checkComments(list, chars);
  if (!cid || !sub || !sub.id || checked.error || !_idemKeyOk(key)) return Promise.resolve({ result: 'invalid' });
  if (!_isDemoSession()) return _saveWritingCommentsLive(cid, sub, checked.list, baseRev, key);
  var store = _studentWorkCopy(_writingStored(cid));
  var idem = (store.$idem = _plainObject(store.$idem) ? store.$idem : {});
  if (idem[key]) return Promise.resolve(_studentWorkCopy(idem[key]));
  var id = String(sub.id);
  var kept = store[id] || {};
  var rev = kept.rev || 0;
  if (baseRev !== rev)
    return Promise.resolve({ result: 'changed', rev: rev, comments: _studentWorkCopy(kept.comments || []) });
  var next = Object.assign({}, kept, { rev: rev + 1, comments: checked.list, saved_at: new Date().toISOString() });
  // Not held: the student has them at once, as a grade saved is returned.
  if (!_markupHeld(cid)) {
    next.given = _studentWorkCopy(checked.list);
    next.given_rev = next.rev;
  }
  store[id] = next;
  var answer = { result: 'saved', rev: next.rev, given: next.given_rev === next.rev };
  idem[key] = answer;
  var keys = Object.keys(idem);
  if (keys.length > 200) delete idem[keys[0]];
  _writingWrite(cid, store);
  return Promise.resolve(answer);
}

/**
 * @param {string} cid
 * @param {WritingCommentSub} sub
 * @param {unknown[] | undefined} list
 * @param {number | null | undefined} baseRev
 * @param {string} key
 */
export function _saveWritingCommentsLive(cid, sub, list, baseRev, key) {
  var id = String(sub.id);
  if (!_isUuid(id) || !_isUuid(sub.assessment_id) || !_isUuid(sub.enrollment_id)) {
    return Promise.resolve({ result: 'failed' });
  }
  var sent = _writeRpc(
    'save_writing_comments',
    {
      p_submission_id: id,
      p_comments: _studentWorkCopy(list),
      p_base_rev: baseRev == null ? null : baseRev,
      p_idempotency_key: _isUuid(key) ? key : _newEntryId(),
    },
    { key: 'cell:' + sub.enrollment_id + ':' + sub.assessment_id },
  );
  if (sent && sent.refused) return Promise.resolve({ result: 'failed' });
  _trackPendingSync(Promise.resolve(sent));
  var before = baseRev == null ? (_writingLive[id] || {}).rev || 0 : baseRev;
  // Shown at once, as the queued save will make it: the screen and To Return read this until the answer comes.
  _writingLive[id] = { comments: _studentWorkCopy(list), rev: before + 1, waiting: _markupHeld(cid) };
  var late = new Promise(function (resolve) {
    setTimeout(resolve, _WRITING_SAVE_WAIT_MS, null);
  });
  return Promise.race([Promise.resolve(sent), late]).then(function (res) {
    if (!res) return { result: 'saved', rev: before + 1, given: !_markupHeld(cid) };
    var data = res.error ? null : _rpcObject(res.data);
    if (data && data.result === 'saved') {
      var given = data.given_rev != null && data.given_rev === data.rev;
      _writingLive[id] = { comments: _studentWorkCopy(list), rev: data.rev, waiting: !given };
      return { result: 'saved', rev: data.rev, given: given };
    }
    if (data && data.result === 'changed') {
      var theirs = Array.isArray(data.comments) ? data.comments : [];
      _writingLive[id] = { comments: _studentWorkCopy(theirs), rev: data.rev || 0, waiting: false };
      return { result: 'changed', rev: data.rev || 0, comments: _studentWorkCopy(theirs) };
    }
    return { result: 'failed' };
  });
}

/* Whether one of the student's submissions of `aid` has comments not yet given: what To Return counts beside
   drafts and marks (studentMarkupWaiting). Signed in, the lists the grader has read. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function writingCommentsWaiting(cid, sid, aid) {
  return _workSentIn(cid, 'pair', aid, sid).some(function (/** @type {WritingCommentSub} */ s) {
    var row = _isDemoSession() ? _writingRow(_writingStored(cid)[String(s.id)]) : _writingLive[String(s.id)];
    return !!(row && row.waiting);
  });
}

/* Whether the student's own work on `aid` (one submission, when named) has a comment pinned to its writing: the
   server's _grading_started counts it as a mark (no Unsend or Replace after it). */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} [submissionId]
 */
export function writingCommented(cid, sid, aid, submissionId) {
  return _workSentIn(cid, 'pair', aid, sid).some(function (/** @type {WritingCommentSub} */ s) {
    if (submissionId && s.id !== submissionId) return false;
    var row = peekWritingComments(cid, s.id);
    return !!(row && row.comments.length);
  });
}

/* Return in Demo Mode (returnWork): each listed student's waiting comments on `aid` are given. Answers `out` with
   comments_given (submissions). Signed in, return_work gives them on the server. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {string[]} ids
 * @param {{ comments_given?: number, [key: string]: unknown }} out
 */
export function giveWritingComments(cid, aid, ids, out) {
  if (!_isDemoSession()) return out;
  var store = _studentWorkCopy(_writingStored(cid));
  var given = 0;
  ids.forEach(function (/** @type {string} */ sid) {
    _workSentIn(cid, 'pair', aid, sid).forEach(function (/** @type {WritingCommentSub} */ s) {
      var k = store[String(s.id)];
      if (!k || !_writingRow(k).waiting) return;
      k.given = _studentWorkCopy(k.comments || []);
      k.given_rev = k.rev;
      given++;
    });
  });
  if (!given) return out;
  _writingWrite(cid, store);
  out.comments_given = given;
  return out;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  getWritingComments,
  saveWritingComments,
  writingCommentsWaiting,
  writingCommented,
  giveWritingComments,
});
