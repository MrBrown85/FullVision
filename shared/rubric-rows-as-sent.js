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

/**
 * @typedef {{ id?: string | null, level?: number, label?: string, display_order?: number }} SentCheck
 * @typedef {{ id?: string | null, name?: string, display_order?: number, checks?: SentCheck[] }} SentCriterion
 * @typedef {{ id: string, level?: number, label?: string, displayOrder?: number }} ReadCheck
 * @typedef {{ id: string, name?: string, displayOrder?: number, checks?: ReadCheck[] }} ReadCriterion
 * @typedef {{ row: ReadCriterion, checks: ReadCheck[] | null }} RowAsSent
 * @typedef {{ kind: string, index?: number, critIndex?: number, level?: number }} NewRowRecord
 */

/**
 * The rows read, one for each row sent and in the order sent, or null when they are not exactly the rows sent.
 * A row sent with an id is that row; a new one is the only new row read with its key.
 * @template {{ id?: string | null }} S
 * @template {{ id: string }} R
 * @param {S[] | undefined} sent
 * @param {R[] | undefined} read
 * @param {(row: S) => string} sentKey
 * @param {(row: R) => string} readKey
 * @returns {R[] | null}
 */
function pairRows(sent, read, sentKey, readKey) {
  if (!Array.isArray(sent) || !Array.isArray(read) || sent.length !== read.length) return null;
  const named = new Set(sent.map(row => row && row.id).filter(Boolean));
  const fresh = read.filter(row => !named.has(row.id));
  /** @type {Set<string>} */
  const used = new Set();
  /** @type {R[]} */
  const out = [];
  for (const row of sent) {
    const hits = row && row.id ? read.filter(r => r.id === row.id) : fresh.filter(r => readKey(r) === sentKey(row));
    if (hits.length !== 1 || used.has(hits[0].id)) return null;
    used.add(hits[0].id);
    out.push(hits[0]);
  }
  return out;
}

/** @param {SentCriterion} c */
const sentCriterionKey = c => JSON.stringify([c.name || '', Number(c.display_order || 0)]);
/** @param {ReadCriterion} c */
const readCriterionKey = c => JSON.stringify([c.name || '', Number(c.displayOrder || 0)]);
/** @param {SentCheck} k */
const sentCheckKey = k => JSON.stringify([Number(k.level), k.label || '', Number(k.display_order || 0)]);
/** @param {ReadCheck} k */
const readCheckKey = k => JSON.stringify([Number(k.level), k.label || '', Number(k.displayOrder || 0)]);

/**
 * Each criterion a save sent (its p_criteria) paired with the row read back, and its checkboxes with theirs
 * (null when they are not the ones sent). Null when the criteria are not the ones sent.
 * @param {SentCriterion[] | undefined} sent
 * @param {ReadCriterion[] | undefined} read
 * @returns {RowAsSent[] | null}
 */
export function rubricRowsAsSent(sent, read) {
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
 * @param {SentCriterion[] | undefined} sent
 * @param {RowAsSent[] | null} pairs
 * @param {NewRowRecord} rec
 * @returns {ReadCriterion | ReadCheck | null}
 */
export function newRowAsSent(sent, pairs, rec) {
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
 * Is a criterion (or, for kind 'check', a checkbox) with this id in any of these lists of rubrics?
 * @param {Array<Array<{ criteria?: ReadCriterion[] } | null> | null | undefined>} lists
 * @param {string} kind
 * @param {string} id
 * @returns {boolean}
 */
export function rubricRowStillThere(lists, kind, id) {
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
 * @param {string} cid
 * @param {{ id?: string, criteria?: ReadCriterion[] }} rubric
 * @returns {Record<string, any> | null}
 */
export function _rubricSaveRecord(cid, rubric) {
  /** @type {{ kind: string, id: string, at: Record<string, any> }[]} */
  const rows = [];
  /** @param {string} kind @param {string | undefined} id @param {Record<string, any>} at */
  const add = (kind, id, at) => {
    if (id && !_savedId(kind, id)) rows.push({ kind: kind, id: id, at: at });
  };
  add('rubric', rubric.id, {});
  (rubric.criteria || []).forEach((crit, i) => {
    if (!crit) return;
    add('criterion', crit.id, { parent: rubric.id, index: i });
    /** @type {Record<number, number>} */
    const perLevel = {};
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

/** @type {Record<string, Promise<void>>} */
const readingBack = {};

/**
 * Read back the new criteria and checkboxes one upsert_rubric made (`recs`, their pending-create records, each
 * with its rubric's server id), and re-key each to the row it became. A row the teacher removed before the read
 * takes its own writes (a score, a tick) with it, as its scores would go, and nothing else: a later save of the
 * rubric that waited on it goes on (releaseRubricSaves). A row the read cannot match for certain puts its waiting
 * writes on the failed list, where the sync dot shows them.
 * A read that fails is tried again when the outbox next sends (_readBackOwed, below): the
 * rows are on the server, and the writes waiting on them wait on in the outbox meanwhile.
 * One read for each save: a second caller (the save's own .then) has no payload, and gets the first read.
 * @param {string} entryId
 * @param {Array<Record<string, any>>} recs
 * @param {{ p_criteria?: SentCriterion[] } | null | undefined} [sent]  the payload the save sent; without it,
 *   the copy kept on the records (a read the page before this one owed, or one tried again)
 * @returns {Promise<void>}
 */
export function _resolveRubricCriteria(entryId, recs, sent) {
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
 * @param {Array<Record<string, any>>} recs
 * @param {SentCriterion[]} rows
 */
function keepSent(recs, rows) {
  /** @param {SentCheck} k */
  const check = k => ({ id: k.id || null, level: k.level, label: k.label, display_order: k.display_order });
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
 * @param {Record<string, any>} rec
 * @param {string | null} serverId
 */
function releaseRubricSaves(rec, serverId) {
  const q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite((/** @type {Record<string, any>} */ entry) => {
    if (entry.endpoint !== 'upsert_rubric' || (entry.blocked_on || []).indexOf(rec.localId) < 0) return null;
    const visit = (/** @type {string} */ kind, /** @type {string} */ id) =>
      kind === rec.kind && id === rec.localId ? serverId : id;
    const payload = _mapIdParams(entry.endpoint, entry.payload, visit).payload;
    return { payload: payload, blockedOn: _blockedLocalIds(entry.endpoint, payload) };
  });
}

/**
 * @param {Array<Record<string, any>>} recs
 * @returns {Promise<void>}
 */
function readBack(recs) {
  const cid = recs[0].cid;
  const q = window.v2Queue;
  /** @param {Record<string, any>} rec @param {Record<string, any>} [opts] */
  const drop = (rec, opts) => {
    _unregisterPendingCreate(rec);
    if (q && typeof q.dropBlockedOn === 'function') q.dropBlockedOn(rec.localId, opts || {});
  };
  return Promise.resolve()
    .then(() => _loadCanonicalRubrics(cid))
    .then(canonical => {
      const rubric = (canonical || []).find((/** @type {any} */ r) => r && r.id === recs[0]._serverRubricId);
      /** @type {SentCriterion[] | undefined} */
      const sentRows = Array.isArray(recs[0].sent) ? recs[0].sent : undefined;
      const pairs = rubric ? rubricRowsAsSent(sentRows, rubric.criteria) : null;
      const onDevice = [getRubrics(cid), _safeParseLS('gb-rubrics-' + cid, [])];
      recs.forEach(rec => {
        const row = newRowAsSent(sentRows, pairs, /** @type {NewRowRecord} */ (rec));
        // On the device under its local id, or already under the server's (a class read from the server since).
        const there = [rec.localId, row && row.id].some(id => !!id && rubricRowStillThere(onDevice, rec.kind, id));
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
/** @type {Record<string, any>[]} */
const _readBacksOwed = [];
/** @type {(() => void) | null} */
let _readBackUnsubscribe = null;

/**
 * For a record whose entry has left the outbox (_prunePendingCreates).
 * @param {NonNullable<Window['v2Queue']>} q
 * @param {Record<string, any>} rec
 * @returns {boolean} keep the record: its id will be read back
 */
export function _readBackOwed(q, rec) {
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
  /** @type {Record<string, Record<string, any>[]>} */
  const bySave = {};
  recs.forEach(rec => {
    if (!_pendingCreateFor(rec.kind, rec.localId)) return; // another tab's read got there first
    (bySave[rec.entryId] = bySave[rec.entryId] || []).push(rec);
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
