// @ts-check
/* rubric-rows-as-sent.js — which server row each new criterion and checkbox of one rubric save became.

   upsert_rubric answers with the rubric's id only, so a new criterion's id is read back from the rubric tables
   after the save lands (_resolveRubricCriteria, below; shared/data.js _onCreateLanded calls it), and the writes
   waiting on it (a score, a tick) go with that id. The read is matched against what that save sent, the payload as the outbox sent it,
   never against the rubric as it is when the read comes back: after a reload a later save of the same rubric
   can land first, and a row taken by its place in the list was then another criterion. On Dec 11, 2026 a score
   was written onto it that way, over that criterion's own score.

   The server's rubric must hold exactly what the save sent: each row the save named by id, and one new row for
   each new one, with the name and place it was sent with (a checkbox: its level, label and place). Anything
   else means the rubric changed after the save, and no new row is certain. */

import { ClassCopies } from './class-copies.ts';

export type SentCheck = { id?: string | null; level?: number; label?: string; display_order?: number };

export type SentCriterion = { id?: string | null; name?: string; display_order?: number; checks?: SentCheck[] };

export type ReadCheck = { id: string; level?: number; label?: string; displayOrder?: number };

export type ReadCriterion = { id: string; name?: string; displayOrder?: number; checks?: ReadCheck[] };

export type RowAsSent = { row: ReadCriterion; checks: ReadCheck[] | null };

/** A new criterion's or checkbox's record kept until its id is read back (fv-idmap-v1). */
export interface PendingRubricRec extends NewRowRecord {
  cid: string;
  localId: string;
  entryId?: string;
  queued?: boolean;
  sent?: SentCriterion[] | null;
  _serverRubricId?: string;
}

export type NewRowRecord = { kind: string; index?: number; critIndex?: number; level?: number };

/**
 * The rows read, one for each row sent and in the order sent, or null when they are not exactly the rows sent.
 * A row sent with an id is that row; a new one is the only new row read with its key.
 **/
function pairRows<S extends { id?: string | null }, R extends { id: string }>(
  sent: S[] | undefined,
  read: R[] | undefined,
  sentKey: (row: S) => string,
  readKey: (row: R) => string,
): R[] | null {
  if (!Array.isArray(sent) || !Array.isArray(read) || sent.length !== read.length) return null;
  const named = new Set(sent.map(row => row && row.id).filter(Boolean));
  const fresh = read.filter(row => !named.has(row.id));
  const used: Set<string> = new Set();
  const out: R[] = [];
  for (const row of sent) {
    const hits = row && row.id ? read.filter(r => r.id === row.id) : fresh.filter(r => readKey(r) === sentKey(row));
    if (hits.length !== 1 || used.has(hits[0].id)) return null;
    used.add(hits[0].id);
    out.push(hits[0]);
  }
  return out;
}

const sentCriterionKey = (c: SentCriterion) => JSON.stringify([c.name || '', Number(c.display_order || 0)]);
const readCriterionKey = (c: ReadCriterion) => JSON.stringify([c.name || '', Number(c.displayOrder || 0)]);
const sentCheckKey = (k: SentCheck) => JSON.stringify([Number(k.level), k.label || '', Number(k.display_order || 0)]);
const readCheckKey = (k: ReadCheck) => JSON.stringify([Number(k.level), k.label || '', Number(k.displayOrder || 0)]);

/**
 * Each criterion a save sent (its p_criteria) paired with the row read back, and its checkboxes with theirs
 * (null when they are not the ones sent). Null when the criteria are not the ones sent.
 **/
export function rubricRowsAsSent(
  sent: SentCriterion[] | undefined,
  read: ReadCriterion[] | undefined,
): RowAsSent[] | null {
  const rows = pairRows(sent, read, sentCriterionKey, readCriterionKey);
  if (!rows || !sent) return null;
  return rows.map((row, i) => ({
    row: row,
    checks: pairRows(sent[i].checks, row.checks || [], sentCheckKey, readCheckKey),
  }));
}

/**
 * The server row a new criterion or checkbox of the save became, from its pending-create record: a criterion
 * at `index` in the list sent, a checkbox the `index`-th of `level` in the criterion at `critIndex`. Null when
 * the save did not send that place as a new row, or the rows read are not the ones sent.
 **/
export function newRowAsSent(
  sent: SentCriterion[] | undefined,
  pairs: RowAsSent[] | null,
  rec: NewRowRecord,
): ReadCriterion | ReadCheck | null {
  if (!sent || !pairs) return null;
  if (rec.kind === 'criterion') {
    const at = Number(rec.index);
    return sent[at] && !sent[at].id && pairs[at] ? pairs[at].row : null;
  }
  const crit = sent[Number(rec.critIndex)];
  const pair = pairs[Number(rec.critIndex)];
  if (!crit || !pair || !pair.checks || !Array.isArray(crit.checks)) return null;
  let seen = -1;
  for (let i = 0; i < crit.checks.length; i++) {
    if (Number(crit.checks[i].level) !== Number(rec.level)) continue;
    seen += 1;
    if (seen === Number(rec.index)) return crit.checks[i].id ? null : pair.checks[i];
  }
  return null;
}

/**
 * With no copy of the class to look in: has the row gone from the rubric read? It has when every row there is one the
 * save named or another new one it sent. A row that is neither may be this one, renamed or moved since.
 **/
export function newRowIsGone(
  sent: SentCriterion[] | undefined,
  read: ReadCriterion[] | undefined,
  rec: NewRowRecord,
): boolean {
  if (!sent) return false;
  const others = sent.filter((_, i) => rec.kind !== 'criterion' || i !== Number(rec.index));
  const named = new Set(others.map(c => c.id).filter(Boolean));
  const keys = new Set(others.filter(c => !c.id).map(sentCriterionKey));
  const known = (c: ReadCriterion) => named.has(c.id) || keys.has(readCriterionKey(c));
  if (!(read || []).every(known)) return false;
  if (rec.kind === 'criterion') return true;
  let seen = -1;
  const checks = sent.flatMap((c, i) =>
    (c.checks || []).filter(check => {
      if (i !== Number(rec.critIndex) || Number(check.level) !== Number(rec.level)) return true;
      seen += 1;
      return seen !== Number(rec.index);
    }),
  );
  const namedChecks = new Set(checks.map(k => k.id).filter(Boolean));
  const checkKeys = new Set(checks.filter(k => !k.id).map(sentCheckKey));
  return (read || []).flatMap(c => c.checks || []).every(k => namedChecks.has(k.id) || checkKeys.has(readCheckKey(k)));
}

/**
 * Is a criterion (or, for kind 'check', a checkbox) with this id in any of these lists of rubrics?
 **/
export function rubricRowStillThere(
  lists: Array<Array<{ criteria?: ReadCriterion[] } | null> | null | undefined>,
  kind: string,
  id: string,
): boolean {
  return lists.some(list =>
    (Array.isArray(list) ? list : []).some(rubric =>
      ((rubric && rubric.criteria) || []).some(c =>
        kind === 'check' ? ((c && c.checks) || []).some(k => k && k.id === id) : !!c && c.id === id,
      ),
    ),
  );
}

/**
 * The record that names the outbox entry a rubric's save is (null: nothing in it is new), with the save's new
 * rows recorded as made by that entry, each at its place in the list as it is sent.
 *
 * Asked as the save is sent, not when it was made. In one page the saves of a rubric wait for one another, and a
 * criterion added while one waited was recorded under that one's entry (they shared the rubric's own record, or
 * another new criterion's): the save that landed had never sent it, and it took the row in its place. A record
 * this entry does not send gets an entry of its own, for the save that does.
 **/
export function _rubricSaveRecord(
  cid: string,
  rubric: { id?: string; criteria?: ReadCriterion[] },
): (PendingRubricRec & { entryId: string }) | null {
  const rows: { kind: string; id: string; at: Record<string, string | number | undefined> }[] = [];
  const add = (kind: string, id: string | undefined, at: Record<string, string | number | undefined>) => {
    if (id && !_savedId(kind, id)) rows.push({ kind: kind, id: id, at: at });
  };
  add('rubric', rubric.id, {});
  (rubric.criteria || []).forEach((crit, i) => {
    if (!crit) return;
    add('criterion', crit.id, { parent: rubric.id, index: i });
    const perLevel: Record<number, number> = {};
    (crit.checks || []).forEach(check => {
      if (!check) return;
      const level = Number(check.level);
      const at = perLevel[level] || 0;
      perLevel[level] = at + 1;
      add('check', check.id, { parent: rubric.id, critIndex: i, level: level, index: at });
    });
  });
  const map = _idmap();
  const records = map[cid] || {};
  const mine = rows.map(row => records[_pendingKey(row.kind, row.id)]);
  const first = mine.find(Boolean) || null;
  if (!first) return null;
  const entryId = first.entryId;
  Object.keys(records).forEach(key => {
    const rec = records[key];
    if (rec.entryId === entryId && mine.indexOf(rec) < 0) rec.entryId = _newEntryId();
  });
  mine.forEach((rec, i) => {
    if (rec) Object.assign(rec, rows[i].at, { entryId: entryId });
  });
  _writeIdmap(map);
  return first;
}

const readingBack: Record<string, Promise<void>> = {};

/**
 * Read back the new criteria and checkboxes one upsert_rubric made (`recs`, their pending-create records, each
 * with its rubric's server id), and re-key each to the row it became. A row the teacher removed before the read
 * takes its own writes (a score, a tick) with it, as its scores would go, and nothing else: a later save of the
 * rubric that waited on it goes on (releaseRubricSaves). A row the read cannot match for certain puts its waiting
 * writes on the failed list, where the sync dot shows them.
 * A read that fails is tried again when the outbox next sends (_readBackOwed, below): the
 * rows are on the server, and the writes waiting on them wait on in the outbox meanwhile.
 * One read for each save: a second caller (the save's own .then) has no payload, and gets the first read.
 *@param [sent]  the payload the save sent; without it,
 *   the copy kept on the records (a read the page before this one owed, or one tried again)
 **/
export function _resolveRubricCriteria(
  entryId: string,
  recs: PendingRubricRec[],
  sent?: { p_criteria?: SentCriterion[] } | null | undefined,
): Promise<void> {
  if (sent && Array.isArray(sent.p_criteria)) keepSent(recs, sent.p_criteria);
  if (!readingBack[entryId]) {
    readingBack[entryId] = readBack(recs).finally(() => {
      delete readingBack[entryId];
    });
  }
  return readingBack[entryId];
}

/**
 * What the save sent, as much as the match reads, and its rubric's server id, kept on each record (fv-idmap-v1),
 * so a read made after a reload, or tried again, matches against them too.
 **/
function keepSent(recs: PendingRubricRec[], rows: SentCriterion[]) {
  const check = (k: SentCheck) => ({
    id: k.id || null,
    level: k.level,
    label: k.label,
    display_order: k.display_order,
  });
  const kept = rows.map(c => ({
    id: c.id || null,
    name: c.name,
    display_order: c.display_order,
    checks: Array.isArray(c.checks) ? c.checks.map(check) : undefined,
  }));
  const map = _idmap();
  recs.forEach(rec => {
    const stored = map[rec.cid] && map[rec.cid][_pendingKey(rec.kind, rec.localId)];
    const known = { sent: kept, _serverRubricId: rec._serverRubricId };
    if (stored) Object.assign(stored, known);
    Object.assign(rec, known);
  });
  _writeIdmap(map);
}

/**
 * A row the teacher removed: the rubric saves waiting on its id go on. A save made between the row's own save and
 * its removal names the row, and may make criteria added since, with scores waiting on them in turn: dropped with
 * the row, it would take them all. It goes out naming the row by the server's id, or as a new row when which one
 * it became is not certain; the save that removed the row comes after it and takes the row off again.
 **/
function releaseRubricSaves(rec: PendingRubricRec, serverId: string | null) {
  const q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite((entry: QueueEntry) => {
    if (entry.endpoint !== 'upsert_rubric' || (entry.blocked_on || []).indexOf(rec.localId) < 0) return null;
    const visit = (kind: string, id: string) => (kind === rec.kind && id === rec.localId ? serverId : id);
    const payload = _mapIdParams(entry.endpoint, entry.payload, visit).payload;
    return { payload: payload, blockedOn: _blockedLocalIds(entry.endpoint, payload) };
  });
}

/** The class's rubrics as this device kept them. The new app opens no old class (data-api/todaysWaiting.ts), so the page has
 *  not read them: they tell a row the teacher removed from one the read can't match. Null when there are none. */
async function rubricsKept(cid: string): Promise<Array<{ criteria?: ReadCriterion[] } | null> | null> {
  try {
    const value: unknown = JSON.parse((await ClassCopies.kept('rubrics', cid)) || 'null');
    return Array.isArray(value) ? value : null;
  } catch (e) {
    return null;
  }
}

function readBack(recs: PendingRubricRec[]): Promise<void> {
  const cid = recs[0].cid;
  const q = window.v2Queue;
  const drop = (rec: PendingRubricRec, opts?: QueueSendOptions) => {
    _unregisterPendingCreate(rec);
    if (q && typeof q.dropBlockedOn === 'function') q.dropBlockedOn(rec.localId, opts || {});
  };
  return Promise.resolve()
    .then(() => _loadCanonicalRubrics(cid))
    .then(async canonical => {
      const rubric = (canonical || []).find(r => r && r.id === recs[0]._serverRubricId);
      const sentRows: SentCriterion[] | undefined = Array.isArray(recs[0].sent) ? recs[0].sent : undefined;
      const pairs = rubric ? rubricRowsAsSent(sentRows, rubric.criteria) : null;
      const saved = _readCopy('rubrics', cid, null) || (await rubricsKept(cid));
      const onDevice = [getRubrics(cid), saved || []];
      recs.forEach(rec => {
        const row = newRowAsSent(sentRows, pairs, rec as NewRowRecord);
        // On the device under its local id, or already under the server's (a class read from the server since).
        const isHere = [rec.localId, row && row.id].some(id => !!id && rubricRowStillThere(onDevice, rec.kind, id));
        const there = isHere || (!saved && (!!row || !newRowIsGone(sentRows, rubric?.criteria, rec)));
        if (!there) {
          _unregisterPendingCreate(rec);
          releaseRubricSaves(rec, row ? row.id : null);
          drop(rec); // what still waits on it is its own (a score, a tick): they go with it
          if (row) _rekey(cid, rec.kind, rec.localId, row.id);
        } else if (row && _isUuid(row.id)) {
          _unregisterPendingCreate(rec);
          _rekey(cid, rec.kind, rec.localId, row.id);
        } else
          drop(rec, {
            deadLetter: true,
            error: 'rubric ' + (rec.kind === 'check' ? 'checkbox' : 'criterion') + ' was not matched',
          });
      });
    })
    .catch(err => {
      console.warn('Could not read back rubric criteria; trying again when the outbox next sends:', err);
      recs.forEach(rec => {
        if (!q || !_readBackOwed(q, rec))
          drop(rec, { deadLetter: true, error: 'rubric criteria could not be read back' });
      });
    });
}

/* ── A new criterion's id, read back by the next page ────────────────────
   upsert_rubric answers with the rubric's id only; a new criterion's or
   checkbox's id is read back from the rubric tables (_resolveRubricCriteria).
   A page that closes before the read returns leaves the record of the create
   with its entry gone, and maybe a later save of the rubric waiting in the
   outbox, naming the row by its local id. Forgetting the record, as for any
   record whose entry is gone, let that save go with the local id in it, which
   the server refuses. The next page keeps the record and does the read itself,
   when the outbox next starts to send (so, online). So does this page when its
   read fails (a dropped connection): the writes that wait on the row stay in
   the outbox, held, instead of going to the failed list, which a page load
   would empty with them in it. */
const _readBacksOwed: PendingRubricRec[] = [];
let _readBackUnsubscribe: (() => void) | null = null;

/**
 * For a record whose entry has left the outbox (_prunePendingCreates).
 *@returns keep the record: its id will be read back
 */
export function _readBackOwed(q: NonNullable<Window['v2Queue']>, rec: PendingRubricRec): boolean {
  if ((rec.kind !== 'criterion' && rec.kind !== 'check') || !rec.queued) return false;
  if (typeof q.subscribe !== 'function' || typeof q.deadLetter !== 'function') return false;
  // Its create is on the failed list: the server refused it, and there is no row.
  if (q.deadLetter().some(e => e && e.id === rec.entryId)) return false;
  if (!_readBacksOwed.some(r => r.kind === rec.kind && r.localId === rec.localId)) _readBacksOwed.push(rec);
  if (!_readBackUnsubscribe) {
    _readBackUnsubscribe = q.subscribe(evt => {
      if (evt && evt.kind === 'flush:start') _readBackNow();
    });
  }
  return true;
}

function _readBackNow() {
  if (!_readBacksOwed.length || !navigator.onLine) return;
  const recs = _readBacksOwed.splice(0);
  if (_readBackUnsubscribe) _readBackUnsubscribe();
  _readBackUnsubscribe = null;
  // One read for each save: its rows are matched against what that save sent (rec.sent), all together.
  const bySave: Record<string, PendingRubricRec[]> = {};
  recs.forEach(rec => {
    if (!_pendingCreateFor(rec.kind, rec.localId)) return; // another tab's read got there first
    (bySave[rec.entryId!] = bySave[rec.entryId!] || []).push(rec);
  });
  Object.keys(bySave).forEach(entryId => _resolveRubricCriteria(entryId, bySave[entryId]));
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  rubricRowsAsSent,
  newRowAsSent,
  rubricRowStillThere,
  _rubricSaveRecord,
  _resolveRubricCriteria,
  _readBackOwed,
});
