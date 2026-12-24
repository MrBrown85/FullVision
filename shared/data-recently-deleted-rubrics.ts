// @ts-check
/* A deleted rubric in Recently Deleted (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 10): it waits 30
   days with the marks given on it, and comes back by itself or with an assessment that needs it. Signed in, the server
   keeps it (migrations/2026122401_rubric_recently_deleted.sql) and this page holds what it took in memory, so it is back
   at once. In Demo Mode the whole of it goes to gb-deleted-rubrics-<class id>. The rebuilt web app calls this; today's
   app deletes a rubric with deleteRubric (shared/data-rubrics.ts). Nothing here computes a grade. */
import { _registerRubricKeeping } from './data-recently-deleted.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;
const DEMO_KEY = 'gb-deleted-rubrics-';
const COUNT_KEY = 'gb-deleted-count-rubrics-';

type Scores = Record<string, FvScoreEntry[]>;

/** What a delete took out of the class. */
type RubricSnap = {
  cid: string;
  at: number;
  index: number;
  rubric: FvRubric;
  /** The assessments that were on it. */
  on: string[];
  scores: Scores;
  checks: Record<string, string[]>;
};

export type DeletedRubricRow = {
  id: string;
  name: string;
  deletedAt: string;
  goneAfter: string;
  /** An assessment in Recently Deleted is on it: it stays while that does. */
  needed: boolean;
};

const _held: Map<string, RubricSnap> = new Map();
const _heldKey = (cid: string, rid: string) => cid + ' ' + rid;

function _load(cid: string): RubricSnap[] {
  const all = _safeParseLS(DEMO_KEY + cid, null) as RubricSnap[] | null;
  return Array.isArray(all) ? all : [];
}
function _save(cid: string, list: RubricSnap[]) {
  if (list.length) _safeLSSet(DEMO_KEY + cid, JSON.stringify(list));
  else localStorage.removeItem(DEMO_KEY + cid);
}
const _without = (cid: string, rid: string) => _load(cid).filter(s => s.rubric.id !== rid);

/* Demo Mode's, less those past their 30 days that no assessment in Recently Deleted is on (`isNeeded`). */
function _demoList(cid: string, isNeeded: (rid: string) => boolean): RubricSnap[] {
  const all = _load(cid);
  const live = all.filter(s => Date.now() - s.at < KEEP_DAYS * DAY_MS || isNeeded(s.rubric.id));
  if (live.length !== all.length) _save(cid, live);
  return live;
}

function _setCount(cid: string, n: number | null) {
  if (n === null) localStorage.removeItem(COUNT_KEY + cid);
  else _safeLSSet(COUNT_KEY + cid, String(Math.max(0, n)));
}

function _take(cid: string, rid: string): RubricSnap | null {
  const list = getRubrics(cid) as FvRubric[];
  const index = list.findIndex(r => r.id === rid);
  if (index < 0) return null;
  const rubric = list[index];
  const criteria = (rubric.criteria || []).map(c => c.id);
  const boxes = (rubric.criteria || []).flatMap(c => (c.checks || []).map(k => k.id as string));
  const scores: Scores = {};
  Object.entries((getScores(cid) || {}) as Scores).forEach(([sid, entries]) => {
    const mine = (entries || []).filter(e => e && criteria.indexOf(e.tagId as string) >= 0);
    if (mine.length) scores[sid] = structuredClone(mine);
  });
  const checks: Record<string, string[]> = {};
  Object.entries((getRubricChecks(cid) || {}) as Record<string, string[]>).forEach(([key, ticked]) => {
    const mine = (ticked || []).filter(id => boxes.indexOf(id) >= 0);
    if (mine.length) checks[key] = mine;
  });
  const on = (getAssessments(cid) as FvAssessment[]).filter(a => a.rubricId === rid).map(a => a.id);
  return { cid, at: Date.now(), index, rubric: structuredClone(rubric), on, scores, checks };
}

/* A field of the class as it is saved here, and as the server is known to have it. Demo Mode has only the first. */
function _setBoth<T>(field: string, cid: string, now: T, change: (value: T) => T) {
  _saveCourseField(field, cid, change(structuredClone(now)));
  if (!_isDemoSession() && _hasServerState(field, cid))
    _rememberServerState(
      field,
      cid,
      change(structuredClone((_serverState as Record<string, Record<string, T>>)[field][cid])),
    );
}

/* The entries of `mine` that `all` has none for. */
function _withScores(all: Scores, mine: Scores): Scores {
  Object.entries(mine).forEach(([sid, entries]) => {
    const has = (e: FvScoreEntry) =>
      (all[sid] || []).some(x => x.assessmentId === e.assessmentId && x.tagId === e.tagId);
    all[sid] = (all[sid] || []).concat(structuredClone(entries.filter(e => !has(e))));
  });
  return all;
}

/* Puts it back in the class and in what the server is known to have together, so no save sends any of it: the server
   puts back its own. An assessment given another rubric, scoring or level since keeps it, as there. */
function _putBack(snap: RubricSnap) {
  const { cid, rubric } = snap;
  const since = new Date(snap.at).toISOString();
  const all = (getScores(cid) || {}) as Scores;
  const isRescored = (aid: string) =>
    Object.values(all).some(list =>
      (list || []).some(e => e.assessmentId === aid && Number(e.score) > 0 && String(e.created || '') > since),
    );
  const back = (a: FvAssessment) =>
    snap.on.indexOf(a.id) >= 0 && !a.rubricId && (a.scoreMode || 'proficiency') === 'proficiency' && !isRescored(a.id);
  const returning = (getAssessments(cid) as FvAssessment[]).filter(back).map(a => a.id);
  _setBoth('rubrics', cid, getRubrics(cid) as FvRubric[], list =>
    list.some(r => r.id === rubric.id)
      ? list
      : list.toSpliced(Math.min(snap.index, list.length), 0, structuredClone(rubric)),
  );
  _setBoth('assessments', cid, getAssessments(cid) as FvAssessment[], list =>
    list.map(a => (returning.indexOf(a.id) >= 0 ? Object.assign({}, a, { rubricId: rubric.id }) : a)),
  );
  _setBoth('scores', cid, all, scores => _withScores(scores, snap.scores));
  const ticked = Object.assign({}, getRubricChecks(cid)) as Record<string, string[]>;
  Object.entries(snap.checks).forEach(([key, ids]) => {
    ticked[key] = Array.from(new Set((ticked[key] || []).concat(ids)));
  });
  _saveCourseField('rubricChecks', cid, ticked);
}

/* The assessments that lose it, here and in what the server is known to have: it takes them off itself. */
function _unlink(cid: string, rid: string) {
  _setBoth('assessments', cid, getAssessments(cid) as FvAssessment[], list =>
    list.map(a => {
      if (a.rubricId !== rid) return a;
      const { rubricId: _gone, ...rest } = a;
      return rest as FvAssessment;
    }),
  );
}

export const DeletedRubrics = {
  /** Whether a deleted rubric is kept: Demo Mode keeps it, and the server once a class load has said how many it has. */
  areKept: (cid: string) => _isDemoSession() || localStorage.getItem(COUNT_KEY + cid) !== null,

  /** Deletes it into Recently Deleted. */
  remove(cid: string, rid: string): Promise<unknown> {
    const snap = _take(cid, rid);
    if (!snap) return Promise.resolve();
    if (_isDemoSession()) _save(cid, _load(cid).concat([snap]));
    else if (DeletedRubrics.areKept(cid)) {
      _held.set(_heldKey(cid, rid), snap);
      _setCount(cid, DeletedRubrics.count(cid) + 1);
    }
    const saving = saveRubrics(
      cid,
      (getRubrics(cid) as FvRubric[]).filter(r => r.id !== rid),
    );
    _unlink(cid, rid);
    return saving;
  },

  /** Puts back what this page holds of it. False when it holds nothing. */
  back(cid: string, rid: string | null | undefined): boolean {
    if (!rid || (getRubrics(cid) as FvRubric[]).some(r => r.id === rid)) return false;
    const snap = _isDemoSession() ? _load(cid).find(s => s.rubric.id === rid) : _held.get(_heldKey(cid, rid));
    if (!snap) return false;
    _putBack(snap);
    if (_isDemoSession()) _save(cid, _without(cid, rid));
    else {
      _held.delete(_heldKey(cid, rid));
      _setCount(cid, DeletedRubrics.count(cid) - 1);
    }
    return true;
  },

  /** Restores it: at once from what this page holds, and on the server, whose class is then read again. */
  async restore(cid: string, rid: string): Promise<boolean> {
    const isBack = DeletedRubrics.back(cid, rid);
    if (_isDemoSession()) return isBack;
    if (!isBack) _setCount(cid, DeletedRubrics.count(cid) - 1);
    const res = await _writeRpc('restore_rubric', { p_id: rid });
    const data = ((res && res.data) || {}) as { restored?: boolean };
    delete _classVersion[cid]; // read again in full, whatever the answer was
    _handleExternalCourseUpdate(cid, 'gradebook');
    return !(res && res.error) && data.restored === true;
  },

  /** Deletes one in the list for good, only if it is still the one the list showed. */
  async forever(cid: string, row: { id: string; deletedAt: string }): Promise<boolean> {
    _held.delete(_heldKey(cid, row.id));
    if (_isDemoSession()) {
      _save(cid, _without(cid, row.id));
      return true;
    }
    const res = await _writeRpc('delete_rubric_forever', { p_id: row.id, p_deleted_at: row.deletedAt });
    const isGone = !(res && res.error) && ((res && res.data) as { deleted?: boolean } | null)?.deleted === true;
    if (isGone) _setCount(cid, DeletedRubrics.count(cid) - 1);
    return isGone;
  },

  /** The class's deleted rubrics, newest first. `inDeletedWork` are the rubrics Demo Mode's deleted assessments are on.
   * None on a server that doesn't keep them; null when the read fails. */
  async list(cid: string, inDeletedWork: string[]): Promise<DeletedRubricRow[] | null> {
    if (_isDemoSession()) {
      const isNeeded = (rid: string) => inDeletedWork.indexOf(rid) >= 0;
      return _demoList(cid, isNeeded)
        .map(s => ({
          id: s.rubric.id,
          name: s.rubric.name || '',
          deletedAt: new Date(s.at).toISOString(),
          goneAfter: new Date(s.at + KEEP_DAYS * DAY_MS).toISOString(),
          needed: isNeeded(s.rubric.id),
        }))
        .reverse();
    }
    if (!DeletedRubrics.areKept(cid)) return [];
    const res = await getSupabase()!.rpc('list_deleted_rubrics' as 'list_deleted_assessments', { p_course_id: cid });
    if (!res || res.error) return null;
    const rows = (Array.isArray(res.data) ? res.data : []) as {
      id: string;
      name: string;
      deleted_at: string;
      gone_after: string;
      needed: boolean;
    }[];
    _setCount(cid, rows.length);
    return rows.map(r => ({
      id: r.id,
      name: r.name || '',
      deletedAt: r.deleted_at,
      goneAfter: r.gone_after,
      needed: r.needed === true,
    }));
  },

  /** How many the class has there, as this device last knew. */
  count(cid: string): number {
    if (_isDemoSession()) return _load(cid).length;
    const n = Number(_safeParseLS(COUNT_KEY + cid, 0));
    return isFinite(n) && n > 0 ? n : 0;
  },
};

// A class load says how many the server keeps; one that says nothing doesn't keep them.
_registerRubricKeeping((cid, n) => _setCount(cid, typeof n === 'number' && isFinite(n) ? n : null));

Object.assign(FV_IDEMPOTENT_RPCS, { restore_rubric: true, delete_rubric_forever: true });
Object.assign(_P_ID_KINDS, { restore_rubric: 'rubric', delete_rubric_forever: 'rubric' });
