// @ts-check
/* bulletins-demo.js — Bulletins: Demo Mode's sample bulletins. Moved from s/bulletins.js
   on 2026-12-06 with scripts/split/cut.mjs, as text, unchanged. s/bulletins.js hands
   over what this file uses through configure(). It loads before bulletins.js. */
export const StudentBulletinsDemo = (function () {
  'use strict';

  /* Handed over by s/bulletins.js (configure). */
  /** @type {any} */ let demoMemory;
  /** @type {any} */ let w;
  /** @type {any} */ let has;
  /** @param {any} h */
  function configure(h) {
    if ('demoMemory' in h) demoMemory = h.demoMemory;
    if ('w' in h) w = h.w;
    if ('has' in h) has = h.has;
  }

  /* ── Demo Mode: answered on this device ────────────────────── */

  /** @param {number} daysBack @param {number} hour @param {number} minute */
  function isoAt(daysBack, hour, minute) {
    let d = new Date();
    d.setDate(d.getDate() - daysBack);
    d.setHours(hour, minute, 0, 0);
    // Never in the future: a sample "today at 10:15" read at 8 a.m. is five minutes ago.
    return new Date(Math.min(d.getTime(), Date.now() - 5 * 60000)).toISOString();
  }
  /** @param {number} ahead */
  function isoDay(ahead) {
    let d = new Date();
    d.setDate(d.getDate() + ahead);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }
  /** @param {number} n @param {any} more */
  function sample(n, more) {
    return Object.assign(
      {
        id: 'demo-bulletin-' + n,
        kind: 'announcement',
        body: '',
        link_url: null,
        link_title: null,
        pinned: false,
        pinned_until: null,
        assessment_id: null,
        reactions_on: false,
        edited_at: null,
        files: [],
        seen_at: null,
        reaction: null,
      },
      more,
    );
  }
  /* The board's samples (C1, C2), for the sample class when the teacher's Demo
     Mode has written none on this device: a reminder linked to the Science
     Fair Proposal, a link, a photo of the board and a reading with
     Reactions, the last two not seen yet. */
  function demoSamples() {
    return [
      sample(1, {
        kind: 'reminder',
        body: 'Your Science Fair Proposal is due soon. Bring the question you want to test.',
        pinned: true,
        pinned_until: isoDay(4),
        assessment_id: 'demo-fair',
        posted_at: isoAt(2, 8, 42),
        seen_at: isoAt(2, 9, 0),
      }),
      sample(2, {
        body: 'Watch the first 6 minutes before class tomorrow. We’ll use it to start the cell model.',
        link_url: 'https://www.youtube.com/watch?v=inside-a-cell',
        link_title: 'Inside a Cell (video)',
        posted_at: isoAt(1, 14, 30),
        seen_at: isoAt(1, 15, 0),
      }),
      sample(3, {
        files: [
          {
            id: 'demo-bulletin-file-board',
            kind: 'photo',
            title: 'Photo',
            page_count: 1,
            position: 1,
            paths: ['/assets/sample-bulletins/cell-board-1.svg'],
          },
        ],
        posted_at: isoAt(0, 9, 58),
      }),
      sample(4, {
        body: 'Read the Cell Theory pages before Thursday’s lab. Bring one question.',
        reactions_on: true,
        files: [
          {
            id: 'demo-bulletin-file-reading',
            kind: 'pdf',
            title: 'Cell Theory Reading',
            page_count: 2,
            position: 1,
            paths: ['/assets/sample-bulletins/cell-theory-1.svg', '/assets/sample-bulletins/cell-theory-2.svg'],
          },
        ],
        posted_at: isoAt(0, 10, 15),
      }),
    ];
  }
  // The sample class's bulletins (the second sample class has none, so it opens on Assignments).
  /** @param {string} student @returns {any[]} */
  function demoList(student) {
    if (student !== 'demo-cece') return [];
    /** @type {any} */
    let kept = null;
    try {
      kept = w.StudentData && w.StudentData.demoBulletins ? w.StudentData.demoBulletins(localStorage) : null;
    } catch (e) {
      kept = null;
    }
    return (kept && kept.length ? kept : demoSamples()).map(function (/** @type {any} */ b) {
      let out = Object.assign({}, b);
      if (has(demoMemory.seen, b.id)) out.seen_at = demoMemory.seen[b.id];
      if (has(demoMemory.reactions, b.id)) out.reaction = demoMemory.reactions[b.id];
      return out;
    });
  }
  /** @param {string} student @param {string} fid */
  function demoFile(student, fid) {
    /** @type {any} */
    let f = null;
    demoList(student).forEach(function (b) {
      (b.files || []).forEach(function (/** @type {any} */ x) {
        if (x.id === fid) f = x;
      });
    });
    return f;
  }
  /** @param {string} route @param {any} body @param {string} student */
  function demoAnswer(route, body, student) {
    if (route === 'bulletins') {
      let unseen = function (/** @type {string} */ who) {
        return demoList(who).filter(function (b) {
          return !b.seen_at;
        }).length;
      };
      // Every sample class's count, as the server counts every class on the device.
      return {
        ok: true,
        bulletins: demoList(student),
        new: ['demo-cece', 'demo-cece-hum'].map(function (who) {
          return { enrollment_id: who, count: unseen(who) };
        }),
      };
    }
    if (route === 'bulletin-seen') {
      (body.bulletin_ids || []).forEach(function (/** @type {string} */ id) {
        if (!has(demoMemory.seen, id)) demoMemory.seen[id] = new Date().toISOString();
      });
      return { ok: true, seen: (body.bulletin_ids || []).length };
    }
    if (route === 'bulletin-react') {
      demoMemory.reactions[body.bulletin_id] = body.word;
      return { ok: true, reaction: body.word };
    }
    return { ok: false, error: 'not_found' };
  }

  return {
    configure: configure,
    demoAnswer: demoAnswer,
    demoFile: demoFile,
  };
})();

window.StudentBulletinsDemo = StudentBulletinsDemo; // bridge until the classic files that read it import it
