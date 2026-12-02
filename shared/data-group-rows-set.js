// @ts-check
/* Group work graded two ways, the writers a screen will call (docs/plans/graded-for-plan.md, rules 5 to 7): a row
   set to Each Student or back to The Group, and a member taken apart on one row or put back, each with a read-only
   answer saying what it would move, so the screen can ask first. Last, the two keys and ids made offline. The rules
   for the copy itself, and the two keys' reading and saving, are in shared/data-group-rows.js, loaded just before. */

/* What `sid` holds on row `rowId` of `a` (level, + or −, comments, the row's ticks), or '' for nothing. */
function _groupRowValue(cid, a, sid, rowId) {
  var e = (getScores(cid)[sid] || []).find(function (x) {
    return x && x.assessmentId === a.id && x.tagId === rowId;
  });
  var checks = getRubricCheckIds(cid, sid, a.id)
    .filter(function (id) {
      return _groupCheckRow(cid, a, id) === rowId;
    })
    .sort();
  var level = !!e && isScoreEntered(a, e);
  if (!level && !(e && (e.critNote || e.critBeyond)) && !checks.length) return '';
  return JSON.stringify([
    level ? e.score : null,
    level ? e.mod || 0 : 0,
    e ? e.critNote || '' : '',
    e ? e.critBeyond || '' : '',
    checks,
  ]);
}
/* The stored assessment `aid` and its rows, when `rowId` is one of them on pair or group work. */
function _groupRowTarget(cid, aid, rowId) {
  var assessments = getAssessments(cid);
  var a = assessments.find(function (x) {
    return x && x.id === aid;
  });
  if (!a || isDibelsScored(a) || (a.collaboration !== 'pair' && a.collaboration !== 'group')) return null;
  var rows = groupRowIds(cid, a);
  return rows && rows.indexOf(rowId) >= 0 ? { assessments: assessments, a: a } : null;
}

/* What setting row `rowId` back to The Group would do (rule 6), read only, for the screen to ask first: in each
   group, if the linked members holding a mark on the row all hold the same one, the members with nothing take it
   ({ sid, from } in `takes`; a Missing or Excused member takes nothing); if their marks differ, each member holding
   one goes apart on the row (`apart`). Nothing is written over. Null when the row is not Each Student. */
function backToGroupRowMoves(cid, aid, rowId) {
  var at = _groupRowTarget(cid, aid, rowId);
  return at ? groupRowMovesOn(cid, at.a, rowId) : null;
}
/* The same answer for piece `a` as given, saved or not: the assessment form asks it of the piece as Save will write
   it (its new groups), so the question and the write use the same groups. */
function groupRowMovesOn(cid, a, rowId) {
  if (!a || !isRowForEachStudent(cid, a, rowId)) return null;
  var aid = a.id;
  /** @type {{ takes: { sid: string, from: string }[], apart: string[] }} */
  var moves = { takes: [], apart: [] };
  ((a.collaboration === 'pair' ? a.pairs : a.groups) || []).forEach(function (members) {
    var linked = (members || []).filter(function (m) {
      return !isGradedSeparately(a, m) && _onRoster(cid, m);
    });
    var values = {};
    linked.forEach(function (m) {
      values[m] = _groupRowValue(cid, a, m, rowId);
    });
    var holders = linked.filter(function (m) {
      return !!values[m];
    });
    var same = holders.every(function (m) {
      return values[m] === values[holders[0]];
    });
    if (!same) {
      moves.apart = moves.apart.concat(holders);
      return;
    }
    if (!holders.length) return;
    linked.forEach(function (m) {
      if (!values[m] && !isGroupWithheld(cid, m, aid)) moves.takes.push({ sid: m, from: holders[0] });
    });
  });
  return moves;
}
/* Grade row `rowId` for Each Student (on) or for The Group (off). On changes no score and drops the row from every
   member's apart list (rule 5). Off does what backToGroupRowMoves says (rule 6). False when nothing changed. */
function setRowForEachStudent(cid, aid, rowId, on) {
  var at = _groupRowTarget(cid, aid, rowId);
  if (!at || isRowForEachStudent(cid, at.a, rowId) === !!on) return false;
  var a = at.a;
  var moves = on ? null : backToGroupRowMoves(cid, aid, rowId);
  var each = _groupRowList(a.eachStudent).filter(function (id) {
    return id !== rowId;
  });
  if (on) each.push(rowId);
  /** @type {Record<string, string[]>} */
  var apart = {};
  Object.keys(_groupRowApartOf(a)).forEach(function (sid) {
    apart[sid] = _groupRowList(a.apart[sid]).filter(function (id) {
      return id !== rowId;
    });
  });
  (moves ? moves.apart : []).forEach(function (sid) {
    apart[sid] = (apart[sid] || []).concat(rowId);
  });
  _groupRowsFromConfig(a, { eachStudent: each, apart: apart });
  saveAssessments(cid, at.assessments);
  (moves ? moves.takes : []).forEach(function (t) {
    _copyGroupRowTo(cid, aid, t.from, t.sid, rowId);
  });
  return true;
}

/* The member whose mark on row `rowId` putting `sid` back with the group would give them (rule 7), read only, for
   the screen to ask first: a linked member not apart on the row, not Missing or Excused, holding a mark on it. Null
   when nothing would be copied (none holds one, `sid` is Missing or Excused, or is not apart on the row). */
function backToGroupOnRowSource(cid, aid, sid, rowId) {
  var a = _assessmentById(cid, aid);
  if (!a || !isApartOnRow(cid, a, sid, rowId) || isGroupWithheld(cid, sid, aid)) return null;
  return (
    _linkedGroupPeers(cid, a, sid).find(function (m) {
      return !isApartOnRow(cid, a, m, rowId) && !isGroupWithheld(cid, m, aid) && !!_groupRowValue(cid, a, m, rowId);
    }) || null
  );
}
/* Take `sid` apart on row `rowId` (on: no score changes) or put them back (off: they take the group's mark on the
   row from backToGroupOnRowSource, or keep theirs when there is none). Only a linked member, on a row of the
   group's. False when nothing changed. */
function setApartOnRow(cid, aid, sid, rowId, on) {
  var at = _groupRowTarget(cid, aid, rowId);
  if (!at || !isLinkedGroupMember(cid, aid, sid) || isRowForEachStudent(cid, at.a, rowId)) return false;
  if (isApartOnRow(cid, at.a, sid, rowId) === !!on) return false;
  var from = on ? null : backToGroupOnRowSource(cid, aid, sid, rowId);
  var apart = Object.assign({}, _groupRowApartOf(at.a));
  var mine = _groupRowList(apart[sid]).filter(function (id) {
    return id !== rowId;
  });
  if (on) mine.push(rowId);
  apart[sid] = mine;
  _groupRowsFromConfig(at.a, { eachStudent: at.a.eachStudent, apart: apart });
  saveAssessments(cid, at.assessments);
  if (from) _copyGroupRowTo(cid, aid, from, sid, rowId);
  return true;
}

/* `to` takes `from`'s mark on row `rowId` alone: level, + or −, comments and the row's ticks. `to`'s overall
   comment, Note for the Report and line of their own stay. */
function _copyGroupRowTo(cid, aid, from, to, rowId) {
  var a = _assessmentById(cid, aid);
  var rowEntryOf = function (sid) {
    return (getScores(cid)[sid] || []).find(function (e) {
      return e && e.assessmentId === aid && e.tagId === rowId;
    });
  };
  var src = rowEntryOf(from);
  _groupWriteDepth++;
  try {
    var had = rowEntryOf(to);
    ['critNote', 'critBeyond'].forEach(function (field) {
      if (!had || !had[field] || (src && src[field])) return;
      if (_rubricCriterionById(cid, a, rowId)) _saveRubricCriterionNote(cid, to, aid, rowId, '', field);
      else if (field === 'critNote') saveTagComment(cid, to, aid, rowId, '');
    });
    var scores = getScores(cid);
    var own = (rowEntryOf(to) || {}).critOwn;
    var copy = src
      ? Object.assign(_cloneValue(src), { id: to + ':' + aid + ':' + rowId, note: getScoreComment(cid, to, aid) })
      : null;
    if (copy && getScoreReportNote(cid, to, aid)) copy.reportNote = getScoreReportNote(cid, to, aid);
    else if (copy) delete copy.reportNote;
    if (copy && own) copy.critOwn = own;
    else if (copy) delete copy.critOwn;
    _scoresApart['gb-scores-' + cid] = true;
    scores[to] = (scores[to] || [])
      .filter(function (e) {
        return !(e && e.assessmentId === aid && e.tagId === rowId);
      })
      .concat(copy ? [copy] : own ? [_groupBareEntry(cid, a, to, rowId, { score: 0, critOwn: own })] : []);
    saveScores(cid, scores);
    var rowTicksOf = function (sid) {
      return getRubricCheckIds(cid, sid, aid).filter(function (id) {
        return _groupCheckRow(cid, a, id) === rowId;
      });
    };
    var want = rowTicksOf(from);
    var mine = rowTicksOf(to);
    want.forEach(function (id) {
      if (mine.indexOf(id) < 0) setRubricCheck(cid, to, aid, id, true);
    });
    mine.forEach(function (id) {
      if (want.indexOf(id) < 0) setRubricCheck(cid, to, aid, id, false);
    });
  } finally {
    _groupWriteDepth--;
  }
  _broadcastChange(cid, 'scores');
}

/* Copy to Another Class: `copy` (in dstCid) takes the rows of `a` (in srcCid) that are graded for each student, each
   matched to a row of the copy by its name, else by its place when both have as many rows; a row with no match is
   left out. Who is apart never goes: it names this class's students. Returns `copy`. */
function withEachStudentRows(srcCid, a, dstCid, copy) {
  var each = _groupRowList(a && a.eachStudent);
  var from = groupRowIds(srcCid, a);
  var to = groupRowIds(dstCid, copy);
  if (!each.length || !from || !to) return copy;
  var name = function (cid, x, id) {
    var info = scoreKeyInfo(cid, x, id);
    return info
      ? String(info.label || '')
          .trim()
          .toLowerCase()
      : '';
  };
  var mapped = [];
  each.forEach(function (id) {
    var i = from.indexOf(id);
    if (i < 0) return;
    var hit = to.find(function (t) {
      return !!name(srcCid, a, id) && name(dstCid, copy, t) === name(srcCid, a, id);
    });
    if (!hit && from.length === to.length) hit = to[i];
    if (hit && mapped.indexOf(hit) < 0) mapped.push(hit);
  });
  if (mapped.length) copy.eachStudent = mapped;
  return copy;
}

/* ── Ids made offline ───────────────────────────────────────── */

/* `config` as save_collab may carry it: an id in the two keys that is not the server's yet (made offline, its create
   still waiting) is left out. The save after it lands sends it (_rekeyGroupRows). */
function _groupRowsSendable(config) {
  if (!config || !(config.eachStudent || config.apart)) return config;
  var out = Object.assign({}, config);
  delete out.eachStudent;
  delete out.apart;
  var each = _groupRowList(config.eachStudent).filter(_isUuid);
  if (each.length) out.eachStudent = each;
  /** @type {Record<string, string[]>} */
  var apart = {};
  Object.keys(_groupRowApartOf(config)).forEach(function (sid) {
    var rows = _groupRowList(config.apart[sid]).filter(_isUuid);
    if (_isUuid(sid) && rows.length) apart[sid] = rows;
  });
  if (Object.keys(apart).length) out.apart = apart;
  return out;
}

/* A criterion, competency or student made offline has landed (_rekey): a piece naming its local id in the two keys
   (a row id in eachStudent or apart, a student as a key of apart) takes the server's id and is saved, so save_collab
   sends it. Nothing else on a piece changes, and a piece with neither key is not saved. */
function _rekeyGroupRows(cid, kind, localId, serverId) {
  if (kind !== 'criterion' && kind !== 'tag' && kind !== 'student') return;
  var list = _cloneValue(getAssessments(cid) || []);
  var swap = function (/** @type {string} */ v) {
    return v === localId ? serverId : v;
  };
  var row = kind === 'student' ? (/** @type {string} */ v) => v : swap;
  var hit = false;
  list.forEach(function (/** @type {any} */ a) {
    if (!a || !(a.eachStudent || a.apart)) return;
    var before = JSON.stringify([a.eachStudent, a.apart]);
    if (a.eachStudent) a.eachStudent = _groupRowList(a.eachStudent).map(row);
    var given = _groupRowApartOf(a);
    /** @type {Record<string, string[]>} */
    var apart = {};
    Object.keys(given).forEach(function (sid) {
      var to = kind === 'student' ? swap(sid) : sid;
      apart[to] = (apart[to] || []).concat(_groupRowList(given[sid]).map(row));
    });
    if (a.apart) a.apart = apart;
    if (JSON.stringify([a.eachStudent, a.apart]) !== before) hit = true;
  });
  if (hit) saveAssessments(cid, list);
}
