// @ts-check
/* Recently Deleted (docs/decisions/2026-12-17-recently-deleted.md): a deleted assessment is hidden for 30 days, with everything
   under it, and can be restored. Signed in, the server keeps it (migrations 2026121710 to 16): delete_assessment hides
   it, restore_assessment shows it again, delete_assessment_forever and the nightly purge delete it. Signed in, this page
   also holds what it took out of the class in memory, so Undo puts the piece back at once, scores and all, without
   waiting for a reload. In Demo Mode, with no server, the whole piece goes to gb-deleted-<class id> in localStorage.

   A delete takes the piece out of the class the way a delete always has (saveAssessments, whose diff sends
   delete_assessment and whose _cleanOrphanedScores takes its marks out of the class and the baseline). Unlike before,
   its linked observations are only hidden here, never deleted on the server, and its quiz is not forgotten. Nothing
   here computes a grade. */

import { _hideObservations, _putBack, _take } from './data-recently-deleted-snap.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;
const DEMO_KEY = 'gb-deleted-';

export type RdSnap = import('./data-recently-deleted-snap.ts').RdSnap;

export type RdRow = { id: string; title: string; deletedAt: string; goneAfter: string };

const _held: Map<string, RdSnap> = new Map();
const COUNT_KEY = 'gb-deleted-count-';
let _listening = false;

/* How many pieces the class has in Recently Deleted, as the server last said (the class load's count, or the list),
   kept on this device so the ⋯ menu's item is there after a reload the server answers "not modified". */
function _countOf(cid: string): number {
  const n = Number(_safeParseLS(COUNT_KEY + cid, 0));
  return isFinite(n) && n > 0 ? n : 0;
}
function _setCount(cid: string, n: number) {
  if (n > 0) _safeLSSet(COUNT_KEY + cid, String(n));
  else localStorage.removeItem(COUNT_KEY + cid);
}

function _key(cid: string, aid: string) {
  return cid + ' ' + aid;
}

/* ── Demo Mode's store ── */

function _demoLoad(cid: string): RdSnap[] {
  const all = _safeParseLS(DEMO_KEY + cid, null) as RdSnap[] | null;
  const list = Array.isArray(all) ? all : [];
  const live = list.filter(function (s) {
    return Date.now() - s.at < KEEP_DAYS * DAY_MS;
  });
  // Past 30 days: gone for good, its quiz with it.
  list
    .filter(function (s) {
      return live.indexOf(s) < 0;
    })
    .forEach(function (s) {
      forgetQuiz(cid, s.aid);
    });
  if (live.length !== list.length) _demoSave(cid, live);
  return live;
}

function _demoSave(cid: string, list: RdSnap[]) {
  if (list.length) _safeLSSet(DEMO_KEY + cid, JSON.stringify(list));
  else localStorage.removeItem(DEMO_KEY + cid);
}

function _demoDrop(cid: string, aid: string) {
  _demoSave(
    cid,
    _demoLoad(cid).filter(function (s) {
      return s.aid !== aid;
    }),
  );
}

function _rowOf(s: RdSnap): RdRow {
  return {
    id: s.aid,
    title: s.assessment.title || '',
    deletedAt: new Date(s.at).toISOString(),
    goneAfter: new Date(s.at + KEEP_DAYS * DAY_MS).toISOString(),
  };
}

/* ── The server's answers ── */

/* A delete or restore the server answered false changed nothing (a newer one stands), so the class's version did not
   move: forget it, so the class is read again in full, not answered "not modified". A restore is read again either
   way: the class brings back what the server holds. */
function _listen() {
  const q = window.v2Queue;
  if (_listening || !q || typeof q.subscribe !== 'function') return;
  _listening = true;
  q.subscribe(function (evt) {
    const meta = evt && evt.meta;
    if (!evt || evt.kind !== 'flush:success' || !meta) return;
    if (meta.endpoint !== 'delete_assessment' && meta.endpoint !== 'restore_assessment') return;
    const aid = (meta.payload && meta.payload.p_id) as string;
    const cid = _classOf(aid);
    if (!cid) return;
    const data = (meta.data && typeof meta.data === 'object' ? meta.data : {}) as {
      deleted?: boolean;
      restored?: boolean;
    };
    const skipped = data.deleted === false || data.restored === false;
    if (skipped) delete _classVersion[cid];
    if (skipped || meta.endpoint === 'restore_assessment') _handleExternalCourseUpdate(cid, 'gradebook');
  });
}

function _classOf(aid: string) {
  for (const s of _held.values()) if (s.aid === aid) return s.cid;
  return typeof getActiveCourse === 'function' ? getActiveCourse() : null;
}

/* What the rebuilt web app keeps of the rubrics the server holds (data-recently-deleted-rubrics.ts), told of each class
   load's count. Today's app loads no such file, and nothing here changes for it. */
let _keepRubrics: ((cid: string, count: unknown) => void) | null = null;
export function _registerRubricKeeping(keep: (cid: string, count: unknown) => void) {
  _keepRubrics = keep;
}

/* ── What the pages call ── */

export const RecentlyDeleted = {
  KEEP_DAYS: KEEP_DAYS,

  /** Deletes `aid` into Recently Deleted. False when the class has no such piece.
   **/
  remove(cid: string, aid: string): boolean {
    const snap = _take(cid, aid);
    if (!snap) return false;
    _listen();
    _hideObservations(cid, aid);
    saveAssessments(
      cid,
      (getAssessments(cid) as FvAssessment[]).filter(function (a) {
        return a.id !== aid;
      }),
    );
    if (_isDemoSession()) _demoSave(cid, _demoLoad(cid).concat([snap]));
    else _held.set(_key(cid, aid), snap);
    _setCount(cid, _countOf(cid) + 1);
    return true;
  },

  /** Whether this page can still put `aid` back (it holds it, or Demo Mode's store does).
   **/
  canUndo(cid: string, aid: string) {
    if (_isDemoSession())
      return _demoLoad(cid).some(function (s) {
        return s.aid === aid;
      });
    return _held.has(_key(cid, aid));
  },

  /** Restores `aid`: at once from what this page holds, and on the server. Resolves when the class has it again,
   * or { restored: false, gone: true } when it was deleted for good.
   **/
  restore(cid: string, aid: string): Promise<{ restored: boolean; gone?: boolean }> {
    _listen();
    const demo = _isDemoSession();
    const snap = demo
      ? _demoLoad(cid).find(function (s) {
          return s.aid === aid;
        })
      : _held.get(_key(cid, aid));
    if (snap) _putBack(snap);
    if (demo) {
      _demoDrop(cid, aid);
      return Promise.resolve({ restored: !!snap, gone: !snap || undefined });
    }
    _held.delete(_key(cid, aid));
    _setCount(cid, _countOf(cid) - 1);
    if (!_writesEnabled() || !_isSendableId(aid)) return Promise.resolve({ restored: !!snap });
    return Promise.resolve(_writeRpc('restore_assessment', { p_id: aid })).then(function (
      res: RpcResult<'restore_assessment'>,
    ) {
      const data = ((res && res.data) || {}) as { gone?: boolean };
      if (data.gone) return { restored: false, gone: true };
      return { restored: !(res && res.error) };
    });
  },

  /** Deletes a piece in the list for good, only if it is still the one the list showed (its deletedAt).
   **/
  forever(cid: string, row: RdRow): Promise<{ deleted: boolean }> {
    _held.delete(_key(cid, row.id));
    _setCount(cid, _countOf(cid) - 1);
    if (_isDemoSession()) {
      _demoDrop(cid, row.id);
      forgetQuiz(cid, row.id);
      return Promise.resolve({ deleted: true });
    }
    return Promise.resolve(_writeRpc('delete_assessment_forever', { p_id: row.id, p_deleted_at: row.deletedAt })).then(
      function (res: RpcResult<'delete_assessment_forever'>) {
        return {
          deleted: !(res && res.error) && !(res && res.data && (res.data as { deleted?: boolean }).deleted === false),
        };
      },
    );
  },

  /** The rubric of a piece Recently Deleted holds here, or null: Restore brings it back too. */
  rubricOf(cid: string, aid: string): string | null {
    const snap = _isDemoSession() ? _demoLoad(cid).find(s => s.aid === aid) : _held.get(_key(cid, aid));
    return (snap && snap.assessment.rubricId) || null;
  },

  /** The rubrics Demo Mode's deleted pieces are on. Signed in, the server knows. */
  rubricsHeld(cid: string): string[] {
    return _isDemoSession() ? _demoLoad(cid).flatMap(s => s.assessment.rubricId || []) : [];
  },

  /** The class's Recently Deleted, newest first. Signed in it is the server's, read once the waiting saves are sent;
   * offline, or when the read fails, { offline: true }.
   **/
  async list(cid: string): Promise<{ rows: RdRow[]; offline?: boolean }> {
    if (_isDemoSession()) {
      const rows = _demoLoad(cid).map(_rowOf).reverse();
      return { rows: rows };
    }
    const sb = getSupabase();
    if (!sb || (typeof navigator !== 'undefined' && navigator.onLine === false)) return { rows: [], offline: true };
    const q = window.v2Queue;
    try {
      if (q && typeof q.flush === 'function') await q.flush();
    } catch (e) {
      /* the read says what the server has */
    }
    const res = await sb.rpc('list_deleted_assessments', { p_course_id: cid });
    if (!res || res.error) return { rows: [], offline: true };
    const rows = (
      Array.isArray(res.data)
        ? (res.data as { id: string; title?: string; deleted_at: string; gone_after: string }[])
        : []
    ).map(function (r) {
      return { id: r.id, title: r.title || '', deletedAt: r.deleted_at, goneAfter: r.gone_after };
    });
    _setCount(cid, rows.length);
    return { rows: rows };
  },

  /** Whether the Assignments page's ⋯ menu shows Recently Deleted: the class has something there.*/
  shown(cid: string) {
    if (_isDemoSession()) return _demoLoad(cid).length > 0;
    for (const s of _held.values()) if (s.cid === cid) return true;
    return _countOf(cid) > 0;
  },

  /** After a class load: its count in Recently Deleted, and out goes any piece whose newest waiting save is its
   * delete (the download was made before the delete reached the server), its marks with it, from the class and the
   * baseline. True when one was taken out: the load is then not the server's version.
   **/
  loaded(cid: string, bundle: B20Bundle & { recently_deleted?: unknown; recently_deleted_rubrics?: unknown }) {
    if (_keepRubrics) _keepRubrics(cid, bundle && bundle.recently_deleted_rubrics);
    const n = bundle && bundle.recently_deleted;
    if (typeof n === 'number' && isFinite(n)) _setCount(cid, n);
    const q = window.v2Queue;
    if (!q || typeof q.queuedEach !== 'function') return false;
    const waiting = q.queuedEach(['delete_assessment', 'restore_assessment']);
    const last: Record<string, { at: string; deleted: boolean }> = {};
    Object.keys(waiting).forEach(function (endpoint) {
      (waiting[endpoint] || []).forEach(function (e) {
        const id = e.payload && (e.payload.p_id as string);
        if (id && !(last[id] && last[id].at > e.created_at))
          last[id] = { at: e.created_at, deleted: endpoint === 'delete_assessment' };
      });
    });
    const kept = function (a: FvAssessment) {
      return !(last[a.id] && last[a.id].deleted);
    };
    const list = (getAssessments(cid) || []) as FvAssessment[];
    const left = list.filter(kept);
    if (left.length === list.length) return false;
    _persistLoadedField(cid, 'assessments', left);
    if (_hasServerState('assessments', cid))
      _rememberServerState('assessments', cid, (_serverState.assessments![cid] as FvAssessment[]).filter(kept));
    _cleanOrphanedScores(cid, left);
    return true;
  },

  /**
   * "27 days left", from the day it goes for good.
   *
   */
  daysLeft(goneAfter: string, now?: number) {
    const n = Math.max(0, Math.ceil((Date.parse(goneAfter) - (now || Date.now())) / DAY_MS));
    return n === 1 ? '1 day left' : n + ' days left';
  },
};

// The three calls carry the outbox's key (fv_idem_check), and restore and Delete Forever wait behind every earlier
// save of the piece and re-key a local id, as delete does (shared/offline-queue.js _assessmentOf, data.js _P_ID_KINDS).
Object.assign(FV_IDEMPOTENT_RPCS, {
  delete_assessment: true,
  restore_assessment: true,
  delete_assessment_forever: true,
});
Object.assign(_P_ID_KINDS, { restore_assessment: 'assessment', delete_assessment_forever: 'assessment' });

// The bridge: the classic files read it as a global.
Object.assign(window, { RecentlyDeleted });
