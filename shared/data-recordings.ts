// @ts-check
/* RecordingData: recordings students sent, as the teacher (desktop and phone) reads them
   (docs/plans/audio-submissions-plan.md, "The seam"). Demo Mode keeps them on this computer
   in localStorage 'gb-student-recordings-<cid>' (seeded by shared/seed-recordings.js); a
   signed-in class goes to window.RecordingDataLive (shared/data-recordings-live.js, which
   arrives with the migration) and gets empty answers, or a rejected Promise, until it exists.

   The store: { v: 1, items: [{ aid, sid, rec, comments, transcript }] } where `rec` is a
   Recording (shared/recording-model.js), `comments` the teacher's RecComments and
   `transcript` the one the teacher made. A part's sound in Demo Mode is a sample file:
   part.sample 1 or 2 (assets/sample-audio/), or a part.url when one was added.

   Settings are read from the piece's Student Work answers (getAssessmentStudentWork):
   takes_recording, recording_minutes, recording_minutes_per, takes_link, self_groups,
   self_group_max. A signed-in class writes them through saveSettings (the live half's
   set_assessment_recording), never in the Student Work patch, which takes none of them.

   The live half is reached through RecordingShape.wrap (shared/data-recordings-shape.js),
   which puts every answer in this module's shape and holds a comment list that did not
   save until it does. sync(cid) is the class's read, riding on refreshStudentWork: at most
   every 30 seconds unless forced, the screens drawn again when what came back changed;
   nothing with the recordings flag off, nothing in Demo Mode, and a failure only on the
   sync dot. */
/** One student's (or group's) recording on one piece, as Demo Mode keeps it. */
interface DemoRecItem {
  aid: string;
  sid: string;
  rec: { [K in keyof Recording]?: unknown } | null; // seed-recordings.ts builds them loosely
  comments: RecComment[];
  transcript: RecTranscript | null;
}
interface DemoRecStore {
  v: number;
  items: DemoRecItem[];
}

export const RecordingData = (function () {
  var KEY = 'gb-student-recordings-';
  var SAMPLE = '/assets/sample-audio/part-';
  var cache: Record<string, { raw: string | null; value: DemoRecStore }> = {};

  function demo() {
    return typeof _isDemoSession === 'function' && _isDemoSession();
  }
  type RecLive = Loose<Partial<typeof RecordingDataLive>>;
  var wrapped: { src: RecLive | null; api: RecLive | null } = { src: null, api: null };
  function live(): RecLive | null {
    var L = window.RecordingDataLive || null;
    var Shape = window.RecordingShape;
    if (!L || !Shape) return L;
    if (wrapped.src !== L) wrapped = { src: L, api: Shape.wrap(L) };
    return wrapped.api;
  }
  var SYNC_MS = 30000;
  var reads: Record<string, { at: number; running: Promise<unknown> | null }> = {};

  function sync(cid: string, opts: { force?: boolean }) {
    var BF = window.BuildFlags;
    if (demo() || !cid || !(BF && BF.on('recordings')) || !live() || !live()!.refresh) return Promise.resolve();
    var st = reads[cid] || (reads[cid] = { at: 0, running: null });
    if (st.running) return st.running;
    if (!(opts && opts.force) && st.at && Date.now() - st.at < SYNC_MS) return Promise.resolve();
    st.running = Promise.resolve()
      .then(() => live()!.refresh!(cid) as Promise<unknown>)
      .then(
        function (res: unknown) {
          st.at = Date.now();
          if (res && (res as { changed?: boolean }).changed && typeof _invalidateAndRerender === 'function')
            _invalidateAndRerender();
        },
        function () {
          /* a read that failed changes nothing; the next one tries again */
        },
      )
      .then(() => {
        st.running = null;
      });
    return st.running;
  }

  function read(cid: string) {
    var raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY + cid);
    } catch (e) {
      raw = null;
    }
    if (cache[cid] && cache[cid].raw === raw) return cache[cid].value;
    var value: DemoRecStore = { v: 1, items: [] };
    try {
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.items)) value = parsed;
    } catch (e) {
      /* a damaged store reads as empty */
    }
    cache[cid] = { raw: raw, value: value };
    return value;
  }

  function write(cid: string, value: DemoRecStore) {
    var raw = JSON.stringify(value);
    try {
      localStorage.setItem(KEY + cid, raw);
    } catch (e) {
      /* a full store: the change stays for this page only */
    }
    cache[cid] = { raw: raw, value: value };
  }

  function item(cid: string, aid: string, sid: string) {
    return (
      read(cid).items.filter(function (i: DemoRecItem) {
        return i.aid === aid && i.sid === sid;
      })[0] || null
    );
  }

  function copy<T>(v: T): T {
    return v == null ? v : JSON.parse(JSON.stringify(v));
  }

  function viaLive<R>(name: string, empty: R): (...args: string[]) => R {
    return function (...args) {
      var l = live();
      if (l && typeof l[name] === 'function') return l[name].apply(l, args) as R;
      return empty;
    };
  }

  function liveWrite(name: string, args: unknown[]) {
    var l = live();
    if (!l || typeof l[name] !== 'function') return Promise.reject(new Error('not_ready'));
    return Promise.resolve(l[name].apply(l, args));
  }

  function put(items: DemoRecItem[], cid: string, aid: string, sid: string, fields: Partial<DemoRecItem>) {
    var i = item(cid, aid, sid);
    if (!i) {
      i = { aid: aid, sid: sid, rec: null, comments: [], transcript: null };
      items.push(i);
    }
    Object.assign(i, fields);
  }

  /**
   * An opened part whose file came with it ({ url, blob, release }): the player is told which file the
   * URL stands for (AudioPlayer.remember), so a device that cannot play its type can still decode it,
   * and release() forgets it.*/
  /** An opened part's sound: its address, the file if it came with it, and the call that lets it go. */
  type RecOpened = { url: string; blob?: Blob; release: () => void };
  function kept(r: RecOpened): RecOpened {
    var AP = window.AudioPlayer;
    if (!r || !r.blob || !AP || !AP.remember) return r;
    AP.remember(r.url, r.blob);
    var release = r.release;
    return {
      url: r.url,
      blob: r.blob,
      release: function () {
        AP.forget(r.url);
        if (typeof release === 'function') release();
      },
    };
  }

  /**
   * Demo Mode opens a sample the way the live half opens a sent file: fetched whole, played from an
   * object URL, so Demo Mode runs the same path. When it cannot be fetched it plays from its address.
   **/
  function demoPart(path: string) {
    var none: RecOpened = { url: path, release: function () {} };
    if (typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve(none);
    return fetch(path)
      .then(function (r) {
        if (!r.ok) throw new Error('load');
        return r.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        return kept({ url: url, blob: blob, release: () => URL.revokeObjectURL(url) });
      })
      .catch(function () {
        return none;
      });
  }

  var api = {
    /** The sent recording of one student for one piece, or null. */
    of: function (cid: string, aid: string, sid: string) {
      if (!demo()) return live() && live()!.of ? (live()!.of!(cid, aid, sid) as Recording | null) : null;
      var i = item(cid, aid, sid);
      return i && i.rec ? (copy(i.rec) as Recording) : null;
    },
    refresh: function (cid: string) {
      if (demo()) return Promise.resolve();
      return Promise.resolve(live() && live()!.refresh ? live()!.refresh!(cid) : undefined);
    },
    /** { url, release } for a part's sound: an object URL, as the live half gives one. */
    openPart: function (cid: string, part: RecPart) {
      if (!demo()) {
        var l = live();
        return l && l.openPart
          ? (Promise.resolve(l.openPart(cid, part)) as Promise<RecOpened>).then(kept)
          : Promise.reject(new Error('not_ready'));
      }
      return demoPart(part && part.url ? part.url : SAMPLE + ((part && part.sample) || 1) + '.wav');
    },
    comments: function (cid: string, aid: string, sid: string) {
      if (!demo()) return viaLive<RecComment[]>('comments', [])(cid, aid, sid);
      var i = item(cid, aid, sid);
      return i ? copy(i.comments || []) : [];
    },
    saveComments: function (cid: string, aid: string, sid: string, list: RecComment[]) {
      if (!demo()) return liveWrite('saveComments', [cid, aid, sid, list]);
      var v = read(cid);
      put(v.items, cid, aid, sid, { comments: copy(list || []) });
      write(cid, v);
      return Promise.resolve();
    },
    /** The students' transcript first, else the teacher's. */
    transcript: function (cid: string, aid: string, sid: string) {
      if (!demo()) return viaLive<RecTranscript | null>('transcript', null)(cid, aid, sid);
      var i = item(cid, aid, sid);
      if (!i) return null;
      return copy((i.rec && i.rec.transcript) || i.transcript || null) as RecTranscript | null;
    },
    saveTranscript: function (cid: string, aid: string, sid: string, t: RecTranscript) {
      if (!demo()) return liveWrite('saveTranscript', [cid, aid, sid, t]);
      var v = read(cid);
      put(v.items, cid, aid, sid, { transcript: copy(Object.assign({}, t, { by: 'teacher' })) });
      write(cid, v);
      return Promise.resolve();
    },
    /** Minutes of listening still to grade for one piece. */
    minutes: function (cid: string, aid: string) {
      if (!demo()) return viaLive<number>('minutes', 0)(cid, aid);
      var recs = read(cid)
        .items.filter((i: DemoRecItem) => i.aid === aid && i.rec)
        .map((i: DemoRecItem) => i.rec);
      return window.RecordingModel.minutesToGrade(recs);
    },
    /** What the piece asks for, from its Student Work answers. */
    settings: function (cid: string, aid: string) {
      var w = typeof getAssessmentStudentWork === 'function' ? getAssessmentStudentWork(cid, aid) || {} : {};
      var mins = Number(w.recording_minutes);
      var max = Number(w.self_group_max);
      return {
        // A piece set to No keeps its ticks for Yes again (docs/plans/student-work-card-plan.md): it takes nothing now.
        takesRecording: w.takes_recording === true && w.students_send !== 'nothing',
        minutes: w.recording_minutes != null && mins > 0 ? Math.floor(mins) : null,
        per: w.recording_minutes_per === 'each' ? 'each' : 'all',
        takesLink: w.takes_link === true && w.students_send !== 'nothing',
        selfGroups: w.self_groups === 'yes' || w.self_groups === 'ok' ? w.self_groups : 'no',
        groupMax: w.self_group_max != null && max > 0 ? Math.floor(max) : null,
      };
    },
    /** The class's recordings read again (see the top): what refreshStudentWork calls. */
    sync: sync,
    /** A piece's recording and group settings ({ takes_recording, ... } keys, any of them), signed in. */
    saveSettings: function (cid: string, aid: string, patch: Record<string, unknown>) {
      if (demo()) return Promise.resolve();
      return liveWrite('saveSettings', [cid, aid, patch]);
    },
    /** The New Assessment form's recording and group keys, as saveAssessmentStudentWork is given them: what stays in
        the Student Work row. Demo Mode keeps them all there; signed in none stays (set_assessment_student_work
        refuses them) and the ones that differ from `now` go through saveSettings, a failure only on the sync dot. */
    settingsOut: function (cid: string, aid: string, keys: Record<string, unknown>, now: Record<string, unknown>) {
      if (demo()) return keys;
      var patch: Record<string, unknown> = {};
      Object.keys(keys || {}).forEach(function (k) {
        if (!now || !(k in now) || keys[k] !== now[k]) patch[k] = keys[k];
      });
      if (Object.keys(patch).length) {
        api.saveSettings(cid, aid, patch).catch((e: unknown) => console.warn('settings not saved:', e));
      }
      return {};
    },
    /** Demo Mode's seed writes through this. */
    _seed: function (cid: string, items: Partial<DemoRecItem>[]) {
      write(cid, { v: 1, items: copy(items) as DemoRecItem[] });
    },
    _has: function (cid: string) {
      try {
        return localStorage.getItem(KEY + cid) != null;
      } catch (e) {
        return false;
      }
    },
  };

  return api;
})();

window.RecordingData = RecordingData; // bridge until the classic files that read it import it
