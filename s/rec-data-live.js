// @ts-check
/* RecDataLive: the student page's recordings on the server (docs/plans/audio-submissions-plan.md, slice A9).
   s/rec-data.js (RecData) sends every call here outside Demo Mode; the method names and answers are RecData's.
   Each call goes through StudentPage.askClass (the device's session added) to the student-submit edge function's
   rec-* routes (supabase/functions/student-submit/recording-routes.ts), and the database holds every rule
   (migrations/2026120101_audio.sql, 2026120102_audio_routes.sql).

   A part's file goes straight to its one-time upload link (PUT, its type and nothing else), then rec-part-finish
   has the server read it back and check it is audio of that type. Its type is the base type the bucket takes
   (audio/webm, not audio/webm;codecs=opus). A refusal rejects with an Error whose message is the server's code
   (not_found, already_sent, too_many_parts, work_closed, ...); s/rec-shape.js names each by the seam's code
   (already_sent → locked, work_closed → closed, no_parts → nothing_to_send, ...) before a screen sees it.

   What the routes do not say, and how it is filled here:
   - title: the routes do not send it; the screens take the page's own piece first (s/rec.js titleOf), so it is ''.
   - revise: { sendBy, fix, returnedAt } from the route's revise_by and what_to_fix; returnedAt is not sent (null:
     the line that would say when it came back is left out).
   - closesOn: the piece's last day (settings.closes_on) when it is closed.
   - isNew: a part someone else recorded after this student's newest part (as the list's new_from_partner counts
     them, by the time each part was made; the route does not say when this student last changed one).
   - lastDevice: not kept anywhere; null, so the line does not show.
   - urls: each part's file is fetched once through its 60-second link and played from an object URL (the page's
     media policy takes only its own and blob: addresses), with the file remembered for the player's fallback
     (AudioPlayer.remember); a link that has run out is asked for again once. */
export const RecDataLive = (function () {
  var TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav'];
  TYPES.push('audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac');
  // What a browser may call a type the bucket takes by another name.
  /** @type {Record<string, string>} */
  var ALIAS = {
    'audio/m4a': 'audio/x-m4a',
    'audio/mp3': 'audio/mpeg',
    'audio/x-mp3': 'audio/mpeg',
    'audio/vnd.wave': 'audio/wav',
    'audio/x-aac': 'audio/aac',
    'video/webm': 'audio/webm',
    'video/mp4': 'audio/mp4',
    'application/ogg': 'audio/ogg',
  };

  /** The type a part is stored as, or '' when the bucket takes none. @param {string} mime */
  function baseType(mime) {
    var t = String(mime || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    t = ALIAS[t] || t;
    return TYPES.indexOf(t) >= 0 ? t : '';
  }

  function uuid() {
    var c = /** @type {any} */ (globalThis).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    var b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, (/** @type {number} */ x) => (x + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /** One route; a good answer, or a rejection with the server's code. @param {string} route @param {any} body */
  function ask(route, body) {
    var page = /** @type {any} */ (window).StudentPage;
    if (!page || typeof page.askClass !== 'function') return Promise.reject(new Error('not_ready'));
    return Promise.resolve(page.askClass(route, body || {})).then(function (/** @type {any} */ r) {
      if (r && r.ok === true) return r;
      var e = /** @type {any} */ (new Error((r && r.error) || 'network'));
      if (r && r.retry_after_s) e.retryAfter = r.retry_after_s;
      throw e;
    });
  }

  /** @param {any} p @param {string} [after] parts by someone else made after this are new @param {string} [me] @returns {RecPart} */
  function part(p, after, me) {
    return {
      id: p.id,
      name: p.name || '',
      by: p.by,
      speakers: Array.isArray(p.speakers) ? p.speakers : [],
      ms: Number(p.ms) || 0,
      keep: Array.isArray(p.keep) ? p.keep : [[0, Number(p.ms) || 0]],
      peaks: Array.isArray(p.peaks) ? p.peaks : [],
      mime: p.mime || '',
      at: p.at || '',
      state: p.state === 'ready' ? 'ready' : 'uploading',
      isNew: !!(me && after !== undefined && p.by !== me && String(p.at || '') > after),
    };
  }

  /** When this student last made a part: '' when they have made none. @param {any[]} parts @param {string} me */
  function lastMine(parts, me) {
    return (parts || []).reduce(
      (/** @type {string} */ m, /** @type {any} */ p) => (p.by === me && p.at > m ? p.at : m),
      '',
    );
  }

  /** @param {any} s */
  function settings(s) {
    s = s || {};
    return {
      takesRecording: s.takes_recording === true,
      minutes: s.minutes == null ? null : Number(s.minutes),
      per: s.per === 'each' ? 'each' : 'all',
      takesLink: s.takes_link === true,
      selfGroups: s.self_groups === 'yes' || s.self_groups === 'ok' ? s.self_groups : 'no',
      groupMax: s.self_group_max == null ? null : Number(s.self_group_max),
    };
  }

  /** How the piece's dates stand. @param {any} s @returns {'open' | 'late' | 'closed'} */
  function windowOf(s) {
    if (!s || !s.open) return 'closed';
    return s.late_now ? 'late' : 'open';
  }

  /** @param {any} r @returns {Recording} */
  function recording(r) {
    var after = r.status === 'draft' ? lastMine(r.parts, r.me) : undefined;
    var w = windowOf(r.settings);
    var rv = r.status === 'revise' && r.revise ? r.revise : null;
    return {
      assessmentId: r.assessment_id,
      title: '',
      parts: (r.parts || []).map((/** @type {any} */ p) => part(p, after, r.me)),
      members: (r.members || []).map((/** @type {any} */ m) => ({
        id: m.id,
        name: m.name || '',
        initials: m.initials || '',
      })),
      me: r.me,
      status: r.status || 'none',
      sentAt: r.sent_at || null,
      sentBy: r.sent_by || null,
      link: r.link && r.link.url ? { url: r.link.url, at: r.link.at } : null,
      transcript: r.transcript
        ? { by: r.transcript.by, lang: r.transcript.lang, lines: r.transcript.lines || [] }
        : null,
      targetMs: r.target_ms == null ? null : Number(r.target_ms),
      targetPer: r.target_per === 'each' ? 'each' : 'all',
      canUnsend: r.can_unsend === true,
      lastDevice: null,
      window: w,
      closesOn:
        w === 'closed' && r.settings && /^\d{4}-\d{2}-\d{2}$/.test(r.settings.closes_on || '')
          ? r.settings.closes_on
          : null,
      // Returned for revision and not yet sent again: its last day and what to fix (Sent Again).
      revise: rv ? { sendBy: rv.revise_by || '', fix: rv.what_to_fix || '', returnedAt: null } : null,
    };
  }

  /* The file to its upload link: PUT with its type; progress when the browser reports it. Resolves when the
     server has it (a file already there is an earlier try that landed). */
  function put(
    /** @type {string} */ url,
    /** @type {Blob} */ blob,
    /** @type {string} */ type,
    /** @type {any} */ onProgress,
  ) {
    return new Promise(function (resolve, reject) {
      if (!/^https:\/\//.test(url)) return reject(new Error('network'));
      var x = new XMLHttpRequest();
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', type);
      x.upload.onprogress = function (ev) {
        if (onProgress && ev.lengthComputable) onProgress(ev.loaded / ev.total);
      };
      x.onload = function () {
        if (
          (x.status >= 200 && x.status < 300) ||
          x.status === 409 ||
          /already exists|"409"/.test(x.responseText || '')
        ) {
          resolve(undefined);
        } else reject(new Error(x.status >= 500 ? 'network' : 'refused'));
      };
      x.onerror = function () {
        reject(new Error('network'));
      };
      x.send(blob);
    });
  }

  /** rec-part-finish, asked again once if the file is not there yet. @param {string} id */
  function finish(id) {
    return ask('rec-part-finish', { part_id: id }).then(null, function (/** @type {any} */ e) {
      if (!e || e.message !== 'missing') throw e;
      return new Promise(function (resolve) {
        setTimeout(resolve, 1500);
      }).then(function () {
        return ask('rec-part-finish', { part_id: id });
      });
    });
  }

  /** @type {Record<string, Record<string, string>>} piece → part id → object URL, kept while the page is open */
  var held = {};

  /** One file through its link, as an object URL the player is told the file of. @param {string} url */
  function fetchOne(url) {
    if (!/^https:\/\//.test(url)) return Promise.reject(new Error('network'));
    return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'expired' : 'network');
      return res.blob().then(function (blob) {
        var obj = URL.createObjectURL(blob);
        var AP = /** @type {any} */ (window).AudioPlayer;
        return AP && AP.remember ? AP.remember(obj, blob) : obj;
      });
    });
  }

  /** The parts' files, fetched once each; a link that ran out is asked for again once. @param {string} aid @param {Record<string, string>} links */
  function files(aid, links) {
    var mine = held[aid] || (held[aid] = {});
    var ids = Object.keys(links);
    Object.keys(mine).forEach(function (id) {
      if (ids.indexOf(id) >= 0) return;
      URL.revokeObjectURL(mine[id]);
      var AP = /** @type {any} */ (window).AudioPlayer;
      if (AP && AP.forget) AP.forget(mine[id]);
      delete mine[id];
    });
    var again = /** @type {Promise<any> | null} */ (null);
    var fresh = function () {
      return (again = again || ask('rec-links', { assessment_id: aid }).then((/** @type {any} */ r) => r.links || {}));
    };
    return Promise.all(
      ids.map(function (id) {
        if (mine[id]) return null;
        return fetchOne(links[id])
          .catch((/** @type {any} */ e) =>
            e && e.message === 'expired' ? fresh().then((/** @type {any} */ l) => fetchOne(l[id])) : Promise.reject(e),
          )
          .then(
            (/** @type {string} */ u) => (mine[id] = u),
            () => null,
          );
      }),
    ).then(function () {
      /** @type {Record<string, string>} */
      var out = {};
      ids.forEach(id => mine[id] && (out[id] = mine[id]));
      return out;
    });
  }

  var api = {
    list: function () {
      return ask('rec-list', {}).then(function (/** @type {any} */ r) {
        return (r.recordings || []).map(function (/** @type {any} */ x) {
          var s = x.summary || {};
          return {
            assessmentId: x.assessment_id,
            title: '',
            settings: settings(x.settings),
            window: windowOf(x.settings),
            summary: {
              status: s.status || 'none',
              parts: Number(s.parts) || 0,
              ms: Number(s.ms) || 0,
              lastAt: s.last_at || null,
              newFromPartner: Number(s.new_from_partner) || 0,
            },
          };
        });
      });
    },
    load: function (/** @type {string} */ aid) {
      return ask('rec', { assessment_id: aid }).then(recording);
    },
    addPart: function (/** @type {string} */ aid, /** @type {any} */ file, /** @type {any} */ onProgress) {
      var type = baseType(file && file.mime);
      if (!type || !file.blob) return Promise.reject(new Error('not_audio'));
      var body = {
        assessment_id: aid,
        name: file.name || null,
        ms: Math.max(1, Math.round(Number(file.ms) || 0)),
        peaks: (file.peaks || [])
          .slice(0, 400)
          .map((/** @type {number} */ n) => Math.max(0, Math.min(100, Math.round(n)))),
        mime: type,
        bytes: file.blob.size,
        request_id: uuid(),
      };
      return ask('rec-part-start', body)
        .then(function (/** @type {any} */ r) {
          return put(r.upload_url, file.blob, type, onProgress).then(function () {
            return finish(r.part_id);
          });
        })
        .then(function (/** @type {any} */ r) {
          return part(r.part);
        });
    },
    updatePart: function (/** @type {string} */ aid, /** @type {string} */ id, /** @type {any} */ patch) {
      return ask('rec-part-update', { part_id: id, patch: patch }).then(function (/** @type {any} */ r) {
        return part(r.part);
      });
    },
    movePart: function (/** @type {string} */ aid, /** @type {string} */ id, /** @type {string|null} */ beforeId) {
      return ask('rec-part-move', { part_id: id, before_id: beforeId || null }).then(function () {});
    },
    /** Split Here: the server makes the second half, on the same stored file. The same key again answers the same halves. */
    splitPart: function (
      /** @type {string} */ aid,
      /** @type {string} */ id,
      /** @type {number} */ at,
      /** @type {string} */ key,
    ) {
      return ask('rec-part-split', { part_id: id, at: at, request_id: key || uuid() }).then((/** @type {any} */ r) => ({
        first: part(r.part),
        second: part(r.second),
        replayed: r.replayed === true,
      }));
    },
    deletePart: function (/** @type {string} */ aid, /** @type {string} */ id) {
      return ask('rec-part-delete', { part_id: id }).then(function () {});
    },
    /** Each part's file as an object URL, by part id (see the top). */
    urls: function (/** @type {string} */ aid) {
      return ask('rec-links', { assessment_id: aid }).then(function (/** @type {any} */ r) {
        return files(aid, r.links || {});
      });
    },
    send: function (/** @type {string} */ aid, /** @type {any} */ opts) {
      var t = opts && opts.transcript ? { lang: opts.transcript.lang, lines: opts.transcript.lines } : null;
      return ask('rec-send', { assessment_id: aid, transcript: t, request_id: uuid() }).then(function () {
        return api.load(aid);
      });
    },
    unsend: function (/** @type {string} */ aid) {
      return ask('rec-unsend', { assessment_id: aid }).then(function () {
        return api.load(aid);
      });
    },
    sendLink: function (/** @type {string} */ aid, /** @type {string} */ url) {
      return ask('rec-link', { assessment_id: aid, url: url, request_id: uuid() }).then(function () {
        return api.load(aid);
      });
    },
    feedback: function (/** @type {string} */ aid) {
      return ask('rec-feedback', { assessment_id: aid }).then(function (/** @type {any} */ r) {
        return {
          comments: (r.comments || []).map((/** @type {any} */ c) => ({
            id: c.id,
            at: c.at,
            crit: c.crit || null,
            text: c.text || '',
            // A level the teacher clicked at that moment: shown as the criterion's moment, not an empty comment.
            mark: c.mark === true,
          })),
          criteria: (r.criteria || []).map((/** @type {any} */ c) => ({
            id: c.id,
            name: c.name,
            level: c.level,
            modifier: c.modifier,
          })),
        };
      });
    },
    _baseType: baseType,
    /** The routes this module asks, for the page's allow-list (s/app.js, CLASS_ROUTES). */
    ROUTES: {
      'rec-list': 1,
      rec: 1,
      'rec-part-start': 1,
      'rec-part-finish': 1,
      'rec-part-update': 1,
      'rec-part-move': 1,
      'rec-part-delete': 1,
      'rec-part-split': 1,
      'rec-links': 1,
      'rec-send': 1,
      'rec-unsend': 1,
      'rec-link': 1,
      'rec-feedback': 1,
    },
  };

  return api;
})();

window.RecDataLive = RecDataLive; // bridge until the classic files that read it import it
