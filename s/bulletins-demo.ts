// @ts-check
/* bulletins-demo.js — Bulletins: Demo Mode's sample bulletins. Moved from s/bulletins.js
   on 2026-12-06 with scripts/split/cut.mjs, as text, unchanged. s/bulletins.js hands
   over what this file uses through configure(). It loads before bulletins.js. */
/** One file on a sample bulletin: its pictures are drawn sample pages. */
interface DemoBulletinFile {
  id: string;
  kind: string;
  title: unknown;
  page_count: unknown;
  position: unknown;
  paths: string[];
}

/** A bulletin as the `bulletins` route sends it a student. */
type DemoBulletin = {
  id: string;
  kind: string;
  body: string;
  link_url: string | null;
  link_title: string | null;
  pinned: boolean;
  pinned_until: string | null;
  assessment_id: string | null;
  reactions_on: boolean;
  edited_at: string | null;
  files: DemoBulletinFile[];
  seen_at: string | null;
  reaction: string | null;
  posted_at?: string;
};

/** What s/bulletins.ts hands over (configure). */
interface DemoBulletinsDeps {
  demoMemory: { seen: Record<string, string>; reactions: Record<string, string | null> };
  w: SBulletinsWindow;
  has: (map: object, key: unknown) => key is string;
}

export const StudentBulletinsDemo = (function () {
  'use strict';

  /* Handed over by s/bulletins.js (configure). */
  let demoMemory: DemoBulletinsDeps['demoMemory'];
  let w: SBulletinsWindow;
  let has: DemoBulletinsDeps['has'];
  function configure(h: Partial<DemoBulletinsDeps>) {
    if ('demoMemory' in h) demoMemory = h.demoMemory!;
    if ('w' in h) w = h.w!;
    if ('has' in h) has = h.has!;
  }

  /* ── Demo Mode: answered on this device ────────────────────── */

  function isoAt(daysBack: number, hour: number, minute: number) {
    const d = new Date();
    d.setDate(d.getDate() - daysBack);
    d.setHours(hour, minute, 0, 0);
    // Never in the future: a sample "today at 10:15" read at 8 a.m. is five minutes ago.
    return new Date(Math.min(d.getTime(), Date.now() - 5 * 60000)).toISOString();
  }
  function isoDay(ahead: number) {
    const d = new Date();
    d.setDate(d.getDate() + ahead);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }
  function sample(n: number, more: Partial<DemoBulletin>): DemoBulletin {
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
  function demoList(student: string): DemoBulletin[] {
    if (student !== 'demo-cece') return [];
    let kept: DemoBulletin[] | null = null;
    try {
      kept =
        w.StudentData && w.StudentData.demoBulletins
          ? (w.StudentData.demoBulletins(localStorage) as DemoBulletin[] | null)
          : null;
    } catch (e) {
      kept = null;
    }
    return (kept && kept.length ? kept : demoSamples()).map(function (b) {
      const out = Object.assign({}, b);
      if (has(demoMemory.seen, b.id)) out.seen_at = demoMemory.seen[b.id];
      if (has(demoMemory.reactions, b.id)) out.reaction = demoMemory.reactions[b.id];
      return out;
    });
  }
  function demoFile(student: string, fid: string) {
    let f: DemoBulletinFile | null = null;
    demoList(student).forEach(function (b) {
      (b.files || []).forEach(function (x) {
        if (x.id === fid) f = x;
      });
    });
    return f;
  }
  function demoAnswer(route: string, body: StudentRouteBody, student: string): SBulletinAnswer {
    if (route === 'bulletins') {
      const unseen = function (who: string) {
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
      ((body.bulletin_ids || []) as string[]).forEach(function (id) {
        if (!has(demoMemory.seen, id)) demoMemory.seen[id] = new Date().toISOString();
      });
      return { ok: true, seen: ((body.bulletin_ids || []) as string[]).length };
    }
    if (route === 'bulletin-react') {
      demoMemory.reactions[body.bulletin_id as string] = body.word as string;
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
