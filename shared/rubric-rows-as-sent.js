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

/** @type {Record<string, Promise<void>>} */
const readingBack = {};

/**
 * Read back the new criteria and checkboxes one upsert_rubric made (`recs`, their pending-create records, each
 * with its rubric's server id), and re-key each to the row it became. A row the teacher removed before the read
 * is not looked for: the writes waiting on it (a score, a tick) are dropped with it, as its scores would be. One
 * the read cannot match for certain puts its waiting writes on the failed list, where the sync dot shows them.
 * A read that fails is tried again when the outbox next sends (shared/data-list-saves.js, _readBackOwed): the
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
 * What the save sent, as much as the match reads, kept on each record (fv-idmap-v1), so a read made after a
 * reload, or tried again, matches against it too.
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
    if (stored) stored.sent = kept;
    rec.sent = kept;
  });
  _writeIdmap(map);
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
        if (!there)
          drop(rec); // removed: its writes go with it
        else if (row && _isUuid(row.id)) {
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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { rubricRowsAsSent, newRowAsSent, rubricRowStillThere, _resolveRubricCriteria });
