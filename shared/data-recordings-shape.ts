// @ts-check
/* data-recordings-shape.js — RecordingShape: what shared/data-recordings.js (RecordingData) puts between the
   teacher's screens and a signed-in class's live half (window.RecordingDataLive), so the screens read one shape
   whichever half answered (docs/plans/audio-submissions-plan.md, "The seam"; tests/rec-contract.test.js pins it).

   A teacher's Recording, as RecordingData.of answers it:
     assessmentId, parts: [{ id, name, by, speakers, ms, keep, peaks, mime, at, state: 'ready' }] (a part still
     uploading is left out: the teacher only hears what is there), members: [{ id, name, initials }], me,
     status ('sent' | 'returned' | 'revise'), sentAt, sentBy, link ({ url, at } | null), transcript, targetMs,
     targetPer, canUnsend, lastDevice, version (1 for a first sending), first ({ sentAt, parts } | null: Sent
     Again's first sending).

   Comments: a save that fails is held on this computer and tried again (5 s, 15 s, 30 s, 1 min, 2 min) while the
   sync dot shows it is not saved yet; comments() answers the held list until it lands, so nothing typed goes
   missing. No banner and no toast (CLAUDE.md rule 5). */
export const RecordingShape = (function () {
  var WAITS = [5000, 15000, 30000, 60000, 120000];

  function copy<T>(v: T) {
    return v == null ? v : JSON.parse(JSON.stringify(v));
  }

  function str(v: string | undefined, d: string) {
    return typeof v === 'string' ? v : d;
  }

  /** A part the teacher can play, or null for one still uploading.*/
  function part(p: (Partial<RecPart> & { id: string }) | null) {
    if (!p || p.state === 'uploading') return null;
    var ms = Number(p.ms) || 0;
    return Object.assign({}, p, {
      id: String(p.id),
      name: str(p.name, ''),
      by: str(p.by, ''),
      speakers: Array.isArray(p.speakers) ? p.speakers.slice() : [],
      ms: ms,
      keep: Array.isArray(p.keep) && p.keep.length ? p.keep : [[0, ms]],
      peaks: Array.isArray(p.peaks) ? p.peaks : [],
      mime: str(p.mime, ''),
      at: str(p.at, ''),
      state: 'ready',
    });
  }

  function parts(list: RecPart[] | null | undefined) {
    return (Array.isArray(list) ? list : []).map(part).filter(Boolean);
  }

  /** A Recording with every field the teacher's screens read.*/
  function recording(r: Partial<Recording> | null) {
    if (!r) return null;
    return Object.assign({}, r, {
      assessmentId: String(r.assessmentId || ''),
      parts: parts(r.parts),
      members: (Array.isArray(r.members) ? r.members : []).map((m: RecMember) => ({
        id: String(m.id),
        name: str(m.name, ''),
        initials: str(m.initials, ''),
      })),
      me: str(r.me, ''),
      status: r.status === 'returned' || r.status === 'revise' ? r.status : 'sent',
      sentAt: r.sentAt || null,
      sentBy: r.sentBy || null,
      link: r.link && r.link.url ? { url: String(r.link.url), at: r.link.at || null } : null,
      transcript: r.transcript || null,
      targetMs: r.targetMs == null ? null : Number(r.targetMs),
      targetPer: r.targetPer === 'each' ? 'each' : 'all',
      canUnsend: false,
      lastDevice: r.lastDevice === 'phone' || r.lastDevice === 'computer' ? r.lastDevice : null,
      version: Number(r.version) || 1,
      first: r.first ? { sentAt: r.first.sentAt || null, parts: parts(r.first.parts) } : null,
    });
  }

  /** The live half as this file reads it: its recording, comments and save of comments. */
  type RecLiveHalf = {
    of?: (cid: string, aid: string, sid: string) => unknown;
    comments?: (cid: string, aid: string, sid: string) => RecComment[] | null;
    saveComments?: (cid: string, aid: string, sid: string, list: RecComment[]) => unknown;
  };
  var held: Record<string, { list: RecComment[]; tries: number; timer: ReturnType<typeof setTimeout> | 0 }> = {};

  function keyOf(cid: string, aid: string, sid: string) {
    return cid + '|' + aid + '|' + sid;
  }

  function tracked<T>(p: Promise<T>) {
    return typeof _trackPendingSync === 'function' ? _trackPendingSync(p) : p;
  }

  /**
   * One try of the held list; on a failure the next is set.
   **/
  function attempt(L: RecLiveHalf, k: string[]) {
    var id = keyOf(k[0], k[1], k[2]);
    var h = held[id];
    if (!h) return Promise.resolve();
    var list = h.list;
    var tried = Promise.resolve().then(() => L.saveComments!(k[0], k[1], k[2], copy(list)));
    return tracked(
      tried.then(
        function () {
          if (held[id] === h && h.list === list) delete held[id];
        },
        function () {
          if (held[id] !== h || h.list !== list || h.tries >= WAITS.length) return;
          h.timer = setTimeout(() => attempt(L, k), WAITS[h.tries++]);
        },
      ),
    );
  }

  /** The live half with RecordingData's shape and the held comments laid over it.*/
  function wrap(L: RecLiveHalf) {
    var out = Object.create(L);
    out.of = function (cid: string, aid: string, sid: string) {
      return typeof L.of === 'function' ? recording(L.of(cid, aid, sid) as Partial<Recording> | null) : null;
    };
    out.comments = function (cid: string, aid: string, sid: string) {
      var h = held[keyOf(cid, aid, sid)];
      if (h) return copy(h.list);
      return typeof L.comments === 'function' ? L.comments(cid, aid, sid) || [] : [];
    };
    out.saveComments = function (cid: string, aid: string, sid: string, list: RecComment[]) {
      if (typeof L.saveComments !== 'function') return Promise.reject(new Error('not_ready'));
      var id = keyOf(cid, aid, sid);
      if (held[id]) clearTimeout(held[id].timer);
      held[id] = { list: copy(list || []), tries: 0, timer: 0 };
      return attempt(L, [cid, aid, sid]);
    };
    return out;
  }

  /**
   * Whether a comment list is still waiting to be saved (for tests and the screens).
   **/
  function unsaved(cid: string, aid: string, sid: string) {
    return !!held[keyOf(cid, aid, sid)];
  }

  return { recording: recording, wrap: wrap, unsaved: unsaved, WAITS: WAITS };
})();

window.RecordingShape = RecordingShape; // bridge until the classic files that read it import it
