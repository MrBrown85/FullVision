// @ts-check
/* data-refused-writes.ts — A save the server refused: the field goes back to what the server has.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _warnWriteRefused } from './data-utilities.ts';
import { _scoreEntryKey, _scoreEntryRemoteChanged } from './data-report-notes.ts';
import { _saveProblemChanged } from './data-state.ts';
import { _cloneValue, _hasServerState } from './data-server-baseline.ts';
import { _assessmentById } from './data-lookups.ts';
import { _pendingCreatesByEntry } from './data-pending-ids.ts';
import type { ServerStateByName } from './data-server-baseline.ts';

/* ── Rejected writes and the baseline (write-path audit §3, §5) ───────────
   A save advances the baseline as it dispatches its diff, so a write the
   server rejects (dead letter) or the outbox refuses (full) would never be
   diffed again. Each write therefore remembers the baseline row it was
   diffed against, and a rejection puts that row back: the next save of the
   field sends it again. Rows of students, assessments, scores and statuses;
   categories go up as one list and handle it in their own save. Other
   fields rely on the outbox's one retry on the next page load. In memory
   only: after a reload the baseline comes from the server again. */
export var _baselineUndo: Record<string, BaselineUndo> = {}; // outbox entry id → { field, cid, match?, prev }

/* A score write this page sent that the server rejected stays in the dead
   letter, and the next page load sends it once more. If the teacher then
   puts the cell back to what the server holds (a clear rejected, the same 17
   typed again), the save sends nothing for it, and that retry would undo the
   retyped score. A save that leaves such a cell as the server has it
   dismisses the rejected write. */
export var _rejectedScoreWrites: Record<string, { cid: string; row: Record<string, unknown> }> = {}; // dead-letter entry id → { cid, row: its payload }

/* Every field a score write sets: the diff's fields and the Note for the
   Report, which save_score_report_note sends on its own. */
export function _sameOnServer(a: FvScoreEntry, b: FvScoreEntry) {
  return !_scoreEntryRemoteChanged(a, b) && (a.reportNote || '') === (b.reportNote || '');
}

export function _dismissOverriddenScoreWrites(
  cid: string,
  baseline: Record<string, FvScoreEntry[]> | null | undefined,
  next: Record<string, FvScoreEntry[]>,
) {
  var q = window.v2Queue;
  if (!q || typeof q.dismissDeadLetter !== 'function') return;
  Object.keys(_rejectedScoreWrites).forEach(function (id) {
    var w = _rejectedScoreWrites[id];
    if (w.cid !== cid) return;
    var sid = w.row.p_enrollment_id as string;
    var aid = w.row.p_assessment_id;
    var cell = function (blob: Record<string, FvScoreEntry[]>) {
      var out: Record<string, FvScoreEntry> = {};
      ((blob && blob[sid]) || []).forEach(function (e) {
        if (e && e.assessmentId === aid) out[_scoreEntryKey(sid, e) as string] = e;
      });
      return out;
    };
    var was: Record<string, FvScoreEntry> = cell(baseline as Record<string, FvScoreEntry[]>);
    var now: Record<string, FvScoreEntry> = cell(next);
    var keys = Object.keys(was);
    var same =
      keys.length === Object.keys(now).length &&
      keys.every(function (k) {
        return now[k] && _sameOnServer(was[k], now[k]);
      });
    if (!same) return;
    delete _rejectedScoreWrites[id];
    q.dismissDeadLetter(id);
  });
}

/* A Missing, Excused or Late mark this page sent that the server rejected
   stays in the dead letter, and the next page load sends it once more. If
   the teacher then puts the cell back to what the server holds (Missing
   rejected, then taken off again), the save sends nothing for it, and that
   retry would put the mark back. A save that leaves such a cell as the
   server has it dismisses the rejected write. */
export var _rejectedStatusWrites: Record<string, { cid: string; row: Record<string, unknown> }> = {}; // dead-letter entry id → { cid, row: its payload }

export function _dismissOverriddenStatusWrites(
  cid: string,
  baseline: Record<string, string> | null | undefined,
  next: Record<string, string>,
) {
  var q = window.v2Queue;
  if (!q || typeof q.dismissDeadLetter !== 'function') return;
  Object.keys(_rejectedStatusWrites).forEach(function (id) {
    var w = _rejectedStatusWrites[id];
    if (w.cid !== cid) return;
    var key = w.row.p_enrollment_id + ':' + w.row.p_assessment_id;
    if (((baseline || {})[key] || null) !== ((next || {})[key] || null)) return;
    delete _rejectedStatusWrites[id];
    q.dismissDeadLetter(id);
  });
}

/* Which baseline row a write sets, from its RPC name and params. */
export interface BaselineParams {
  p_id?: string | null;
  p_enrollment_id?: string | null;
  p_assessment_id?: string | null;
}
export interface BaselineRow {
  field: string;
  match?: string;
  id?: string | null;
  sid?: string | null;
  aid?: string | null;
}
// Kept with an outbox entry: the baseline row its write was diffed against, to put back if the write is rejected.
export interface BaselineUndo {
  field: string;
  cid: string;
  match?: string;
  prev: unknown;
}
export function _baselineRowOf(name: string, params: BaselineParams | null | undefined): BaselineRow | null {
  params = params || {};
  switch (name) {
    case 'update_assessment':
    case 'save_assessment_tags':
    case 'save_collab':
    case 'delete_assessment':
      return { field: 'assessments', match: 'id', id: params.p_id };
    case 'update_enrollment':
      return { field: 'students', match: 'id', id: params.p_id };
    case 'withdraw_student':
      return { field: 'students', match: 'id', id: params.p_enrollment_id };
    case 'update_student':
      return { field: 'students', match: 'personId', id: params.p_id };
    case 'upsert_score':
    case 'upsert_tag_score':
    case 'upsert_rubric_score':
    case 'save_score_comment':
    case 'save_score_report_note':
    case 'clear_score':
      return { field: 'scores', sid: params.p_enrollment_id, aid: params.p_assessment_id };
    case 'set_score_status':
      return { field: 'statuses', sid: params.p_enrollment_id, aid: params.p_assessment_id };
  }
  return null;
}

/* The course whose baseline holds that row. Score and status writes carry
   no course id, so the course is the one whose assessments include it. */
export function _baselineCidOf(row: BaselineRow) {
  var byCid = (_serverState as ServerStateByName)[row.field] || {};
  var cids = Object.keys(byCid);
  for (var i = 0; i < cids.length; i++) {
    var value = byCid[cids[i]];
    if (row.match) {
      if (Array.isArray(value) && value.some(r => r && r[row.match as string] === row.id)) return cids[i];
    } else if (
      _assessmentById(cids[i], row.aid as string) ||
      (value && (value as Record<string, unknown>)[row.sid as string])
    ) {
      return cids[i];
    }
  }
  return null;
}

/* What the baseline holds for the row now, before the save advances it. */
export function _snapshotBaselineRow(name: string, params: BaselineParams | null | undefined): BaselineUndo | null {
  var row = _baselineRowOf(name, params);
  if (!row || (row.match ? !row.id : !row.sid || !row.aid)) return null;
  var cid = _baselineCidOf(row);
  if (!cid) return null;
  var value = (_serverState as ServerStateByName)[row.field][cid];
  var prev;
  if (row.match) {
    prev = _cloneValue(
      (value as Loose<FvScoreEntry>[]).find(
        (r: FvScoreEntry) =>
          r &&
          (r as Loose<FvScoreEntry>)[(row as NonNullable<typeof row>).match as string] ===
            (row as NonNullable<typeof row>).id,
      ),
    );
  } else if (row.field === 'scores') {
    prev = _cloneValue(
      ((value as Record<string, FvScoreEntry[]>)[row.sid as string] || []).filter(
        (e: FvScoreEntry) => e && e.assessmentId === (row as NonNullable<typeof row>).aid,
      ),
    );
  } else {
    prev = (value as Record<string, unknown>)[row.sid + ':' + row.aid];
  }
  return { field: row.field, cid: cid, match: row.match, prev: prev };
}

/* Put a rejected write's row back as it was before the write was diffed.
   The ids come from the entry as it is now, so a re-key since the snapshot
   is kept. */
export function _revertBaselineRow(
  undo: BaselineUndo | null | undefined,
  name: string,
  params: BaselineParams | null | undefined,
) {
  if (!undo || !_hasServerState(undo.field, undo.cid)) return;
  var row = _baselineRowOf(name, params);
  if (!row) return;
  var value = (_serverState as ServerStateByName)[undo.field][undo.cid];
  if (undo.match) {
    if (!Array.isArray(value) || !row.id) return;
    var at = value.findIndex(r => r && r[undo.match as string] === (row as NonNullable<typeof row>).id);
    if (undo.prev === undefined) return;
    var prev = _cloneValue(undo.prev) as Record<string, unknown>;
    prev[undo.match] = row.id;
    if (at >= 0) value[at] = prev;
    else value.push(prev);
    return;
  }
  if (undo.field === 'scores') {
    var entries = ((value as Record<string, FvScoreEntry[]>)[row.sid as string] || []).filter(
      (e: FvScoreEntry) => e && e.assessmentId !== (row as NonNullable<typeof row>).aid,
    );
    ((undo.prev || []) as FvScoreEntry[]).forEach(function (e: FvScoreEntry) {
      entries.push(Object.assign(_cloneValue(e), { assessmentId: (row as NonNullable<typeof row>).aid }));
    });
    if (entries.length) (value as Record<string, FvScoreEntry[]>)[row.sid as string] = entries;
    else delete (value as Record<string, FvScoreEntry[]>)[row.sid as string];
    return;
  }
  var key = row.sid + ':' + row.aid;
  if (undo.prev === undefined) delete (value as Record<string, unknown>)[key];
  else (value as Record<string, unknown>)[key] = undo.prev;
}

/* Pushes the outbox refused, counted so a save can tell its own write was
   refused (it happens synchronously, inside the save). */
export var _writeRefusals = 0;

export function _onWriteRefused(
  name: string,
  params: BaselineParams | null | undefined,
  undo: BaselineUndo | null | undefined,
  reason: string,
  entryId: string | undefined,
) {
  _writeRefusals++;
  _warnWriteRefused(name, reason);
  // A refused create is forgotten, and its row leaves the baseline, so the
  // next save of the field creates it again. Not one refused because a write
  // already waits under its id ('id_taken'): that write is the create.
  var creates = reason === 'id_taken' ? [] : _pendingCreatesByEntry(entryId);
  if (creates.length) _onCreateAbandoned(entryId, false);
  // After the save that dispatched it has advanced the baseline.
  Promise.resolve().then(function () {
    _revertBaselineRow(undo, name, params);
    creates.forEach(function (rec) {
      var field = rec.kind === 'student' ? 'students' : rec.kind === 'assessment' ? 'assessments' : null;
      if (!field || !_hasServerState(field, rec.cid)) return;
      (_serverState as ServerStateByName)[field][rec.cid] = (
        (_serverState as ServerStateByName)[field][rec.cid] as FvScoreEntry[]
      ).filter((r: FvScoreEntry) => !r || r.id !== rec.localId);
    });
  });
  if (!_outboxRefused) {
    _outboxRefused = true;
    _saveProblemChanged();
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _baselineUndo,
  _dismissOverriddenScoreWrites,
  _dismissOverriddenStatusWrites,
  _onWriteRefused,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _writeRefusals: { get: () => _writeRefusals, set: value => (_writeRefusals = value) },
});
