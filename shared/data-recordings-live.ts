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
   A piece's settings are read with its Student Work answers (RecordingData.settings), which carry them.

   What the list gives is put in RecordingData's shape here (shared/data-recordings-shape.js checks it again):
   - of() is the newest sending of the student's (or their group's) piece; a piece sent as a link only has one too,
     with no parts. Its status is 'returned' once the grade was returned after it was sent (the class's grade return
     rows), else 'sent'. members are the student's group on the piece (getStudentWorkGroup) and whoever recorded or
     speaks in a part, named from the class list.
   - first.parts take their bars from the part of the same id now when its kept ranges are the same; else none.
   - minutes() counts each student's newest sending once, and none that was returned.
   - saveComments leaves out a comment with no words unless it is a mark (the database refuses the whole list for
     one), and a criterion that is not a server id.
   - refresh() answers { changed } so RecordingData.sync draws the screens again only when something came in. */
import { refreshStudentWork } from './data-student-work.ts';

/** A part as the server's sending row holds it. */
interface LivePartRow {
  id: string;
  name?: string;
  by: string;
  speakers?: string[];
  ms?: number | string;
  keep?: number[][];
  peaks?: number[];
  mime?: string;
  at?: string;
  path?: string | null;
  kept?: boolean;
}
/** One sent recording, as the list answers it. */
interface LiveSending {
  submission_id: string;
  assessment_id: string;
  enrollment_id: string;
  sent_at?: string | null;
  sent_by?: string | null;
  version?: number | string;
  transcript?: RecTranscript | null;
  parts?: LivePartRow[];
  first?: { submission_id?: string; sent_at?: string | null; parts?: LivePartRow[] } | null;
  comments?: RecComment[];
  /** 0 until its comments are first saved. */
  comments_rev?: number;
  teacher_transcript?: RecTranscript | null;
}
/** A link a student sent in place of a recording. */
interface LiveLink {
  submission_id: string;
  url: string;
  at: string;
  assessment_id: string;
  enrollment_id: string;
  sent_by?: string | null;
  version?: number | string;
}

export const RecordingDataLive = (function () {
  var BUCKET = 'student-audio';
  var cache: Record<string, { recordings: LiveSending[]; links: LiveLink[]; all?: LiveSending[] | null }> = {};

  function sb() {
    return typeof getSupabase === 'function' ? getSupabase() : null;
  }
  function M() {
    return window.RecordingModel;
  }

  /** A part as the teacher reads it.*/
  function partOf(p: LivePartRow) {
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

  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /**
   * A name and initials for a student of the class.
   **/
  function person(cid: string, sid: string) {
    var st = (typeof getStudents === 'function' ? getStudents(cid) || [] : []).find(
      (x: FvStudent) => x && x.id === sid,
    );
    var name = st ? (typeof displayName === 'function' ? displayName(st) : st.firstName || '') : 'A Student';
    var words = String(name || '?')
      .trim()
      .split(/\s+/);
    var initials = (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
    return { id: sid, name: name, initials: initials };
  }

  /**
   * The student's group on the piece, and whoever recorded or speaks in a part.
   **/
  function membersOf(cid: string, r: LiveSending) {
    var ids = [r.enrollment_id];
    var g =
      typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, r.enrollment_id, r.assessment_id) : null;
    ids = ids.concat((g && g.members) || []);
    (r.parts || []).forEach((p: LivePartRow) => (ids = ids.concat([p.by], p.speakers || [])));
    return ids.filter((id, i) => id && ids.indexOf(id) === i).map((id: string) => person(cid, id));
  }

  /**
   * Returned: the grade went back to the student after this sending.
   **/
  function statusOf(cid: string, r: LiveSending) {
    var row = typeof getGradeReturn === 'function' ? getGradeReturn(cid, r.enrollment_id, r.assessment_id) : null;
    var back = row && !row.is_draft && row.returned_at;
    return back && (!r.sent_at || Date.parse(row.returned_at) >= Date.parse(r.sent_at)) ? 'returned' : 'sent';
  }

  /** The first sending's parts, each with this sending's bars where the part is the same.*/
  function firstParts(r: LiveSending) {
    var now = (r.parts || []).map(partOf);
    return (r.first!.parts || []).map(function (x: LivePartRow) {
      var p = partOf(x);
      var same = now.find(
        (n: ReturnType<typeof partOf>) => n.id === p.id && JSON.stringify(n.keep) === JSON.stringify(p.keep),
      );
      p.peaks = same ? same.peaks : [];
      if (!p.at && same) p.at = same.at;
      return p;
    });
  }

  /**
   * The teacher's Recording for one sent recording.
   **/
  function recording(cid: string, r: LiveSending, link: LiveLink | null | undefined) {
    return {
      assessmentId: r.assessment_id,
      submissionId: r.submission_id,
      parts: (r.parts || []).map(partOf),
      version: Number(r.version) || 1,
      // Sent Again: the first sending, to compare with this one (null for a first sending).
      first: r.first ? { sentAt: r.first.sent_at || null, parts: firstParts(r) } : null,
      members: membersOf(cid, r),
      me: r.enrollment_id,
      status: statusOf(cid, r),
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

  /**
   * Newest first: the higher version, then the later sending.
   **/
  function newer(a: LiveSending, b: LiveSending) {
    return (
      (Number(b.version) || 1) - (Number(a.version) || 1) || String(b.sent_at || '').localeCompare(a.sent_at || '')
    );
  }

  /** Every piece's sendings, newest of each student first, with a link-only sending as one with no parts.*/
  function sendings(c: { recordings: LiveSending[]; links: LiveLink[] }) {
    var recs = c.recordings.slice();
    c.links.forEach(function (l: LiveLink) {
      if (recs.some((r: LiveSending) => r.submission_id === l.submission_id)) return;
      recs.push({
        submission_id: l.submission_id,
        assessment_id: l.assessment_id,
        enrollment_id: l.enrollment_id,
        sent_by: l.sent_by,
        sent_at: l.at,
        version: l.version || 1,
        parts: [],
        comments: [],
      });
    });
    return recs.sort(newer);
  }

  /* The class's newest recording for a student on a piece: theirs, or their group's (a part they recorded or speak
     in, or a group they are in). */
  function find(cid: string, aid: string, sid: string) {
    var c = cache[cid];
    if (!c) return null;
    var mine = (c.all || (c.all = sendings(c))).filter((r: LiveSending) => r.assessment_id === aid);
    var g = typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, sid, aid) : null;
    var group = (g && g.members) || [];
    var hit =
      mine.find((r: LiveSending) => r.enrollment_id === sid) ||
      mine.find((r: LiveSending) => group.indexOf(r.enrollment_id) >= 0) ||
      mine.find((r: LiveSending) =>
        (r.parts || []).some((p: LivePartRow) => p.by === sid || (p.speakers || []).indexOf(sid) >= 0),
      );
    // The newest sending of whoever sent it (mine is newest first).
    return hit ? mine.find((r: LiveSending) => r.enrollment_id === hit!.enrollment_id) : null;
  }

  function linkOf(cid: string, subId: string) {
    var c = cache[cid];
    return (c && c.links.find((l: LiveLink) => l.submission_id === subId)) || null;
  }

  /**
   * A write through the outbox; resolves when it is queued (or, with wait, answered).
   *
   */
  /** The recording and group settings of a piece, any of them. */
  type RecordingSettingsPatch = {
    takes_recording?: boolean;
    recording_minutes?: number | null;
    recording_minutes_per?: string;
    takes_link?: boolean;
    self_groups?: string;
    self_group_max?: number | null;
  };
  function write(name: string, params: Record<string, unknown>, wait?: boolean) {
    if (typeof _writeRpc !== 'function') return Promise.reject(new Error('not_ready'));
    var sent = _writeRpc(name, params);
    if (sent && (sent as { refused?: boolean }).refused) return Promise.reject(new Error('refused'));
    if (typeof _trackPendingSync === 'function') _trackPendingSync(Promise.resolve(sent));
    return wait ? Promise.resolve(sent).then(function () {}) : Promise.resolve();
  }

  var api = {
    of: function (cid: string, aid: string, sid: string) {
      var r = find(cid, aid, sid);
      return r ? recording(cid, r, linkOf(cid, r.submission_id)) : null;
    },
    refresh: function (cid: string) {
      if (typeof _callRpcWithAuthGuard !== 'function') return Promise.resolve();
      var asked = _callRpcWithAuthGuard(
        'list_course_recordings',
        { p_course_id: cid },
        { suppressSessionExpiredModal: true },
      );
      return Promise.resolve(asked).then(function (res: RpcResult<'list_course_recordings'>) {
        var data = res && !res.error ? (typeof _rpcObject === 'function' ? _rpcObject(res.data) : res.data) : null;
        if (!data || !Array.isArray(data.recordings)) return { changed: false };
        var was = cache[cid] ? JSON.stringify([cache[cid].recordings, cache[cid].links]) : null;
        cache[cid] = { recordings: data.recordings, links: data.links || [], all: null };
        return { changed: was !== JSON.stringify([cache[cid].recordings, cache[cid].links]) };
      });
    },
    openPart: function (cid: string, part: LivePartRow) {
      var client = sb();
      var path = part && part.path;
      if (!client || !path) return Promise.reject(new Error('not_found'));
      return Promise.resolve(client.storage!.from(BUCKET).createSignedUrl(path, 60))
        .then(function (res: { data: { signedUrl: string } | null; error: unknown }) {
          if (!res || res.error || !res.data || !res.data.signedUrl) throw new Error('not_found');
          return fetch(res.data.signedUrl, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
        })
        .then(function (res: Response) {
          if (!res.ok) throw new Error('not_found');
          return res.blob();
        })
        .then(function (blob: Blob) {
          var url = URL.createObjectURL(blob);
          // The file goes with its address and is remembered (AudioPlayer.remember), so the player can decode it on a
          // device that cannot play its type; release() forgets it and lets the address go.
          var AP = window.AudioPlayer;
          if (AP && AP.remember) AP.remember(url, blob);
          var release = function () {
            if (AP && AP.forget) AP.forget(url);
            URL.revokeObjectURL(url);
          };
          return { url: url, blob: blob, release: release };
        });
    },
    comments: function (cid: string, aid: string, sid: string) {
      var r = find(cid, aid, sid);
      return r ? JSON.parse(JSON.stringify(r.comments || [])) : [];
    },
    /** On one sent again, the comments made on the first sending, and whether any were saved on this one since. Null on a
        first sending. The new app asks this (data-api/recordings.ts). */
    firstComments: function (cid: string, aid: string, sid: string) {
      const r = find(cid, aid, sid);
      const was = r && r.first && cache[cid].recordings.find(each => each.submission_id === r.first!.submission_id);
      return was ? { comments: was.comments || [], areSaved: Boolean(r.comments_rev) } : null;
    },
    saveComments: function (cid: string, aid: string, sid: string, list: RecComment[]) {
      var r = find(cid, aid, sid);
      if (!r) return Promise.reject(new Error('not_found'));
      var clean = (list || [])
        .filter((c: RecComment) => /^mk-/.test(String(c.id)) || String(c.text || '').trim())
        .map((c: RecComment) => ({
          id: String(c.id),
          at: Math.max(0, Math.round(c.at)),
          crit: UUID.test(String(c.crit || '')) ? c.crit : null,
          text: String(c.text || ''),
        }));
      r.comments = clean;
      r.comments_rev = (r.comments_rev || 0) + 1;
      var key = typeof _newEntryId === 'function' ? _newEntryId() : undefined;
      return write('save_recording_comments', {
        p_submission_id: r.submission_id,
        p_comments: clean,
        p_base_rev: null,
        p_idempotency_key: key,
      });
    },
    /** The students' transcript first, else the teacher's. */
    transcript: function (cid: string, aid: string, sid: string) {
      var r = find(cid, aid, sid);
      return r ? r.transcript || r.teacher_transcript || null : null;
    },
    /** The teacher's own, whether or not the students sent one: `transcript` stops answering with it once they have. The
        new app asks this (data-api/transcripts.ts). */
    ownTranscript: function (cid: string, aid: string, sid: string) {
      const r = find(cid, aid, sid);
      return (r && r.teacher_transcript) || null;
    },
    saveTranscript: function (cid: string, aid: string, sid: string, t: RecTranscript) {
      var r = find(cid, aid, sid);
      if (!r) return Promise.reject(new Error('not_found'));
      var body = t ? { lang: t.lang || 'en', lines: t.lines || [] } : null;
      r.teacher_transcript = body ? Object.assign({ by: 'teacher' as const }, body) : null;
      var key = typeof _newEntryId === 'function' ? _newEntryId() : undefined;
      return write('save_recording_transcript', {
        p_submission_id: r.submission_id,
        p_transcript: body,
        p_idempotency_key: key,
      });
    },
    minutes: function (cid: string, aid: string) {
      var c = cache[cid];
      if (!c || !M()) return 0;
      // Each student's newest sending once: a group's is counted for the one who sent it.
      var seen = {} as Record<string, boolean>;
      var recs = (c.all || (c.all = sendings(c)))
        .filter((r: LiveSending) => r.assessment_id === aid && !seen[r.enrollment_id] && (seen[r.enrollment_id] = true))
        .map((r: LiveSending) => ({ status: statusOf(cid, r), parts: (r.parts || []).map(partOf) }));
      return M().minutesToGrade(recs);
    },
    /** A piece's recording settings: { takes_recording, recording_minutes, recording_minutes_per, takes_link,
        self_groups, self_group_max }, any of them. The class's Student Work is read again once it lands. */
    saveSettings: function (cid: string, aid: string, patch: RecordingSettingsPatch | null | undefined) {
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

  return api;
})();

window.RecordingDataLive = RecordingDataLive; // bridge until the classic files that read it import it
