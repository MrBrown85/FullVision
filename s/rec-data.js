// @ts-check
/* RecData: the student page's recordings, one small data module the screens are
   written against (docs/plans/audio-submissions-plan.md, "The seam"). Every call
   returns a Promise.

   Demo Mode (RecData.demo(preset) was called, or the address starts #demo-card)
   keeps a made-up recording in memory: a part a student records or adds is a
   Blob with an object URL; a preset's parts share the two sample files in
   assets/sample-audio/ (about 11 s each), while their `ms` are the preset's, so
   a screen shows the artboards' numbers. Outside Demo Mode every call goes to
   window.RecDataLive (the database slice) and rejects Error('not_ready') until
   that exists.

   The shapes and the refusal codes are s/rec-shape.js's (RecShape): every live
   answer is put in that shape there, and every live refusal named by the seam's
   code, so the screens read one shape whichever half answered. Added to the
   plan's shapes: a Recording and a list row carry `title` and `window` ('open' |
   'late' | 'closed', how the piece's own dates stand), a Recording `closesOn`
   and `revise` ({ sendBy, fix, returnedAt } while it is returned for revision),
   and RecData.demo returns the piece's id. */
(function () {
  var M = /** @type {any} */ (window).RecordingModel;
  var SAMPLE = '/assets/sample-audio/part-';
  var SETTINGS = { takesRecording: true, minutes: 8, per: 'all', takesLink: true, selfGroups: 'no', groupMax: null };
  var AID = 'demo-rec-1';
  var TITLE = 'The Conscription Crisis';
  var ME = 'st1';
  var PAIR = [mem(ME, 'You', 'You'), mem('st10', 'Jordan Kim', 'JK')];
  var GROUP = [
    PAIR[0],
    PAIR[1],
    mem('st3', 'Sam Blackwood', 'SB'),
    mem('dm-ines', 'Ines Larsen', 'IL'),
    mem('dm-ali', 'Ali Hussein', 'AH'),
    mem('st2', 'Noor Amin', 'NA'),
    mem('st5', 'Mateo Castro', 'MC'),
    mem('st8', 'Fatima Haddad', 'FH'),
  ];
  var THREE = [
    ['Part 1', ME, [ME], 220],
    ['Part 2', 'st10', ['st10'], 245],
    ['Part 3', ME, [ME], 72],
  ];
  var ALI3 = ['dm-ali', 'st2', 'st5'];
  // [name, recorded by, speakers, seconds, new from someone else since you looked]
  var GROUP_PARTS = [
    ['Opening', ME, [ME, 'st10'], 110],
    ['Mackenzie King', 'st3', ['st3'], 125, true],
    ['Quebec Responds', 'dm-ines', ['dm-ines'], 100, true],
    ['Interview, Part 1', 'dm-ali', ALI3, 192, true],
    ['The 1944 Crisis', 'st10', ['st10'], 118],
    ['My Take', ME, [ME], 80],
    ['Interview, Part 2', 'dm-ali', ALI3, 85],
    ['Conscription in Ontario', 'st8', ['st8'], 70],
    ['Reactions at Home', 'st2', ['st2'], 90],
    ['What Changed', 'st5', ['st5'], 55],
    ['Closing', 'st10', ['st10'], 75],
  ];
  // The stress test: twelve people (one with a long name), thirty parts, three new from others (`crowd`).
  var CROWD = GROUP.concat([
    mem('dm-li', 'Li Wei Zhang-Fernandez Okonkwo', 'LZ'),
    mem('dm-ro', 'Rosa Delgado', 'RD'),
    mem('dm-ta', 'Tariq Mansour', 'TM'),
    mem('dm-mi', 'Mikayla Thunderbird', 'MT'),
  ]);
  var CROWD_PARTS = Array.from({ length: 30 }, function (_, i) {
    var by = CROWD[i % 12].id;
    var also = i % 5 === 0 ? [CROWD[(i + 1) % 12].id, CROWD[(i + 2) % 12].id] : [];
    var name = i === 3 ? 'Reactions Across the Prairies' : 'Part ' + (i + 1);
    return [name, by, [by].concat(also), 40 + ((i * 37) % 90), i >= 27];
  });
  var CRITERIA = [
    { id: 'communicating', name: 'Communicating', level: 3 },
    { id: 'creative', name: 'Creative Thinking', level: 4 },
  ];
  var COMMENTS = [
    { id: 'dc-1', at: 134000, crit: 'communicating', text: 'Your reason here is clear and in your own words.' },
    { id: 'dc-2', at: 330000, crit: 'creative', text: 'A fresh way to look at it. Tell us more.' },
  ];
  // A mark: the teacher clicked a level at this moment (an id that starts mk-, no words). The revise preset has one.
  var MARK = { id: 'mk-dc-3', at: 412000, crit: 'communicating', text: '', mark: true };
  var WHAT_TO_FIX = 'Say more about why the vote split the country, in the closing part.';
  // preset → [parts, members, status, extras]
  var PRESETS = {
    none: [[], PAIR, 'none', {}],
    draft: [
      [
        ['Part 1', ME, [ME], 160],
        ['Part 2', ME, [ME], 132],
      ],
      PAIR,
      'draft',
      {},
    ],
    partner: [[THREE[0], Object.assign(THREE[1].slice(), { 4: true })], PAIR, 'draft', {}],
    sent: [THREE, PAIR, 'sent', { sent: true }],
    returned: [THREE, PAIR, 'returned', { sent: true, feedback: true }],
    revise: [THREE, PAIR, 'revise', { sent: true, feedback: true }],
    late: [THREE.slice(0, 1), PAIR, 'draft', { window: 'late' }],
    closed: [THREE.slice(0, 1), PAIR, 'draft', { window: 'closed' }],
    group: [GROUP_PARTS, GROUP, 'draft', { group: true }],
    crowd: [CROWD_PARTS, CROWD, 'draft', { group: true }],
  };

  /** @param {string} id @param {string} name @param {string} initials */
  function mem(id, name, initials) {
    return { id: id, name: name, initials: initials };
  }

  var live = { on: false, n: 0 };
  /** @type {any} */
  var db = null;

  /** @param {any[]} row @param {number} i */
  function partFrom(row, i) {
    var ms = row[3] * 1000;
    var part = {
      id: 'dp-' + (i + 1),
      name: row[0].indexOf('Part ') === 0 ? '' : row[0],
      by: row[1],
      speakers: row[2].slice(),
      ms: ms,
      keep: [[0, ms]],
      peaks: M.samplePeaks(i + 1, Math.min(400, Math.max(20, Math.round(row[3] * 1.5)))),
      mime: 'audio/wav',
      at: '2026-12-02T' + (16 + (i % 6)) + ':0' + (i % 10) + ':00.000Z',
      state: 'ready',
      sample: (i % 2) + 1,
    };
    if (row[4]) part.isNew = true;
    return part;
  }

  function reviseOf() {
    var now = Date.now();
    return {
      sendBy: new Date(now + 3 * 86400000).toISOString().slice(0, 10),
      fix: WHAT_TO_FIX,
      returnedAt: new Date(now - 12 * 3600000).toISOString(),
    };
  }

  /** @param {string} preset */
  function build(preset) {
    var def = /** @type {any} */ (PRESETS)[preset] || PRESETS.none;
    var parts = def[0].map(function (/** @type {any} */ row, /** @type {number} */ i) {
      return partFrom(row, i);
    });
    var x = def[3];
    var rec = {
      assessmentId: AID,
      title: TITLE,
      window: x.window || 'open',
      parts: parts,
      members: def[1].map(function (/** @type {any} */ m) {
        return Object.assign({}, m);
      }),
      me: ME,
      status: def[2],
      sentAt: x.sent ? '2026-12-03T22:10:00.000Z' : null,
      sentBy: x.sent ? ME : null,
      link: null,
      transcript: null,
      targetMs: 480000,
      targetPer: 'all',
      canUnsend: def[2] === 'sent',
      lastDevice: parts.length ? 'phone' : null,
      closesOn: x.window === 'closed' ? new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10) : null,
      // Returned for revision and not yet sent again (Sent Again): the revision's last day and what to fix.
      revise: def[2] === 'revise' ? reviseOf() : null,
    };
    var settings = Object.assign({}, SETTINGS, x.group ? { selfGroups: 'yes' } : { selfGroups: 'ok' });
    return {
      settings: settings,
      rec: rec,
      feedback: x.feedback
        ? { comments: COMMENTS.concat(def[2] === 'revise' ? [MARK] : []), criteria: CRITERIA.slice() }
        : { comments: [], criteria: [] },
      urls: {},
    };
  }

  /** Start the made-up recording at a preset. Returns the piece's id. @param {string} preset */
  function demo(preset) {
    db = build(String(preset || 'none'));
    live.on = true;
    return AID;
  }

  function isDemo() {
    if (live.on) return true;
    try {
      return /^#demo-card/i.test(location.hash || '');
    } catch (e) {
      return false;
    }
  }

  function state() {
    if (!db) demo('none');
    return db;
  }

  /** @param {string} aid */
  function need(aid) {
    var s = state();
    if (aid !== AID) throw new Error('not_found');
    return s;
  }

  /** @param {any} s */
  function summary(s) {
    var r = s.rec;
    var last = r.parts.reduce(function (/** @type {string} */ m, /** @type {any} */ p) {
      return p.at > m ? p.at : m;
    }, '');
    return {
      status: r.status,
      parts: r.parts.length,
      ms: M.total(r.parts),
      lastAt: r.sentAt || last || null,
      newFromPartner: r.parts.filter(function (/** @type {any} */ p) {
        return p.isNew && p.by !== r.me;
      }).length,
    };
  }

  var samples = /** @type {Record<string, Promise<string>>} */ ({});
  /** A Demo sample, fetched once and played from an object URL like a sent file, so seeking never needs the host to answer Range requests (its address when it cannot be fetched). @param {number} n @returns {Promise<string>} */
  function sampleUrl(n) {
    var path = SAMPLE + n + '.wav';
    if (typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve(path);
    var got = r => (r.ok ? r.blob() : Promise.reject(r));
    return (samples[n] =
      samples[n] ||
      fetch(path)
        .then(got)
        .then(remembered, () => (delete samples[n], path)));
  }

  /** An object URL for a recorded part, with the player told which file it stands for (AudioPlayer.remember), so a device that cannot play Opus can still decode it. @param {Blob} blob */
  function remembered(blob) {
    var url = URL.createObjectURL(blob);
    var AP = /** @type {any} */ (window).AudioPlayer;
    return AP && AP.remember ? AP.remember(url, blob) : url;
  }

  /** @param {any} v */
  function copy(v) {
    return JSON.parse(JSON.stringify(v));
  }

  /** @param {any} rec */
  function editable(rec) {
    if (rec.status === 'sent' || rec.status === 'returned') throw new Error('locked');
  }

  /** @param {any} rec @param {string} id */
  function partOf(rec, id) {
    var p = rec.parts.filter(function (/** @type {any} */ x) {
      return x.id === id;
    })[0];
    if (!p) throw new Error('not_found');
    return p;
  }

  var demoApi = {
    list: function () {
      var s = state();
      var row = { assessmentId: AID, title: TITLE, window: s.rec.window, settings: copy(s.settings) };
      return [Object.assign(row, { summary: summary(s) })];
    },
    load: function (/** @type {string} */ aid) {
      return copy(need(aid).rec);
    },
    addPart: function (/** @type {string} */ aid, /** @type {any} */ file, /** @type {any} */ onProgress) {
      var s = need(aid);
      editable(s.rec);
      live.n += 1;
      var ms = Math.max(0, Math.round(file.ms || 0));
      var part = {
        id: 'rp-' + live.n,
        name: String(file.name || '').slice(0, 30),
        by: s.rec.me,
        speakers: [s.rec.me],
        ms: ms,
        keep: [[0, ms]],
        peaks: (file.peaks || []).slice(0, 400),
        mime: file.mime || (file.blob && file.blob.type) || 'audio/webm',
        at: new Date().toISOString(),
        state: 'ready',
      };
      s.urls[part.id] = file.blob ? remembered(file.blob) : SAMPLE + '1.wav';
      s.rec.parts.push(part);
      if (s.rec.status === 'none') s.rec.status = 'draft';
      if (typeof onProgress === 'function') onProgress(1);
      return copy(part);
    },
    updatePart: function (/** @type {string} */ aid, /** @type {string} */ id, /** @type {any} */ patch) {
      var s = need(aid);
      editable(s.rec);
      var p = partOf(s.rec, id);
      var edits = patch.keep !== undefined; // anyone in the group may tag who speaks (Who's Speaking)
      if (edits && p.by !== s.rec.me) throw new Error('not_yours');
      if (patch.name !== undefined) p.name = String(patch.name).slice(0, 30);
      if (patch.keep !== undefined) p.keep = copy(patch.keep);
      if (patch.speakers !== undefined) p.speakers = patch.speakers.slice();
      return copy(p);
    },
    movePart: function (/** @type {string} */ aid, /** @type {string} */ id, /** @type {string | null} */ beforeId) {
      var s = need(aid);
      editable(s.rec);
      var p = partOf(s.rec, id);
      var rest = s.rec.parts.filter(function (/** @type {any} */ x) {
        return x !== p;
      });
      var at = beforeId ? rest.findIndex((/** @type {any} */ x) => x.id === beforeId) : -1;
      rest.splice(at < 0 ? rest.length : at, 0, p);
      s.rec.parts = rest;
    },
    deletePart: function (/** @type {string} */ aid, /** @type {string} */ id) {
      var s = need(aid);
      editable(s.rec);
      if (partOf(s.rec, id).by !== s.rec.me) throw new Error('not_yours');
      s.rec.parts = s.rec.parts.filter((/** @type {any} */ x) => x.id !== id);
      if (!s.rec.parts.length && !s.rec.link) s.rec.status = 'none';
    },
    urls: function (/** @type {string} */ aid) {
      var parts = need(aid).rec.parts;
      var urls = need(aid).urls;
      return Promise.all(parts.map((/** @type {any} */ p) => urls[p.id] || sampleUrl(p.sample || 1))).then(
        function (/** @type {string[]} */ list) {
          /** @type {Record<string, string>} */
          var out = {};
          parts.forEach((/** @type {any} */ p, /** @type {number} */ i) => (out[p.id] = list[i]));
          return out;
        },
      );
    },
    send: function (/** @type {string} */ aid, /** @type {any} */ opts) {
      var s = need(aid);
      editable(s.rec);
      if (!s.rec.parts.length) throw new Error('nothing_to_send');
      s.rec.status = 'sent';
      s.rec.sentAt = new Date().toISOString();
      s.rec.sentBy = s.rec.me;
      s.rec.canUnsend = true;
      // Sent again: the revision is in.
      s.rec.revise = null;
      s.rec.parts.forEach((/** @type {any} */ p) => delete p.isNew);
      var t = opts && opts.transcript;
      s.rec.transcript = t ? Object.assign({ by: 'students', lang: 'en', lines: [] }, copy(t)) : null;
      return copy(s.rec);
    },
    unsend: function (/** @type {string} */ aid) {
      var s = need(aid);
      if (s.rec.status !== 'sent' || !s.rec.canUnsend) throw new Error('locked');
      s.rec.status = 'draft';
      s.rec.canUnsend = false;
      s.rec.sentAt = null;
      return copy(s.rec);
    },
    sendLink: function (/** @type {string} */ aid, /** @type {string} */ url) {
      var s = need(aid);
      editable(s.rec);
      if (!/^https?:\/\/\S+$/i.test(String(url || '').trim())) throw new Error('bad_link');
      var now = new Date().toISOString();
      s.rec.link = { url: String(url).trim(), at: now };
      s.rec.status = 'sent';
      s.rec.sentAt = now;
      s.rec.sentBy = s.rec.me;
      s.rec.canUnsend = true;
      return copy(s.rec);
    },
    feedback: function (/** @type {string} */ aid) {
      var s = need(aid);
      return s.rec.status === 'returned' || s.rec.status === 'revise'
        ? {
            comments: copy(s.feedback.comments).map((/** @type {any} */ c) => Object.assign({ mark: false }, c)),
            criteria: copy(s.feedback.criteria),
          }
        : { comments: [], criteria: [] };
    },
  };

  /** @type {Record<string, any>} */
  var api = { demo: demo, presets: Object.keys(PRESETS) };
  Object.keys(demoApi).forEach(function (name) {
    api[name] = function () {
      var args = arguments;
      return new Promise(function (resolve, reject) {
        if (isDemo()) {
          resolve(/** @type {any} */ (demoApi)[name].apply(null, args));
          return;
        }
        var liveApi = /** @type {any} */ (window).RecDataLive;
        var Shape = /** @type {any} */ (window).RecShape;
        if (!liveApi || typeof liveApi[name] !== 'function' || !Shape) return reject(new Error('not_ready'));
        // A part's id is the server's: one made on this page (RecordingModel.split's '<id>~2') never goes to it.
        if (/Part$/.test(name) && name !== 'addPart' && /~/.test(String(args[1])))
          return reject(Shape.refusal('not_found'));
        Promise.resolve(liveApi[name].apply(liveApi, args)).then(
          (/** @type {any} */ v) => resolve(Shape.answer(name, v)),
          (/** @type {any} */ e) => reject(Shape.refusal(e)),
        );
      });
    };
  });

  /** @type {any} */ (window).RecData = api;
})();
