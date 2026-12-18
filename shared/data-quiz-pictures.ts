// @ts-check
/* A picture on a quiz question: the teacher's side, kept and sent (Quiz Answers Board, Stage 4, slice T6;
   docs/plans/quiz-board-build-plan.md, "T6 Picture storage"; docs/decisions/2026-12-08-quiz-pictures.md;
   migrations/2026120804_quiz_pictures.sql).

   A question names its picture in its body (`picture`, a version-4 UUID made on this device). The picture itself is a
   row of quiz_picture (its Description for Screen Readers, its type and size, uploading or ready) and one file in the
   private bucket quiz-pictures at <class>/<quiz>/<picture>.webp (or .jpg, from a browser that cannot make WebP).

   A picture chosen in the Quiz Creator is held on this page (hold) until the assessment is saved. Then, as a handout
   file is (shared/data-handout-files.js), it waits in the photo queue (IndexedDB) under the class, the quiz and its
   id, start_quiz_picture_upload names its path once save_quiz has answered (the quiz must be there first), the queue
   uploads it to that path and never over a file, and finish_quiz_picture_upload marks it ready under the batch's key.
   Offline, each step waits; a reload starts what had not started. A Description changed later goes as
   set_quiz_picture_description through the outbox, behind the quiz's own save. The server takes a picture away
   itself when no question names it any more, or its quiz or class goes (the removal queue, as a removed handout's).

   Demo Mode keeps the picture in the photo queue's store, never sent, and its record in gb-quiz-pictures-<cid>; the
   sample class's sample picture is a file of the app's own (`sample:`). Kept on this device as gb-quiz-pictures-<cid>:
   { [id]: { id, aid, description, sent, mime, bytes, status: 'waiting' | 'uploading' | 'ready', file, path, key,
   qids } }, where file is 'photo-queue:<queued id>', 'sample:<address>' or the path once ready, and sent is the
   Description the server has. Trouble shows on the sync dot only (the photo queue's and the outbox's own counts). */
import type { QuizPayload } from './data-quizzes.ts';
import { StudentQuizPicture } from '../s/quiz-picture.ts';

/** What a save's payload says of its pictures: each question's body may name one. */
export type QuizPicturePayload = { questions?: { body?: { picture?: string } | null }[] } | null | undefined;
/** One picture row as list_quiz_pictures and the finish call send it. */
export type QuizPictureRow = {
  id?: string;
  assessment_id?: string;
  mime?: string;
  description?: string | null;
  bytes?: number | string | null;
  status?: string;
  path?: string | null;
  missing?: boolean;
};
/** A picture chosen on this page and not saved yet. */
export type QuizPictureHeld = {
  blob: Promise<Blob | null>;
  mime: string;
  description: string;
  ready?: Promise<{ info: { mime: string; description: string }; blob: Blob } | null>;
};
/** A photo queue batch of a handout's pages, as the quiz picture's turns read it. */
export type QuizPictureBatch = {
  kind?: string;
  files?: { path?: string }[];
  ids?: { resource?: string };
  key?: string;
};
export type QuizPictureRecord = {
  id: string;
  aid: string;
  description: string;
  sent: string | null;
  mime: string;
  bytes: number;
  status: string;
  file: string;
  path?: string;
  key?: string;
  qids?: string[];
};
export const QuizPictureStore = (() => {
  'use strict';

  const BUCKET = 'quiz-pictures';
  const KEY = 'gb-quiz-pictures-';
  const LINK_SECONDS = 600;
  const DESCRIPTION_MAX = 300;
  const QUIET = { suppressSessionExpiredModal: true };
  const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  // A picture's name in quiz-pictures: <class>/<quiz>/<picture>.<webp|jpg>.
  const PATH = new RegExp('^(' + ID + ')/(' + ID + ')/(' + ID + ')\\.(webp|jpg)$');
  const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg' } as Record<string, string>;
  const TYPE = { webp: 'image/webp', jpg: 'image/jpeg' } as Record<string, string>;

  /** Chosen on this page and not saved yet: pid → { blob, mime, description }; a copy's also { ready }, its source's
   *  details and bytes once read.*/
  const held: Record<string, QuizPictureHeld> = {};
  /** pid → the address it is shown from on this page.*/
  const shown: Record<string, Promise<string | null>> = {};
  /** cid:aid → the list's read under way.*/
  const reading: Record<string, Promise<boolean>> = {};

  const load = (cid: string): Record<string, QuizPictureRecord> => {
    const all = _safeParseLS(KEY + cid, null);
    return _plainObject(all) ? all : {};
  };
  const keep = (cid: string, all: Record<string, QuizPictureRecord>) => {
    if (Object.keys(all).length) _safeLSSet(KEY + cid, JSON.stringify(all));
    else localStorage.removeItem(KEY + cid);
  };
  const change = (cid: string, pid: string, fn: (r: QuizPictureRecord) => QuizPictureRecord | null) => {
    const all = load(cid);
    const now = all[pid] ? fn(all[pid]) : null;
    if (now) all[pid] = now;
    else delete all[pid];
    keep(cid, all);
    return now;
  };
  const trim = (s: unknown) => (typeof s === 'string' ? quizTrim(s) : '');
  const pathOf = (cid: string, aid: string, pid: string, mime: string) =>
    String(cid).toLowerCase() + '/' + String(aid).toLowerCase() + '/' + pid.toLowerCase() + '.' + EXT[mime];
  const live = () => !_isDemoSession();
  /** The classes this device keeps pictures for. */
  const classes = () => {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.indexOf(KEY) === 0) out.push(k.slice(KEY.length));
    }
    return out;
  };
  /** The waiting file of a picture leaves the photo queue.*/
  const forgetQueued = (r: QuizPictureRecord) => _teacherWorkForget(r.qids || []);

  /* ── Choosing, and what the editor reads ─────────────────────────────── */

  /**
   * A picture made ready (shared/quiz-picture-shrink.js), held on this page under a new id until the quiz is saved.
   *@returns its id
   */
  function hold(blob: Blob, mime: string): string {
    const pid = quizNewId();
    held[pid] = { blob: Promise.resolve(blob), mime: mime, description: '' };
    shown[pid] = Promise.resolve(URL.createObjectURL(blob));
    return pid;
  }

  /**
   * What the editor shows of a picture: its Description, or null while it is not known here yet (not read).
   **/
  function description(cid: string, pid: string): string | null {
    if (held[pid]) return held[pid].description;
    const r = load(cid)[pid];
    return r ? r.description : null;
  }

  /**
   * The Description as the teacher left it in a saved form: kept for the save that follows (saved()).
   **/
  function describe(cid: string, pid: string, text: string) {
    const words = trim(text).slice(0, DESCRIPTION_MAX);
    if (held[pid]) held[pid].description = words;
    else change(cid, pid, r => Object.assign(r, { description: words || r.description }));
  }

  /**
   * The address a picture is shown from on this page (an object address, or the app's own sample), or null when it
   * cannot be shown. Read once a page. `aid` lets a picture this device has no record of be read from the server.
   **/
  function url(cid: string, pid: string, aid: string): Promise<string | null> {
    if (!pid) return Promise.resolve(null);
    if (!shown[pid]) {
      shown[pid] = open(cid, pid, aid).then(blob => (blob ? URL.createObjectURL(blob) : null));
      // Not found this time (offline, not read yet): asked again next time.
      shown[pid].then(u => {
        if (!u) delete shown[pid];
      });
    }
    return shown[pid];
  }

  /**
   * The picture's bytes: held on this page, waiting in the photo queue, the sample, or the file on the server through
   * a link signed for 10 minutes, only at this class's and this picture's own name.
   **/
  async function open(cid: string, pid: string, aid: string): Promise<Blob | null> {
    try {
      if (held[pid]) return await held[pid].blob;
      let r = load(cid)[pid];
      if (!r && aid && live()) {
        await read(cid, aid);
        r = load(cid)[pid];
      }
      if (!r) return null;
      const file = String(r.file || '');
      if (file.indexOf('sample:') === 0) {
        const res = await fetch(file.slice(7));
        return res.ok ? res.blob() : null;
      }
      if (file.indexOf('photo-queue:') === 0) {
        const q = window.PhotoQueue;
        const found = q ? await q.blobs(file.slice(12)) : null;
        return found && found.photo ? new Blob([found.photo], { type: r.mime }) : null;
      }
      const own = pathOf(cid, r.aid, pid, r.mime);
      if (!live() || r.path !== own || !PATH.test(own)) return null;
      const sb = getSupabase();
      if (!sb || !sb.storage) return null;
      await _signInWait;
      const link = await sb.storage.from(BUCKET).createSignedUrl(own, LINK_SECONDS);
      const href = link && !link.error && link.data && link.data.signedUrl;
      if (!href) return null;
      const res = await fetch(href, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      return res.ok ? new Blob([await res.blob()], { type: r.mime }) : null;
    } catch (e) {
      return null;
    }
  }

  /* ── Reading the server's list ───────────────────────────────────────── */

  /**
   * One row of list_quiz_pictures (or a start's answer) into this device's record.
   **/
  function fromServer(cid: string, row: QuizPictureRow) {
    if (!row || !_isUuid(row.id) || !EXT[row.mime as string]) return;
    const pid = String(row.id).toLowerCase();
    const all = load(cid);
    const had = all[pid];
    const path = typeof row.path === 'string' ? row.path : '';
    // A picture still on its way up from this device keeps its own file until it is ready.
    const mine = had && had.status !== 'ready' && row.status !== 'ready';
    all[pid] = Object.assign({}, had || {}, {
      id: pid,
      aid: String(row.assessment_id || (had && had.aid) || ''),
      sent: String(row.description || ''),
      // A Description changed here and not sent yet wins over the server's.
      description: had && had.description !== had.sent ? had.description : String(row.description || ''),
      mime: row.mime as string,
      bytes: Number(row.bytes) || 0,
      status: mine ? had.status : String(row.status),
      file: mine ? had.file : path,
      path: path,
    });
    keep(cid, all);
  }

  /**
   * Read a quiz's pictures (list_quiz_pictures) into this device's records. Demo Mode has them all already.
   * A Promise of true once read.
   **/
  function read(cid: string, aid: string): Promise<boolean> {
    if (!cid || !aid || !live() || !_isUuid(aid)) return Promise.resolve(!live());
    const k = cid + ':' + aid;
    if (!reading[k]) {
      reading[k] = _callRpcWithAuthGuard('list_quiz_pictures', { p_assessment_id: aid }, QUIET)
        .then((res: RpcResult<'list_quiz_pictures'>) => {
          const rows = !res || res.error ? null : (_rpcObject(res.data) || {}).pictures;
          if (!Array.isArray(rows)) return false;
          rows.forEach(row => fromServer(cid, row));
          return true;
        })
        .then(null, () => false)
        .then((ok: boolean) => {
          delete reading[k];
          return ok;
        });
    }
    return reading[k];
  }

  /* ── Copying, removing, the sample ───────────────────────────────────── */

  /**
   * A quiz's pictures onto its copy in another class (copyQuiz, shared/data-quizzes.js): each picture the copy names
   * gets a new id, held as this page holds a chosen one, so it is kept and sent under the new quiz when the copy's
   * save goes. Each class's quiz stands alone. The payload back.
   **/
  function copied<P extends QuizPicturePayload>(srcCid: string, srcAid: string, payload: P): P {
    const ids: Record<string, string> = {};
    ((payload && payload.questions) || []).forEach(q => {
      const from = q && q.body && q.body.picture;
      if (typeof from !== 'string') return;
      if (!ids[from]) {
        const pid = (ids[from] = quizNewId());
        const ready = copyOf(srcCid, srcAid, from);
        held[pid] = { blob: ready.then(r => r && r.blob), mime: '', description: '', ready };
        ready.then(r => void (r && held[pid] && Object.assign(held[pid], r.info)));
      }
      q.body = Object.assign({}, q.body, { picture: ids[from] });
    });
    return payload;
  }

  /** How long a copy whose source cannot be read waits before its record and bytes are read again, each time. */
  const AGAIN_MS = [10000, 60000];
  const later = (ms: number) => new Promise(go => setTimeout(go, ms));

  /**
   * A copied picture's source, its record and its bytes, read again twice (10 s and 60 s on) while either cannot be.
   **/
  async function copyOf(
    cid: string,
    aid: string,
    from: string,
  ): Promise<{ info: { mime: string; description: string }; blob: Blob } | null> {
    for (const ms of [0, ...AGAIN_MS]) {
      if (ms) await later(ms);
      const info = await sourceOf(cid, aid, from);
      const blob = info ? await open(cid, from, aid) : null;
      if (info && blob) return { info, blob };
    }
    return null;
  }

  /**
   * What a copied picture is, as its source is kept: the picture held on this page, or the server's own record, read
   * first (this device may never have opened it, or kept an old copy). Never made up: null when it cannot be read.
   **/
  async function sourceOf(
    cid: string,
    aid: string,
    pid: string,
  ): Promise<{ mime: string; description: string } | null> {
    const h = held[pid];
    // A copy of a copy whose details have not come yet waits for them.
    if (h && h.ready) return h.ready.then(r => r && r.info);
    if (h) return h.description ? { mime: h.mime, description: h.description } : null;
    if (live()) await read(cid, aid);
    const r = load(cid)[pid];
    return r && r.description && (EXT[r.mime] || !live()) ? { mime: r.mime, description: r.description } : null;
  }

  /**
   * A quiz deleted in Demo Mode (forgetQuiz), or with no quiz named every quiz of a class going (a class deleted): its
   * pictures and their kept files go. Signed in, the server takes them with the quiz; what this device kept goes too.
   *
   */
  function forget(cid: string, aid?: string) {
    const all = load(cid);
    Object.keys(all).forEach(pid => {
      if (aid && all[pid].aid !== aid) return;
      forgetQueued(all[pid]);
      delete all[pid];
    });
    keep(cid, all);
  }

  /**
   * Demo Mode's sample picture: a record pointing at a file of the app's own. Used by the sample class's seed.
   **/
  function sample(cid: string, aid: string, pid: string, address: string, words: string) {
    const all = load(cid);
    all[pid] = {
      id: pid,
      aid: aid,
      description: words,
      sent: words,
      mime: 'image/svg+xml',
      bytes: 1,
      status: 'ready',
      file: 'sample:' + address,
    };
    keep(cid, all);
  }

  /** Where a picture is, for one drawn with no class named (Preview as a Student): this device's records, then the
   * quizzes this page has read (signed in).*/
  function whereIs(pid: string, aid: string, cid: string) {
    if (cid || held[pid]) return { cid: cid, aid: aid };
    const at = classes().find(c => load(c)[pid]);
    if (at) return { cid: at, aid: load(at)[pid].aid };
    const named = Object.keys(_quizHeld).find(a =>
      (_quizHeld[a].questions || []).some(q => q.body && q.body.picture === pid),
    );
    const piece = aid || named || '';
    return { cid: piece ? _classOfAssessment(piece) || '' : '', aid: piece };
  }
  // The teacher's pages show a picture from here (s/quiz-picture.js).
  StudentQuizPicture.setSource((pid, aid, cid) => {
    const w = whereIs(pid, aid, cid);
    return url(w.cid, pid, w.aid).then(u => (u ? { url: u, description: description(w.cid, pid) || '' } : null));
  });

  /* The pieces shared/data-quiz-pictures-send.js sends with. */
  return {
    BUCKET,
    KEY,
    QUIET,
    PATH,
    EXT,
    TYPE,
    DESCRIPTION_MAX,
    held,
    load,
    keep,
    change,
    pathOf,
    live,
    fromServer,
    forgetQueued,
    classes,
    AGAIN_MS,
    hold,
    description,
    describe,
    url,
    open,
    read,
    copied,
    forget,
    sample,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizPictureStore });
