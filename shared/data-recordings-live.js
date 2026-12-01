// @ts-check
/* RecordingDataLive: recordings students sent, as a signed-in teacher reads them (docs/plans/audio-submissions-plan.md,
   slice A9). shared/data-recordings.js (RecordingData) sends a signed-in class's calls here; the method names and
   answers are RecordingData's. The database side is migrations/2026120104_audio_teacher.sql:
     list_course_recordings     every recording and link sent in the class (refresh)
     save_recording_comments    the comments at a moment, the whole list (through the outbox, with a key)
     save_recording_transcript  a transcript made on this computer, for the teacher only
     set_assessment_recording   a piece's six recording settings (saveSettings, for the New Assessment rows)
   A part's sound is read through the bucket's own rule (fv_private.audio_read_allowed: a part sent in a class of
   this teacher's): a 60-second link, fetched whole into this page, played from an object URL that release() lets go.
   A piece's settings are read with its Student Work answers (RecordingData.settings), which carry them. */
(function () {
  var BUCKET = 'student-audio';
  /** @type {Record<string, { recordings: any[], links: any[] }>} */
  var cache = {};

  function sb() {
    return typeof getSupabase === 'function' ? /** @type {any} */ (getSupabase()) : null;
  }
  function M() {
    return /** @type {any} */ (window).RecordingModel;
  }

  /** A part as the teacher reads it. @param {any} p */
  function partOf(p) {
    return {
      id: p.id,
      name: p.name || '',
      by: p.by,
      speakers: p.speakers || [],
      ms: Number(p.ms) || 0,
      keep: p.keep || [[0, Number(p.ms) || 0]],
      peaks: p.peaks || [],
      mime: p.mime || '',
      at: p.at || '',
      state: 'ready',
      path: p.path || null,
      gone: p.kept === false,
    };
  }

  /** The teacher's Recording for one sent recording. @param {any} r @param {any} link */
  function recording(r, link) {
    return {
      assessmentId: r.assessment_id,
      submissionId: r.submission_id,
      parts: (r.parts || []).map(partOf),
      version: Number(r.version) || 1,
      // Sent Again: the first sending, to compare with this one (null for a first sending).
      first: r.first ? { sentAt: r.first.sent_at || null, parts: (r.first.parts || []).map(partOf) } : null,
      members: [],
      me: r.enrollment_id,
      status: 'sent',
      sentAt: r.sent_at || null,
      sentBy: r.sent_by || null,
      link: link ? { url: link.url, at: link.at } : null,
      transcript: r.transcript || null,
      targetMs: null,
      targetPer: 'all',
      canUnsend: false,
      lastDevice: null,
    };
  }

  /* The class's recording for a student on a piece: theirs, or their group's (a part they recorded or speak in). */
  function find(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    var c = cache[cid];
    if (!c) return null;
    var mine = c.recordings.filter((/** @type {any} */ r) => r.assessment_id === aid);
    return (
      mine.find((/** @type {any} */ r) => r.enrollment_id === sid) ||
      mine.find((/** @type {any} */ r) =>
        (r.parts || []).some((/** @type {any} */ p) => p.by === sid || (p.speakers || []).indexOf(sid) >= 0),
      ) ||
      null
    );
  }

  function linkOf(/** @type {string} */ cid, /** @type {string} */ subId) {
    var c = cache[cid];
    return (c && c.links.find((/** @type {any} */ l) => l.submission_id === subId)) || null;
  }

  /** A write through the outbox; resolves when it is queued (or, with wait, answered). @param {string} name @param {any} params @param {boolean} [wait] */
  function write(name, params, wait) {
    if (typeof _writeRpc !== 'function') return Promise.reject(new Error('not_ready'));
    var sent = _writeRpc(name, params);
    if (sent && /** @type {any} */ (sent).refused) return Promise.reject(new Error('refused'));
    if (typeof _trackPendingSync === 'function') _trackPendingSync(Promise.resolve(sent));
    return wait ? Promise.resolve(sent).then(function () {}) : Promise.resolve();
  }

  var api = {
    of: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      var r = find(cid, aid, sid);
      return r ? recording(r, linkOf(cid, r.submission_id)) : null;
    },
    refresh: function (/** @type {string} */ cid) {
      if (typeof _callRpcWithAuthGuard !== 'function') return Promise.resolve();
      // Not in types/database.d.ts until the migration is applied and the types made again from live.
      var asked = /** @type {any} */ (_callRpcWithAuthGuard)(
        'list_course_recordings',
        { p_course_id: cid },
        { suppressSessionExpiredModal: true },
      );
      return Promise.resolve(asked).then(function (/** @type {any} */ res) {
        var data = res && !res.error ? (typeof _rpcObject === 'function' ? _rpcObject(res.data) : res.data) : null;
        if (!data || !Array.isArray(data.recordings)) return;
        cache[cid] = { recordings: data.recordings, links: data.links || [] };
      });
    },
    openPart: function (/** @type {string} */ cid, /** @type {any} */ part) {
      var client = sb();
      var path = part && part.path;
      if (!client || !path) return Promise.reject(new Error('not_found'));
      return Promise.resolve(client.storage.from(BUCKET).createSignedUrl(path, 60))
        .then(function (/** @type {any} */ res) {
          if (!res || res.error || !res.data || !res.data.signedUrl) throw new Error('not_found');
          return fetch(res.data.signedUrl, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
        })
        .then(function (/** @type {Response} */ res) {
          if (!res.ok) throw new Error('not_found');
          return res.blob();
        })
        .then(function (/** @type {Blob} */ blob) {
          var url = URL.createObjectURL(blob);
          return { url: url, release: () => URL.revokeObjectURL(url) };
        });
    },
    comments: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      var r = find(cid, aid, sid);
      return r ? JSON.parse(JSON.stringify(r.comments || [])) : [];
    },
    saveComments: function (
      /** @type {string} */ cid,
      /** @type {string} */ aid,
      /** @type {string} */ sid,
      /** @type {any[]} */ list,
    ) {
      var r = find(cid, aid, sid);
      if (!r) return Promise.reject(new Error('not_found'));
      var clean = (list || []).map((/** @type {any} */ c) => ({
        id: String(c.id),
        at: Math.max(0, Math.round(c.at)),
        crit: c.crit || null,
        text: c.text,
      }));
      r.comments = clean;
      var key = typeof _newEntryId === 'function' ? _newEntryId() : undefined;
      return write('save_recording_comments', {
        p_submission_id: r.submission_id,
        p_comments: clean,
        p_base_rev: null,
        p_idempotency_key: key,
      });
    },
    /** The students' transcript first, else the teacher's. */
    transcript: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      var r = find(cid, aid, sid);
      return r ? r.transcript || r.teacher_transcript || null : null;
    },
    saveTranscript: function (
      /** @type {string} */ cid,
      /** @type {string} */ aid,
      /** @type {string} */ sid,
      /** @type {any} */ t,
    ) {
      var r = find(cid, aid, sid);
      if (!r) return Promise.reject(new Error('not_found'));
      var body = t ? { lang: t.lang || 'en', lines: t.lines || [] } : null;
      r.teacher_transcript = body ? Object.assign({ by: 'teacher' }, body) : null;
      var key = typeof _newEntryId === 'function' ? _newEntryId() : undefined;
      return write('save_recording_transcript', {
        p_submission_id: r.submission_id,
        p_transcript: body,
        p_idempotency_key: key,
      });
    },
    minutes: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      var c = cache[cid];
      if (!c || !M()) return 0;
      var recs = c.recordings
        .filter((/** @type {any} */ r) => r.assessment_id === aid)
        .map((/** @type {any} */ r) => recording(r, null));
      return M().minutesToGrade(recs);
    },
    /** A piece's recording settings: { takes_recording, recording_minutes, recording_minutes_per, takes_link,
        self_groups, self_group_max }, any of them. The class's Student Work is read again once it lands. */
    saveSettings: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {any} */ patch) {
      var key = typeof _newEntryId === 'function' ? _newEntryId() : undefined;
      return write(
        'set_assessment_recording',
        { p_assessment_id: aid, p_patch: patch || {}, p_idempotency_key: key },
        true,
      ).then(function () {
        if (typeof refreshStudentWork === 'function') refreshStudentWork(cid, { force: true, anyway: true });
      });
    },
  };

  /** @type {any} */ (window).RecordingDataLive = api;
})();
