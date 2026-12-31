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
/** One made-up part: name, who recorded it, who speaks, seconds, and whether it is new from someone else. */
type DemoPartRow = [string, string, string[], number, boolean?];
/** A preset: its parts, its members, its status and what else it sets. */
type DemoPreset = [DemoPartRow[], RecMember[], Recording['status'], DemoExtras];
interface DemoExtras {
  sent?: boolean;
  feedback?: boolean;
  window?: 'open' | 'late' | 'closed';
  group?: boolean;
}
/** The made-up recording and what goes with it. */
export interface DemoDb {
  settings: RecSettings;
  rec: Recording;
  feedback: { comments: RecComment[]; criteria: RecCriterion[] };
  urls: Record<string, string>;
  /** Split requests already served, by key, to the second half's id (s/rec-data-split.ts). */
  splits?: Record<string, string>;
  /** How many splits have been made, for the second halves' ids. */
  n?: number;
}

export const RecData = (function () {
  'use strict';
  const M = window.RecordingModel;
  const SAMPLE = '/assets/sample-audio/part-';
  const F = window.RecDataFiles;
  const SETTINGS: RecSettings = {
    takesRecording: true,
    minutes: 8,
    per: 'all',
    takesLink: true,
    selfGroups: 'no',
    groupMax: null,
  };
  const AID = 'demo-rec-1';
  const TITLE = 'The Conscription Crisis';
  const ME = 'st1';
  const PAIR: RecMember[] = [mem(ME, 'You', 'You'), mem('st10', 'Jordan Kim', 'JK')];
  const GROUP: RecMember[] = [
    PAIR[0],
    PAIR[1],
    mem('st3', 'Sam Blackwood', 'SB'),
    mem('dm-ines', 'Ines Larsen', 'IL'),
    mem('dm-ali', 'Ali Hussein', 'AH'),
    mem('st2', 'Noor Amin', 'NA'),
    mem('st5', 'Mateo Castro', 'MC'),
    mem('st8', 'Fatima Haddad', 'FH'),
  ];
  const THREE: DemoPartRow[] = [
    ['Part 1', ME, [ME], 220],
    ['Part 2', 'st10', ['st10'], 245],
    ['Part 3', ME, [ME], 72],
  ];
  const ALI3 = ['dm-ali', 'st2', 'st5'];
  // [name, recorded by, speakers, seconds, new from someone else since you looked]
  const GROUP_PARTS: DemoPartRow[] = [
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
  const CROWD = GROUP.concat([
    mem('dm-li', 'Li Wei Zhang-Fernandez Okonkwo', 'LZ'),
    mem('dm-ro', 'Rosa Delgado', 'RD'),
    mem('dm-ta', 'Tariq Mansour', 'TM'),
    mem('dm-mi', 'Mikayla Thunderbird', 'MT'),
  ]);
  const CROWD_PARTS = Array.from({ length: 30 }, function (_, i): DemoPartRow {
    const by = CROWD[i % 12].id;
    const also = i % 5 === 0 ? [CROWD[(i + 1) % 12].id, CROWD[(i + 2) % 12].id] : [];
    const name = i === 3 ? 'Reactions Across the Prairies' : 'Part ' + (i + 1);
    return [name, by, [by].concat(also), 40 + ((i * 37) % 90), i >= 27];
  });
  const CRITERIA = [
    { id: 'communicating', name: 'Communicating', level: 3 },
    { id: 'creative', name: 'Creative Thinking', level: 4 },
  ];
  const COMMENTS = [
    { id: 'dc-1', at: 134000, crit: 'communicating', text: 'Your reason here is clear and in your own words.' },
    { id: 'dc-2', at: 330000, crit: 'creative', text: 'A fresh way to look at it. Tell us more.' },
  ];
  // A mark: the teacher clicked a level at this moment (an id that starts mk-, no words). The revise preset has one.
  const MARK = { id: 'mk-dc-3', at: 412000, crit: 'communicating', text: '', mark: true };
  const WHAT_TO_FIX = 'Say more about why the vote split the country, in the closing part.';
  // preset → [parts, members, status, extras]
  const PRESETS: Record<string, DemoPreset> = {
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
    partner: [[THREE[0], Object.assign(THREE[1].slice(), { 4: true }) as DemoPartRow], PAIR, 'draft', {}],
    sent: [THREE, PAIR, 'sent', { sent: true }],
    returned: [THREE, PAIR, 'returned', { sent: true, feedback: true }],
    revise: [THREE, PAIR, 'revise', { sent: true, feedback: true }],
    late: [THREE.slice(0, 1), PAIR, 'draft', { window: 'late' }],
    closed: [THREE.slice(0, 1), PAIR, 'draft', { window: 'closed' }],
    group: [GROUP_PARTS, GROUP, 'draft', { group: true }],
    crowd: [CROWD_PARTS, CROWD, 'draft', { group: true }],
  };

  function mem(id: string, name: string, initials: string) {
    return { id: id, name: name, initials: initials };
  }

  const live = { on: false, n: 0 };
  let db: DemoDb | null = null;

  function partFrom(row: DemoPartRow, i: number) {
    const ms = row[3] * 1000;
    const part: RecPart = {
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
    const now = Date.now();
    return {
      sendBy: new Date(now + 3 * 86400000).toISOString().slice(0, 10),
      fix: WHAT_TO_FIX,
      returnedAt: new Date(now - 12 * 3600000).toISOString(),
    };
  }

  function build(preset: string) {
    const def: DemoPreset = PRESETS[preset] || PRESETS.none;
    const parts = def[0].map(function (row, i) {
      return partFrom(row, i);
    });
    const x = def[3];
    const rec = {
      assessmentId: AID,
      title: TITLE,
      window: x.window || 'open',
      parts: parts,
      members: def[1].map(function (m) {
        return Object.assign({}, m);
      }),
      me: ME,
      status: def[2],
      sentAt: x.sent ? '2026-12-03T22:10:00.000Z' : null,
      sentBy: x.sent ? ME : null,
      link: null,
      transcript: null,
      targetMs: 480000,
      targetPer: 'all' as const,
      canUnsend: def[2] === 'sent',
      lastDevice: parts.length ? ('phone' as const) : null,
      closesOn: x.window === 'closed' ? new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10) : null,
      // Returned for revision and not yet sent again (Sent Again): the revision's last day and what to fix.
      revise: def[2] === 'revise' ? reviseOf() : null,
    };
    const settings = Object.assign(
      {},
      SETTINGS,
      x.group ? { selfGroups: 'yes' as const } : { selfGroups: 'ok' as const },
    );
    return {
      settings: settings,
      rec: rec,
      feedback: x.feedback
        ? { comments: COMMENTS.concat(def[2] === 'revise' ? [MARK] : []), criteria: CRITERIA.slice() }
        : { comments: [], criteria: [] },
      urls: {},
    };
  }

  /** Start the made-up recording at a preset. Returns the piece's id.*/
  function demo(preset: string) {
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
    return db!;
  }

  function need(aid: string) {
    const s = state();
    if (aid !== AID) throw new Error('not_found');
    return s;
  }

  function summary(s: DemoDb) {
    const r = s.rec;
    const last = r.parts.reduce(function (m: string, p: RecPart) {
      return p.at > m ? p.at : m;
    }, '');
    return {
      status: r.status,
      parts: r.parts.length,
      ms: M.total(r.parts),
      lastAt: r.sentAt || last || null,
      newFromPartner: r.parts.filter(function (p: RecPart) {
        return p.isNew && p.by !== r.me;
      }).length,
    };
  }

  const copy = window.RecDataSplit.copy;

  function editable(rec: Recording) {
    if (rec.status === 'sent' || rec.status === 'returned') throw new Error('locked');
  }

  function partOf(rec: Recording, id: string) {
    const p = rec.parts.filter(function (x) {
      return x.id === id;
    })[0];
    if (!p) throw new Error('not_found');
    return p;
  }

  const demoApi = {
    list: function () {
      const s = state();
      const row = { assessmentId: AID, title: TITLE, window: s.rec.window, settings: copy(s.settings) };
      return [Object.assign(row, { summary: summary(s) })];
    },
    load: function (aid: string) {
      return copy(need(aid).rec);
    },
    addPart: function (
      aid: string,
      file: { blob?: Blob; mime?: string; ms?: number; peaks?: number[]; name?: string },
      onProgress?: (p: number) => void,
    ) {
      const s = need(aid);
      editable(s.rec);
      live.n += 1;
      const ms = Math.max(0, Math.round(file.ms || 0));
      const part: RecPart = {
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
      s.urls[part.id] = file.blob ? F.remembered(file.blob) : SAMPLE + '1.wav';
      s.rec.parts.push(part);
      if (s.rec.status === 'none') s.rec.status = 'draft';
      if (typeof onProgress === 'function') onProgress(1);
      return copy(part);
    },
    updatePart: function (aid: string, id: string, patch: Partial<RecPart>) {
      const s = need(aid);
      editable(s.rec);
      const p = partOf(s.rec, id);
      const edits = patch.keep !== undefined; // anyone in the group may tag who speaks (Who's Speaking)
      if (edits && p.by !== s.rec.me) throw new Error('not_yours');
      if (patch.name !== undefined) p.name = String(patch.name).slice(0, 30);
      if (patch.keep !== undefined) p.keep = copy(patch.keep);
      if (patch.speakers !== undefined) p.speakers = patch.speakers.slice();
      return copy(p);
    },
    movePart: function (aid: string, id: string, beforeId: string | null) {
      const s = need(aid);
      editable(s.rec);
      const p = partOf(s.rec, id);
      const rest = s.rec.parts.filter(function (x) {
        return x !== p;
      });
      const at = beforeId ? rest.findIndex(x => x.id === beforeId) : -1;
      rest.splice(at < 0 ? rest.length : at, 0, p);
      s.rec.parts = rest;
    },
    deletePart: function (aid: string, id: string) {
      const s = need(aid);
      editable(s.rec);
      if (partOf(s.rec, id).by !== s.rec.me) throw new Error('not_yours');
      window.RecDataSplit.release(s, id); // a split's other half may still play the file
      s.rec.parts = s.rec.parts.filter(x => x.id !== id);
      if (!s.rec.parts.length && !s.rec.link) s.rec.status = 'none';
    },
    /**
     * Split Here: s/rec-data-split.js.
     **/
    splitPart: function (aid: string, id: string, at: number, key: string) {
      const s = need(aid);
      editable(s.rec);
      return window.RecDataSplit.demo(s, partOf(s.rec, id), at, key);
    },
    urls: function (aid: string) {
      const parts = need(aid).rec.parts;
      const urls = need(aid).urls;
      return Promise.all(parts.map((p: RecPart) => urls[p.id] || F.sampleUrl(p.sample || 1))).then(function (
        list: string[],
      ) {
        const out: Record<string, string> = {};
        parts.forEach((p: RecPart, i: number) => (out[p.id] = list[i]));
        return out;
      });
    },
    send: function (aid: string, opts?: { transcript?: RecTranscript }) {
      const s = need(aid);
      editable(s.rec);
      if (!s.rec.parts.length) throw new Error('nothing_to_send');
      s.rec.status = 'sent';
      s.rec.sentAt = new Date().toISOString();
      s.rec.sentBy = s.rec.me;
      s.rec.canUnsend = true;
      // Sent again: the revision is in.
      s.rec.revise = null;
      s.rec.parts.forEach((p: RecPart) => delete p.isNew);
      const t = opts && opts.transcript;
      s.rec.transcript = t ? Object.assign({ by: 'students', lang: 'en', lines: [] }, copy(t)) : null;
      return copy(s.rec);
    },
    unsend: function (aid: string) {
      const s = need(aid);
      if (s.rec.status !== 'sent' || !s.rec.canUnsend) throw new Error('locked');
      s.rec.status = 'draft';
      s.rec.canUnsend = false;
      s.rec.sentAt = null;
      return copy(s.rec);
    },
    sendLink: function (aid: string, url: string) {
      const s = need(aid);
      editable(s.rec);
      if (!/^https?:\/\/\S+$/i.test(String(url || '').trim())) throw new Error('bad_link');
      const now = new Date().toISOString();
      s.rec.link = { url: String(url).trim(), at: now };
      s.rec.status = 'sent';
      s.rec.sentAt = now;
      s.rec.sentBy = s.rec.me;
      s.rec.canUnsend = true;
      return copy(s.rec);
    },
    feedback: function (aid: string) {
      const s = need(aid);
      return s.rec.status === 'returned' || s.rec.status === 'revise'
        ? {
            comments: copy(s.feedback.comments).map((c: RecComment) => Object.assign({ mark: false }, c)),
            criteria: copy(s.feedback.criteria),
          }
        : { comments: [], criteria: [] };
    },
  };

  const api: Record<string, any> = { demo: demo, presets: Object.keys(PRESETS) }; // any: the seam's calls are made by name from demoApi's keys; callers read each reply as the seam's own type (RecPart, Recording, RecListRow), and typing the map by key shows about fifteen mismatches in other files
  Object.keys(demoApi).forEach(function (name) {
    api[name] = function () {
      const args = arguments as ArrayLike<unknown> as unknown[];
      return new Promise(function (resolve, reject) {
        if (isDemo()) {
          resolve((demoApi[name as keyof typeof demoApi] as (...a: unknown[]) => unknown).apply(null, args));
          return;
        }
        const liveApi = window.RecDataLive as Record<string, unknown> | undefined;
        const Shape = window.RecShape;
        if (!liveApi || typeof liveApi[name] !== 'function' || !Shape) return reject(new Error('not_ready'));
        // A part's id is the server's: one made on this page (RecordingModel.split's '<id>~2') never goes to it.
        if (/Part$/.test(name) && name !== 'addPart' && /~/.test(String(args[1])))
          return reject(Shape.refusal('not_found'));
        Promise.resolve((liveApi[name] as (...a: unknown[]) => unknown).apply(liveApi, args)).then(
          (v: unknown) => resolve(Shape.answer(name, v)),
          (e: Error) => reject(Shape.refusal(e)),
        );
      });
    };
  });

  return api;
})();

window.RecData = RecData; // bridge until the classic files that read it import it
