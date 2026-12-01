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
   self_group_max. */
(function () {
  var KEY = 'gb-student-recordings-';
  var SAMPLE = '/assets/sample-audio/part-';
  /** @type {Record<string, any>} */
  var cache = {};

  function demo() {
    return typeof _isDemoSession === 'function' && _isDemoSession();
  }
  function live() {
    return /** @type {any} */ (window).RecordingDataLive || null;
  }

  /** @param {string} cid */
  function read(cid) {
    /** @type {string | null} */
    var raw = null;
    try {
      raw = localStorage.getItem(KEY + cid);
    } catch (e) {
      raw = null;
    }
    if (cache[cid] && cache[cid].raw === raw) return cache[cid].value;
    var value = { v: 1, items: [] };
    try {
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.items)) value = parsed;
    } catch (e) {
      /* a damaged store reads as empty */
    }
    cache[cid] = { raw: raw, value: value };
    return value;
  }

  /** @param {string} cid @param {any} value */
  function write(cid, value) {
    var raw = JSON.stringify(value);
    try {
      localStorage.setItem(KEY + cid, raw);
    } catch (e) {
      /* a full store: the change stays for this page only */
    }
    cache[cid] = { raw: raw, value: value };
  }

  /** @param {string} cid @param {string} aid @param {string} sid */
  function item(cid, aid, sid) {
    return (
      read(cid).items.filter(function (/** @type {any} */ i) {
        return i.aid === aid && i.sid === sid;
      })[0] || null
    );
  }

  /** @param {any} v */
  function copy(v) {
    return v == null ? v : JSON.parse(JSON.stringify(v));
  }

  /** @param {string} name @param {any} empty @returns {(...args: any[]) => any} */
  function viaLive(name, empty) {
    return function (...args) {
      var l = live();
      if (l && typeof l[name] === 'function') return l[name].apply(l, args);
      return empty;
    };
  }

  /** @param {string} name @param {any[]} args */
  function liveWrite(name, args) {
    var l = live();
    if (!l || typeof l[name] !== 'function') return Promise.reject(new Error('not_ready'));
    return Promise.resolve(l[name].apply(l, args));
  }

  /** @param {any[]} items @param {string} cid @param {string} aid @param {string} sid @param {any} fields */
  function put(items, cid, aid, sid, fields) {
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
   * and release() forgets it. @param {any} r
   */
  function kept(r) {
    var AP = /** @type {any} */ (window).AudioPlayer;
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
   * @param {string} path
   */
  function demoPart(path) {
    var none = { url: path, release: function () {} };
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
    of: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      if (!demo()) return live() && live().of ? live().of(cid, aid, sid) : null;
      var i = item(cid, aid, sid);
      return i && i.rec ? copy(i.rec) : null;
    },
    refresh: function (/** @type {string} */ cid) {
      if (demo()) return Promise.resolve();
      return Promise.resolve(live() && live().refresh ? live().refresh(cid) : undefined);
    },
    /** { url, release } for a part's sound: an object URL, as the live half gives one. */
    openPart: function (/** @type {string} */ cid, /** @type {any} */ part) {
      if (!demo()) {
        var l = live();
        return l && l.openPart
          ? Promise.resolve(l.openPart(cid, part)).then(kept)
          : Promise.reject(new Error('not_ready'));
      }
      return demoPart(part && part.url ? part.url : SAMPLE + ((part && part.sample) || 1) + '.wav');
    },
    comments: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      if (!demo()) return viaLive('comments', [])(cid, aid, sid);
      var i = item(cid, aid, sid);
      return i ? copy(i.comments || []) : [];
    },
    saveComments: function (
      /** @type {string} */ cid,
      /** @type {string} */ aid,
      /** @type {string} */ sid,
      /** @type {any[]} */ list,
    ) {
      if (!demo()) return liveWrite('saveComments', [cid, aid, sid, list]);
      var v = read(cid);
      put(v.items, cid, aid, sid, { comments: copy(list || []) });
      write(cid, v);
      return Promise.resolve();
    },
    /** The students' transcript first, else the teacher's. */
    transcript: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
      if (!demo()) return viaLive('transcript', null)(cid, aid, sid);
      var i = item(cid, aid, sid);
      if (!i) return null;
      return copy((i.rec && i.rec.transcript) || i.transcript || null);
    },
    saveTranscript: function (
      /** @type {string} */ cid,
      /** @type {string} */ aid,
      /** @type {string} */ sid,
      /** @type {any} */ t,
    ) {
      if (!demo()) return liveWrite('saveTranscript', [cid, aid, sid, t]);
      var v = read(cid);
      put(v.items, cid, aid, sid, { transcript: copy(Object.assign({}, t, { by: 'teacher' })) });
      write(cid, v);
      return Promise.resolve();
    },
    /** Minutes of listening still to grade for one piece. */
    minutes: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      if (!demo()) return viaLive('minutes', 0)(cid, aid);
      var recs = read(cid)
        .items.filter((/** @type {any} */ i) => i.aid === aid && i.rec)
        .map((/** @type {any} */ i) => i.rec);
      return /** @type {any} */ (window).RecordingModel.minutesToGrade(recs);
    },
    /** What the piece asks for, from its Student Work answers. */
    settings: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      var w = typeof getAssessmentStudentWork === 'function' ? getAssessmentStudentWork(cid, aid) || {} : {};
      var mins = Number(w.recording_minutes);
      var max = Number(w.self_group_max);
      return {
        takesRecording: w.takes_recording === true,
        minutes: w.recording_minutes != null && mins > 0 ? Math.floor(mins) : null,
        per: w.recording_minutes_per === 'each' ? 'each' : 'all',
        takesLink: w.takes_link === true,
        selfGroups: w.self_groups === 'yes' || w.self_groups === 'ok' ? w.self_groups : 'no',
        groupMax: w.self_group_max != null && max > 0 ? Math.floor(max) : null,
      };
    },
    /** Demo Mode's seed writes through this. */
    _seed: function (/** @type {string} */ cid, /** @type {any[]} */ items) {
      write(cid, { v: 1, items: copy(items) });
    },
    _has: function (/** @type {string} */ cid) {
      try {
        return localStorage.getItem(KEY + cid) != null;
      } catch (e) {
        return false;
      }
    },
  };

  /** @type {any} */ (window).RecordingData = api;
})();
