// @ts-check
/* TakeSyncLive: the live half of TakeSync (s/take-sync.js; docs/plans/audio-submissions-plan.md, "A take is saved to
   the server as it is recorded"). The queue (s/take-sync-queue.js) calls start, links, put, drop, list and read; each
   asks the student-submit edge function's rec-take-* routes (supabase/functions/student-submit/take-routes.ts)
   through StudentPage.askClass, with the student's own session, and the database holds every rule
   (migrations/2026120108_recording_takes.sql). Every call resolves, or rejects with an Error whose message is one of
   the seam's codes: piece_too_big, piece_conflict, too_many_pieces, link_expired, take_gone, session_ended, or
   network for anything else (the queue waits and tries again).

   - The take's id on the server is the device's own (TakeSync makes a UUID), so the same take started again after a
     sign-in is the same take. A device without crypto.randomUUID makes another kind of id; it is turned into a UUID
     the same way every time.
   - A newer take replaces the student's older one for that piece, as the Demo half does: the server answers
     take_exists naming the older, and the start is asked again naming it. A carried take (TakeSync.carry) never
     replaces one: take_exists, or gone (its old pieces still queued for deletion), is take_gone. Within 60 seconds of a piece of the older
     landing from another device the server refuses (elsewhere) and the queue tries again later.
   - A piece goes straight to its one-time upload link (PUT, application/octet-stream, with keepalive as the page
     closes) and nothing else is asked. Its length (at most 15 seconds) rides with the next rec-take-links call; one
     that never gets there counts as 10 seconds on the server. A repeat of a piece that landed (Storage answers 409)
     asks rec-take-links with no new names whether it landed with the same size (it succeeds) or another
     (piece_conflict). The server never reads a piece; the length is only for the time a recovery shows.
   - Every call but the drop carries this device's own id (TakeSync.deviceId, on each take): the server keeps only
     its SHA-256 and answers elsewhere only to ANOTHER device, so the same phone reopening gets its take back at once.
   - The student TakeSync is told (TakeSync.as) is the enrollment the page is signed in as: every call names it, and
     askClass refuses a call for anyone else (other_student, answered here as session_ended).
   - A recovery reads the pieces' 60-second download links 200 at a time and fetches each once. */
/** What 'rec-take-links' is asked: which take, from which piece, how many, and the lengths the server has not been told. */
interface TlLinksBody extends StudentRouteBody {
  take_id: string;
  from: number;
  count: number;
  device?: string;
  ms?: number[][];
}
/** What it answers: an upload link for each piece asked, and the [piece, bytes] pairs that have landed. */
interface TlLinksReply {
  links?: { seq: number; url: string }[];
  landed?: number[][];
  expires_at?: string;
}
/** One of the student's takes as 'rec-take-list' sends it. */
interface TlTake {
  take_id?: string;
  assessment_id?: string;
  pieces?: number;
  ms?: number;
  mime?: string;
  last_at?: string;
  started_at?: string;
  elsewhere?: boolean;
}

export const TakeSyncLive = (function () {
  const MAX_PIECE = 262144;
  const MAX_PIECES = 1100;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const CODES: Record<string, string> = {
    gone: 'take_gone',
    signed_out: 'session_ended',
    other_student: 'session_ended',
  };
  CODES.card_locked = 'session_ended';
  CODES.card_stopped = 'session_ended';
  CODES.card_expired = 'session_ended';

  /** A take's id on the server: the device's UUID, or a UUID made from its other kind of id.*/
  function tlLiveId(id: string) {
    const s = String(id || '').toLowerCase();
    if (UUID.test(s)) return s;
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a];
    for (let i = 0; i < s.length; i++) {
      for (let j = 0; j < 4; j++) h[j] = Math.imul(h[j] ^ s.charCodeAt(i), 0x5bd1e995 + j * 2) >>> 0;
    }
    const hex = h.map(n => ('00000000' + n.toString(16)).slice(-8)).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16), '8' + hex.slice(17, 20), hex.slice(20)].join(
      '-',
    );
  }

  /**
   * One route as the student; a good answer, or a rejection with the seam's code.
   **/
  function tlAsk<T = object>(route: string, body: StudentRouteBody, student: string): Promise<T> {
    const page = window.StudentPage;
    if (!page || typeof page.askClass !== 'function') return Promise.reject(new Error('network'));
    return Promise.resolve(
      page.askClass(route, body, student || undefined) as Promise<T & { ok?: boolean; error?: string }>,
    ).then(
      function (r) {
        if (r && r.ok === true) return r;
        const code = (r && r.error) || 'network';
        throw new Error(CODES[code] || code);
      },
      function () {
        throw new Error('network');
      },
    );
  }

  /** The take begun on the server, replacing the student's older take of the piece by naming it. A carried take (a
      previous session's unsent pieces) never replaces one: a newer take on another device wins, and this one is
      take_gone (its pieces stay on this device).*/
  function tlStart(take: TakeSyncTake) {
    const page = window.StudentPage;
    // The recorder names its codec too ("audio/mp4;codecs=mp4a.40.2"); the server takes the type alone.
    const body = {
      assessment_id: take.aid,
      take_id: tlLiveId(take.id),
      mime: String(take.mime).split(';')[0],
      device: take.device,
    };
    if (!page || typeof page.askClass !== 'function') return Promise.reject(new Error('network'));
    return Promise.resolve(page.askClass('rec-take-start', body, take.student)).then(
      function (r: { ok?: boolean; error?: string; take_id?: string }) {
        if (r && r.ok === true) return { takeId: body.take_id };
        if (r && r.error === 'take_exists' && r.take_id && !take.carried) {
          const again = Object.assign({ replace_take: r.take_id }, body);
          return tlAsk('rec-take-start', again, take.student).then(() => ({ takeId: body.take_id }));
        }
        let code = (r && r.error) || 'network';
        if (code === 'take_exists') code = 'take_gone';
        throw new Error(CODES[code] || code);
      },
      function () {
        throw new Error('network');
      },
    );
  }

  const held: Record<string, Record<number, number>> = {};

  /** The lengths to tell with the next call (at most 120).*/
  function tlHeld(take: TakeSyncTake) {
    const h = held[take.id] || {};
    return Object.keys(h)
      .slice(0, 120)
      .map(k => [Number(k), h[Number(k)]]);
  }

  /**
   * The lengths a call told, forgotten.
   **/
  function tlTold(take: TakeSyncTake, pairs: number[][]) {
    const h = held[take.id] || {};
    pairs.forEach(p => delete h[p[0]]);
  }

  function tlLinks(take: TakeSyncTake, from: number, count: number) {
    if (from >= MAX_PIECES) return Promise.reject(new Error('too_many_pieces'));
    const told = tlHeld(take);
    const body = { take_id: tlLiveId(take.id), from: from, count: Math.max(0, Math.min(60, count)) } as TlLinksBody;
    body.device = take.device;
    if (told.length) body.ms = told;
    return tlAsk<TlLinksReply>('rec-take-links', body, take.student).then(function (r) {
      tlTold(take, told);
      const out: string[] = [];
      (r.links || []).forEach(function (l) {
        if (l && l.seq >= from && typeof l.url === 'string') out[l.seq - from] = l.url;
      });
      return {
        links: out,
        landed: (r.landed || []).map((x: number[]) => ({ seq: x[0], bytes: x[1] })),
        expiresAt: String(r.expires_at || new Date(Date.now() + 900000).toISOString()),
      };
    });
  }

  /**
   * A repeated upload: whether the piece landed before with this size (the lengths held go with it).
   **/
  function tlConfirm(take: TakeSyncTake, seq: number, blob: Blob) {
    const told = tlHeld(take);
    const body = { take_id: tlLiveId(take.id), from: seq, count: 0, device: take.device } as TlLinksBody;
    if (told.length) body.ms = told;
    return tlAsk<TlLinksReply>('rec-take-links', body, take.student).then(function (r) {
      tlTold(take, told);
      const got = (r.landed || []).filter((x: number[]) => x[0] === seq)[0];
      if (!got) throw new Error('network');
      if (got[1] !== blob.size) throw new Error('piece_conflict');
    });
  }

  /**
   * What Storage's answer to an upload means: landed, a repeat (dup), expired, too big, or try again.
   **/
  function tlUploadCode(res: Response, text: string) {
    if (res.ok) return '';
    if (res.status === 409 || /already exists|duplicate|"409"/i.test(text)) return 'dup';
    if (res.status === 413 || /payload too large|maximum allowed size|"413"/i.test(text)) return 'piece_too_big';
    if (res.status === 400 || res.status === 401 || res.status === 403) return 'link_expired';
    return 'network';
  }

  function tlPut(take: TakeSyncTake, seq: number, link: string, blob: Blob, ms: number, opts: { keepalive?: boolean }) {
    if (!blob || blob.size > MAX_PIECE) return Promise.reject(new Error('piece_too_big'));
    if (seq >= MAX_PIECES) return Promise.reject(new Error('too_many_pieces'));
    if (!/^https:\/\//.test(String(link || ''))) return Promise.reject(new Error('link_expired'));
    const init = {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' },
      body: blob,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      keepalive: !!(opts && opts.keepalive),
    } as RequestInit;
    return fetch(link, init).then(
      function (res) {
        return res
          .text()
          .then(
            t => t,
            () => '',
          )
          .then(function (text) {
            const code = tlUploadCode(res, text);
            if (code && code !== 'dup') throw new Error(code);
            // Its length is told with the next call, never with a call of its own (review, Dec 1 2026).
            if (ms > 0) (held[take.id] = held[take.id] || {})[seq] = Math.min(15000, Math.round(ms));
            if (code === 'dup') return tlConfirm(take, seq, blob);
          });
      },
      function () {
        throw new Error('network');
      },
    );
  }

  function tlDrop(take: TakeSyncTake) {
    delete held[take.id];
    return tlAsk('rec-take-drop', { take_id: tlLiveId(take.id) }, take.student).then(function () {});
  }

  /** The student's take of the piece, as the seam gives it, or null when it has no run from piece 0.*/
  function tlUnfinished(t: TlTake | undefined) {
    if (!t || !t.take_id || !(t.pieces! > 0)) return null;
    return {
      takeId: String(t.take_id),
      pieces: t.pieces!,
      ms: Math.max(0, Math.round(t.ms || 0)),
      mime: String(t.mime || ''),
      lastAt: new Date(t.last_at || t.started_at!).toISOString(),
      elsewhere: t.elsewhere === true,
    };
  }

  /**
   * elsewhere: its newest piece came from ANOTHER device in the last 60 seconds.
   *
   */
  function tlList(aid: string, student: string, device: string) {
    return tlAsk<{ takes?: TlTake[] }>('rec-take-list', { assessment_id: aid, device: device }, student).then(
      function (r) {
        return tlUnfinished((r.takes || []).filter(t => t && t.assessment_id === aid)[0]);
      },
    );
  }

  /** One piece through its download link.*/
  function tlFetchPiece(url: string) {
    if (!/^https:\/\//.test(String(url || ''))) return Promise.reject(new Error('network'));
    return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).then(
      function (res) {
        if (!res.ok) throw new Error('network');
        return res.blob();
      },
      function () {
        throw new Error('network');
      },
    );
  }

  /**
   * The run's pieces, 200 names at a time, each fetched once, in order.
   *
   */
  async function tlPieces(u: TakeSyncUnfinished, student: string, device: string) {
    let out: Blob[] = [];
    while (out.length < u.pieces) {
      const r = await tlAsk<{ pieces?: { seq: number; url: string }[] }>(
        'rec-take-read',
        { take_id: u.takeId, from: out.length, device: device },
        student,
      );
      const run = (r.pieces || []).filter((p, i) => p.seq === out.length + i);
      if (!run.length) throw new Error('network');
      const got = await Promise.all(run.slice(0, u.pieces - out.length).map(p => tlFetchPiece(p.url)));
      out = out.concat(got);
    }
    return out;
  }

  /**
   * The run joined from its pieces, or null.
   *
   */
  function tlRead(aid: string, student: string, device: string) {
    return tlList(aid, student, device).then(function (u) {
      if (!u) return null;
      return tlPieces(u, student, device).then(blobs => ({ mime: u.mime, ms: u.ms, pieces: blobs }));
    });
  }

  /** The routes this module asks. s/app.js's CLASS_ROUTES takes in RecDataLive.ROUTES when it loads (after this
      file), so they are added to that list here rather than growing app.js. */
  const TL_ROUTES = {
    'rec-take-start': 1,
    'rec-take-links': 1,
    'rec-take-list': 1,
    'rec-take-read': 1,
    'rec-take-drop': 1,
  };
  const recLive = window.RecDataLive;
  if (recLive && recLive.ROUTES) Object.assign(recLive.ROUTES, TL_ROUTES);

  return {
    start: tlStart,
    links: tlLinks,
    put: tlPut,
    drop: tlDrop,
    list: tlList,
    read: tlRead,
    liveId: tlLiveId,
    ROUTES: TL_ROUTES,
  };
})();

window.TakeSyncLive = TakeSyncLive; // bridge until the classic files that read it import it
