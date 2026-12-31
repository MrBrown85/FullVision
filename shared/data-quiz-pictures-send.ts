// @ts-check
/* A picture on a quiz question, sent: the save that keeps it, its start and finish through the photo queue, and its
   Description changed later (Quiz Answers Board, Stage 4, slice T6). The records and reading are
   shared/data-quiz-pictures.js's (QuizPictureStore), which says how it all fits; this file makes window.QuizPictures. */
import type { QuizPayload } from './data-quizzes.ts';
import { QuizPictureStore } from './data-quiz-pictures.ts';
import type { QuizPictureBatch, QuizPictureHeld, QuizPicturePayload } from './data-quiz-pictures.ts';

export const QuizPictures: typeof QuizPictureStore & {
  saved: <T>(cid: string, aid: string, payload: QuizPicturePayload, result: T) => T;
  upload: (
    sb: NonNullable<ReturnType<typeof getSupabase>>,
    path: string,
    blob: Blob,
  ) => Promise<{ error: {} | null }> | null;
  isBatch: (batch: QuizPictureBatch | null | undefined) => boolean;
  commit: (batch: QuizPictureBatch) => Promise<PqResult>;
  resume: () => void;
  drain: () => Promise<number>;
  unkept: () => number;
  named: (payload: QuizPicturePayload) => string[];
  WAIT: { ms: number };
} = (() => {
  'use strict';

  const {
    BUCKET,
    KEY,
    QUIET,
    PATH,
    EXT,
    TYPE,
    held,
    load,
    keep,
    change,
    pathOf,
    live,
    fromServer,
    forgetQueued,
    classes,
  } = QuizPictureStore;

  /* ── Saving ──────────────────────────────────────────────────────────── */

  /**
   * The pictures a save's payload names, each once.
   **/
  function named(payload: QuizPicturePayload): string[] {
    const out = [] as string[];
    ((payload && payload.questions) || []).forEach(q => {
      const pid = q && q.body && q.body.picture;
      if (typeof pid === 'string' && out.indexOf(pid) < 0) out.push(pid);
    });
    return out;
  }

  /**
   * After saveQuiz (shared/data-quizzes.js): each picture the saved quiz names that is held on this page is kept,
   * and starts once the save has answered; a saved picture's Description changed since goes too. `result` is handed
   * back as it is.
   **/
  function saved<T>(cid: string, aid: string, payload: QuizPicturePayload, result: T): T {
    named(payload).forEach(pid => {
      if (held[pid]) return void keeping(keepHeld(cid, aid, pid));
      const r = load(cid)[pid];
      if (r && live() && r.status !== 'waiting' && r.description && r.description !== r.sent) sendDescription(cid, r);
    });
    return result;
  }

  /** The keeps still on their way into the photo queue (Sign Out waits for them, drain below). */
  const keeps = new Set() as Set<Promise<void>>;
  function keeping(p: Promise<void>) {
    const done = p.then(null, () => {}).then(() => void keeps.delete(done));
    keeps.add(done);
  }

  /** A held picture's bytes and what it is (a copy's, once its source was read, again if need be).*/
  async function readyToKeep(h: QuizPictureHeld) {
    if (h.ready) return h.ready;
    const blob = h.description ? await h.blob : null;
    return blob ? { info: { mime: h.mime, description: h.description }, blob } : null;
  }

  /** A picture that could not be kept or sent is let go, and the sync dot says so (rule 5): the question names an id
   *  with nothing behind it, which every view shows as "The picture can't be shown."*/
  function lost(cid: string, pid: string) {
    delete held[pid];
    giveUp(cid, pid);
    _workNoteDropped();
  }

  /**
   * A held picture into the photo queue (both modes) and its record; signed in, its start once the save answered.
   **/
  async function keepHeld(cid: string, aid: string, pid: string) {
    const h = held[pid];
    const got = h ? await readyToKeep(h) : null;
    if (!got) return void (h && lost(cid, pid));
    const { info, blob } = got;
    const q = live() ? _wireWorkQueue() : window.PhotoQueue;
    const res = q
      ? await q.addHandout({ course: cid, assessment: aid, resource: pid }, [{ blob, mime: info.mime }])
      : null;
    if (!res || !res.ok) return; // kept on this page only; the editor still shows it
    const all = load(cid);
    all[pid] = {
      id: pid,
      aid: aid,
      description: info.description,
      sent: null,
      mime: info.mime,
      bytes: blob.size,
      status: live() ? 'waiting' : 'ready',
      file: 'photo-queue:' + res.ids[0],
      key: _newEntryId(),
      qids: res.ids,
    };
    keep(cid, all);
    delete held[pid];
    if (live()) Promise.resolve(_quizChain[aid]).then(() => start(cid, pid));
  }

  const GIVE_UP = { 22023: true, P0002: true, 42501: true } as Record<string, true>;

  /** Whether the quiz's save is still on its way: this page's (saveQuiz's chain) or one waiting in the outbox.
   *  @param local the piece's id as kept @param aid its server id */
  function saveWaiting(local: string, aid: string) {
    if (local in _quizChain || aid in _quizChain) return true;
    const out = window.v2Queue;
    const ids = [local, aid];
    return (
      !!out &&
      out
        .queued('save_quiz')
        .some(
          (e: QueuedCopy) =>
            ids.indexOf(_resolveKnownId('assessment', e.payload.p_assessment_id as string)) >= 0 ||
            ids.indexOf(e.payload.p_assessment_id as string) >= 0,
        )
    );
  }
  const later: Record<string, boolean> = {};
  /** How long a start waiting on its quiz's save waits before it asks again. */
  const WAIT: { ms: number } = { ms: 3000 };
  /** Started again in a few seconds, once (a page waiting on its quiz's save asks again until it has answered).
   * */
  function startLater(cid: string, pid: string) {
    if (later[pid]) return;
    later[pid] = true;
    setTimeout(() => {
      delete later[pid];
      start(cid, pid);
    }, WAIT.ms);
  }

  const starting: Record<string, Promise<void>> = {};
  /**
   * start_quiz_picture_upload, keyed so a retry is the same start; then the waiting file takes the path it names and
   * goes up. Called again on the next load while it has not answered (offline, the quiz's save still on its way).
   * One at a time per picture: a second call while one asks is that one.
   **/
  function start(cid: string, pid: string): Promise<void> {
    if (!starting[pid]) starting[pid] = begin(cid, pid).finally(() => delete starting[pid]);
    return starting[pid];
  }
  /**
   * start's one try.
   **/
  async function begin(cid: string, pid: string) {
    const r = load(cid)[pid];
    const aid = r && _resolveKnownId('assessment', r.aid);
    if (!r || r.status !== 'waiting' || !_isUuid(aid)) return;
    // Before the page has said whose saves it sends (sendTodays, data-api/todaysWaiting.ts), nothing can go: it waits.
    const q = _wireWorkQueue();
    if (!q) return;
    if (!r.description) return void lost(cid, pid);
    // The quiz is made by its save: while that save is on its way (this page's, or the outbox's after a reload), the
    // start waits for it, so "quiz not found" is never read before the quiz could be there.
    if (saveWaiting(r.aid, aid)) return void startLater(cid, pid);
    const res = await _callRpcWithAuthGuard(
      'start_quiz_picture_upload',
      {
        p_assessment_id: aid,
        p_picture_id: pid,
        p_description: r.description,
        p_mime: r.mime,
        p_bytes: r.bytes,
        p_idempotency_key: r.key,
      },
      QUIET,
    );
    const err = res && res.error;
    // Refused (its shape, an id already removed, the quiz or class gone, not this teacher's) or no such function (the
    // undo's stop): never sent again; it is let go and the sync dot says so. Anything else (offline) waits.
    const code = String((err && err.code) || '');
    // "Quiz not found" while its save went out meanwhile is not final: asked again once that save has answered.
    if (err && code === 'P0002' && saveWaiting(r.aid, aid)) return void startLater(cid, pid);
    if (err) return void (GIVE_UP[code] || _isMissingRpcError(err) ? lost(cid, pid) : null);
    const row = _rpcObject(res.data) || {};
    const want = pathOf(cid, aid, pid, r.mime);
    if (row.status === 'ready') {
      fromServer(cid, row);
      return void forgetQueued(r);
    }
    if (row.path !== want || (r.qids || []).length !== 1) return void lost(cid, pid);
    await q.ready();
    if (aid !== r.aid) await q.rekey(r.aid, aid);
    const placed = await q.placeHandout({ [(r.qids as string[])[0]]: want });
    if (!placed || !placed.ok) return void lost(cid, pid);
    change(cid, pid, x => Object.assign(x, { aid: aid, status: 'uploading', path: want, sent: x.description }));
    q.send();
  }

  /**
   * The picture is given up here: its record and its waiting file go (the server sweeps what it kept).
   **/
  function giveUp(cid: string, pid: string) {
    const r = load(cid)[pid];
    change(cid, pid, () => null);
    if (r) forgetQueued(r);
  }

  /**
   * set_quiz_picture_description through the outbox, behind the quiz's own save.
   **/
  function sendDescription(cid: string, r: QuizPictureRecord) {
    const key = _newEntryId();
    const params = { p_picture_id: r.id, p_description: r.description, p_idempotency_key: key };
    _writeRpc('set_quiz_picture_description', params, { entryId: key, key: 'id:' + r.aid }).then(
      (res: RpcResult<'set_quiz_picture_description'>) => {
        if (res && !res.error) change(cid, r.id, x => Object.assign(x, { sent: r.description }));
      },
    );
  }

  /* ── The photo queue's turns (shared/data-student-work.js) ───────────── */

  /**
   * The photo queue's upload for a quiz picture: to quiz-pictures with its type, never over a file. null for any
   * other path.*/
  function upload(
    sb: NonNullable<ReturnType<typeof getSupabase>>,
    path: string,
    blob: Blob,
  ): Promise<{ error: {} | null }> | null {
    const m = PATH.exec(String(path || ''));
    if (!m) return null;
    const type = TYPE[m[4]];
    return Promise.resolve(_signInWait)
      .then(() =>
        sb.storage!.from(BUCKET).upload(path, new Blob([blob], { type }), { contentType: type, upsert: false }),
      )
      .then((res: { error: {} | null }) => ({ error: (res && res.error) || null }));
  }

  /** Whether a photo queue batch is a quiz picture's.*/
  function isBatch(batch: QuizPictureBatch | null | undefined): boolean {
    return !!batch && batch.kind === 'handout' && PATH.test(String(((batch.files || [])[0] || {}).path || ''));
  }

  /**
   * The photo queue's commit for a quiz picture: finish_quiz_picture_upload under the batch's key. { error } as the
   * queue reads it: none once ready or gone, a passing one while the file is missing (it goes again).
   **/
  async function commit(batch: QuizPictureBatch): Promise<PqResult> {
    const pid = batch.ids && batch.ids.resource;
    const m = PATH.exec(String(((batch.files || [])[0] || {}).path || ''));
    if (!_isUuid(pid) || !m) return { error: { message: 'no picture id', status: 422 } };
    const cid = m[1];
    const res = await _callRpcWithAuthGuard(
      'finish_quiz_picture_upload',
      { p_picture_id: pid as string, p_idempotency_key: batch.key as string },
      QUIET,
    );
    if (!res || res.error) return { error: (res && res.error) || { message: 'no answer', status: 503 } };
    const row = _rpcObject(res.data) || {};
    if (row.status === 'ready') {
      fromServer(cid, row);
      change(cid, pid as string, x => Object.assign(x, { status: 'ready', file: x.path || '' }));
      return { error: null };
    }
    if (row.status === 'uploading' && row.missing === true) {
      const q = window.PhotoQueue;
      const pages = q ? q.pages() : [];
      await Promise.all(
        pages
          .filter((p: PqPage) => p.batch === batch.key)
          .map((p: PqPage) => Promise.resolve(q.retry(p.id, { again: true })).then(null, () => {})),
      );
      return { error: { message: 'missing_pages', status: 503 } };
    }
    // Another type or size (it cannot be sent again: no file is ever replaced; the sync dot says so), or the picture
    // is gone (taken off its question, or its quiz or class deleted).
    change(cid, pid as string, () => null);
    if (row.bad === true) _workNoteDropped();
    return { error: null };
  }

  /**
   * Sign Out's wait (shared/supabase.js, before its photo queue try): each picture still going into the photo queue
   * is in it, and each one waiting on its quiz's save starts once that save has answered, so its file can go up now
   * rather than count as unsent. A start that cannot go yet (offline, the save still in the outbox) leaves its
   * picture in the photo queue, counted. Signed in only. Resolves how many pictures it asked to start.
   **/
  async function drain(): Promise<number> {
    if (!live()) return 0;
    await Promise.all(Array.from(keeps));
    const starts = [] as Promise<void>[];
    classes().forEach(cid => {
      const all = load(cid);
      Object.keys(all).forEach(pid => {
        const r = all[pid];
        if (r.status !== 'waiting') return;
        const save = Promise.all([_quizChain[r.aid], _quizChain[_resolveKnownId('assessment', r.aid)]]);
        starts.push(save.then(() => start(cid, pid)).then(null, () => {}));
      });
    });
    await Promise.all(starts);
    return starts.length;
  }
  /** Pictures saved here and not yet in the photo queue: Sign Out counts them as unsent. */
  const unkept = () => (live() ? keeps.size : 0);

  /** On load, signed in: each picture saved here whose start had not answered starts. */
  function resume() {
    if (!live()) return;
    classes().forEach(cid => {
      const all = load(cid);
      Object.keys(all).forEach(pid => {
        if (all[pid].status === 'waiting') start(cid, pid);
      });
    });
  }
  window.addEventListener('load', () => setTimeout(() => Promise.resolve(_signInWait).then(resume), 0));
  window.addEventListener('online', resume);

  return Object.assign({}, QuizPictureStore, {
    saved,
    upload,
    isBatch,
    commit,
    resume,
    drain,
    unkept,
    named,
    WAIT,
  });
})();

window.QuizPictures = QuizPictures; // bridge until the classic files that read it import it
