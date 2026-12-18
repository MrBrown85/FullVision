// @ts-check
/* Group work graded two ways, the writers a screen will call (docs/plans/graded-for-plan.md, rules 5 to 7): a row
   set to Each Student or back to The Group, and a member taken apart on one row or put back, each with a read-only
   answer saying what it would move, so the screen can ask first. Last, the two keys and ids made offline. The rules
   for the copy itself, and the two keys' reading and saving, are in shared/data-group-rows.js, loaded just before. */

/* What `sid` holds on row `rowId` of `a` (level, + or −, comments, the row's ticks), or '' for nothing. */
import {
  _groupBareEntry,
  _groupCheckRow,
  _groupRowApartOf,
  _groupRowList,
  _groupRowsFromConfig,
  groupRowIds,
  isApartOnRow,
  isRowForEachStudent,
} from './data-group-rows.ts';

export function _groupRowValue(cid: string, a: FvAssessment, sid: string, rowId: string): string {
  var e = (getScores(cid)[sid] || []).find(function (x: FvScoreEntry) {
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
export function _groupRowTarget(
  cid: string,
  aid: string,
  rowId: string,
): { assessments: FvAssessment[]; a: FvAssessment } | null {
  var assessments = getAssessments(cid);
  var a = assessments.find(function (x: FvAssessment) {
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
export function backToGroupRowMoves(cid: string, aid: string, rowId: string) {
  var at = _groupRowTarget(cid, aid, rowId);
  return at ? groupRowMovesOn(cid, at.a, rowId) : null;
}
/* The same answer for piece `a` as given, saved or not: the assessment form asks it of the piece as Save will write
   it (its new groups), so the question and the write use the same groups. */
export function groupRowMovesOn(cid: string, a: FvAssessment | null | undefined, rowId: string) {
  if (!a || !isRowForEachStudent(cid, a, rowId)) return null;
  var aid = a.id;
  var moves: { takes: { sid: string; from: string }[]; apart: string[] } = { takes: [], apart: [] };
  ((a.collaboration === 'pair' ? a.pairs : a.groups) || []).forEach(function (members: string[]) {
    var linked = (members || []).filter(function (m: string) {
      return !isGradedSeparately(a, m) && _onRoster(cid, m);
    });
    var values: Record<string, string> = {};
    linked.forEach(function (m) {
      values[m] = _groupRowValue(cid, a, m, rowId);
    });
    var holders = linked.filter(function (m: string) {
      return !!values[m];
    });
    var same = holders.every(function (m: string) {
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
export function setRowForEachStudent(cid: string, aid: string, rowId: string, on: boolean): boolean {
  var at = _groupRowTarget(cid, aid, rowId);
  if (!at || isRowForEachStudent(cid, at.a, rowId) === !!on) return false;
  var a = at.a;
  var moves = on ? null : backToGroupRowMoves(cid, aid, rowId);
  var each = _groupRowList(a.eachStudent).filter(function (id) {
    return id !== rowId;
  });
  if (on) each.push(rowId);
  var apart: Record<string, string[]> = {};
  Object.keys(_groupRowApartOf(a)).forEach(function (sid) {
    apart[sid] = _groupRowList((a.apart as Record<string, string[]>)[sid]).filter(function (id) {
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
export function backToGroupOnRowSource(cid: string, aid: string, sid: string, rowId: string): string | null {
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
export function setApartOnRow(cid: string, aid: string, sid: string, rowId: string, on: boolean): boolean {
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
export function _copyGroupRowTo(cid: string, aid: string, from: string, to: string, rowId: string) {
  var a = _assessmentById(cid, aid);
  var rowEntryOf = function (sid: string) {
    return (getScores(cid)[sid] || []).find(function (e: FvScoreEntry) {
      return e && e.assessmentId === aid && e.tagId === rowId;
    });
  };
  var src = rowEntryOf(from);
  _groupWriteDepth++;
  try {
    var had = rowEntryOf(to);
    ['critNote', 'critBeyond'].forEach(function (field: string) {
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
      .filter(function (e: FvScoreEntry) {
        return !(e && e.assessmentId === aid && e.tagId === rowId);
      })
      .concat(copy ? [copy] : own ? [_groupBareEntry(cid, a, to, rowId, { score: 0, critOwn: own })] : []);
    saveScores(cid, scores);
    var rowTicksOf = function (sid: string) {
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
export function withEachStudentRows(srcCid: string, a: FvAssessment, dstCid: string, copy: FvAssessment) {
  var each = _groupRowList(a && a.eachStudent);
  var from = groupRowIds(srcCid, a);
  var to = groupRowIds(dstCid, copy);
  if (!each.length || !from || !to) return copy;
  var name = function (cid: string, x: FvAssessment, id: string) {
    var info = scoreKeyInfo(cid, x, id);
    return info
      ? String(info.label || '')
          .trim()
          .toLowerCase()
      : '';
  };
  var mapped: string[] = [];
  each.forEach(function (id) {
    var i = from!.indexOf(id);
    if (i < 0) return;
    var hit = to!.find(function (t: string) {
      return !!name(srcCid, a, id) && name(dstCid, copy, t) === name(srcCid, a, id);
    });
    if (!hit && from!.length === to!.length) hit = to![i];
    if (hit && mapped.indexOf(hit) < 0) mapped.push(hit);
  });
  if (mapped.length) copy.eachStudent = mapped;
  return copy;
}

/* ── Ids made offline ───────────────────────────────────────── */

/* The students a pair or group piece names, by the same keys on the piece and in save_collab's config: the pair and
   group lists, Graded Separately, the excluded list, and the keys of groupGradeAside and apart. each('student', id)
   gives the id to keep. Returns `obj` itself when no id changed, else a copy; members keep their order, so a group's
   grade is drawn from the same member. Row ids (eachStudent, apart's rows) are not walked: _groupRowsSendable leaves a
   local one out and _rekeyGroupRows sends it once it lands. shared/data.js walks a save_collab with this
   (_mapIdParams), so a save naming a student whose create is still waiting waits on it in the outbox and is re-keyed
   there when it lands, and _rekeyGroupRows re-keys the piece the same way. */
export function _collabStudentIds<T>(obj: T, each: (kind: string, id: string) => unknown): T {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  var changed = false;
  var one = function (v: string) {
    var out = each('student', v) as string;
    if (out !== v) changed = true;
    return out;
  };
  var list = function (l: unknown) {
    return Array.isArray(l) ? l.map(one) : l;
  };
  // A key that becomes one already there keeps the one already there.
  var keyed = function (o: unknown) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
    var out: Record<string, unknown> = {};
    Object.keys(o).forEach(function (sid) {
      var to = one(sid);
      out[to] =
        to !== sid && (o as Record<string, unknown>)[to] !== undefined
          ? (o as Record<string, unknown>)[to]
          : (o as Record<string, unknown>)[sid];
    });
    return out;
  };
  var next: Record<string, unknown> = Object.assign({}, obj as Record<string, unknown>);
  ['pairs', 'groups'].forEach(function (k) {
    if (Array.isArray((obj as Record<string, unknown>)[k]))
      next[k] = ((obj as Record<string, unknown>)[k] as unknown[]).map(list);
  });
  ['excludedStudents', 'gradedSeparately'].forEach(function (k) {
    if (Array.isArray((obj as Record<string, unknown>)[k])) next[k] = list((obj as Record<string, unknown>)[k]);
  });
  ['groupGradeAside', 'apart'].forEach(function (k) {
    if ((obj as Record<string, unknown>)[k]) next[k] = keyed((obj as Record<string, unknown>)[k]);
  });
  return changed ? (next as T) : obj;
}

/* The students inside an RPC's jsonb, for shared/data.js's id walk (_mapIdParams): save_collab's p_config, and
   change_groups' p_groups (a list of member lists, Change Groups). Any other param is given back as it is. */
export function _collabParamIds(
  endpoint: string,
  name: string,
  value: unknown,
  each: (kind: string, id: string) => unknown,
) {
  if (endpoint === 'save_collab' && name === 'p_config') return _collabStudentIds(value, each);
  if (endpoint !== 'change_groups' || name !== 'p_groups' || !Array.isArray(value)) return value;
  return _collabStudentIds({ groups: value }, each).groups;
}

/* A student id a save may carry: the server's, one whose create is waiting (the save waits on it), or one this page
   already knows the swap for. A student whose create failed for good is none of these. */
export function _sendableStudent(sid: string) {
  return typeof sid !== 'string' || _isSendableId(sid) || _resolveKnownId('student', sid) !== sid;
}

/* `config` as save_collab may carry it. A student who is neither the server's nor waiting (their create failed for
   good) is left out of every list and key, the others keeping their order; this device keeps its own copy, and the
   failure shows on the sync dot. A row id in the two keys that is not the server's yet (a criterion or competency made
   offline) is left out, and sent by the save after it lands (_rekeyGroupRows). */
export function _groupRowsSendable(config: import('../types/strict/L3-25').CollabConfig | null | undefined) {
  if (!config) return config;
  var out = Object.assign({}, config);
  var members = function (l: unknown) {
    return Array.isArray(l) ? l.filter(_sendableStudent) : l;
  };
  ['pairs', 'groups'].forEach(function (k) {
    if (Array.isArray((config as Loose<B20CollabConfig>)[k]))
      (out as Loose<B20CollabConfig>)[k] = ((config as Loose<B20CollabConfig>)[k] as string[][]).map(members);
  });
  ['excludedStudents', 'gradedSeparately'].forEach(function (k) {
    if (Array.isArray((config as Loose<B20CollabConfig>)[k]))
      (out as Loose<B20CollabConfig>)[k] = members((config as Loose<B20CollabConfig>)[k]);
  });
  if (config.groupGradeAside && typeof config.groupGradeAside === 'object') {
    var aside: GroupGradeAside = {};
    Object.keys(config.groupGradeAside).forEach(function (sid) {
      if (_sendableStudent(sid)) aside[sid] = (config.groupGradeAside as GroupGradeAside)[sid]; // checked above
    });
    if (Object.keys(aside).length) out.groupGradeAside = aside;
    else delete out.groupGradeAside;
  }
  delete out.eachStudent;
  delete out.apart;
  var each = _groupRowList(config.eachStudent).filter(_isUuid);
  if (each.length) out.eachStudent = each;
  var apart: Record<string, string[]> = {};
  Object.keys(_groupRowApartOf(config)).forEach(function (sid) {
    var rows = _groupRowList((config.apart as Record<string, unknown>)[sid]) // _groupRowApartOf lists only keys it has
      .filter(_isUuid);
    if (_sendableStudent(sid) && rows.length) apart[sid] = rows;
  });
  if (Object.keys(apart).length) out.apart = apart;
  return out;
}

/* A record made offline has landed (_rekey). A student: every piece naming them takes the server's id in the cache and
   the server baseline together (_rekeyField), and nothing is sent; a save_collab still waiting was re-keyed in the
   outbox, and one already sent waited for the id. A criterion or competency: a piece naming its local id in the two
   keys takes the server's id and is saved, so save_collab sends it; a piece with neither key is not saved. A re-key
   from another tab saves nothing (that tab sent it and wrote the shared copy): this tab's memory and baseline take the
   swap only, as for a student. */
export function _rekeyGroupRows(cid: string, kind: string, localId: string, serverId: string) {
  var swap = function (v: string) {
    return v === localId ? serverId : v;
  };
  if (kind === 'student') {
    _rekeyField('assessments', cid, function (rows: FvAssessment[]) {
      var hit = false;
      (Array.isArray(rows) ? rows : []).forEach(function (a) {
        var next = _collabStudentIds(a, (_k, v) => swap(v));
        if (next !== a) hit = !!Object.assign(a, next);
      });
      return hit;
    });
    return;
  }
  if (kind !== 'criterion' && kind !== 'tag') return;
  var rowsSwapped = function (list: Loose<FvAssessment>[]) {
    var hit = false;
    (Array.isArray(list) ? list : []).forEach(function (a) {
      if (!a || !(a.eachStudent || a.apart)) return;
      var before = JSON.stringify([a.eachStudent, a.apart]);
      if (a.eachStudent) a.eachStudent = _groupRowList(a.eachStudent).map(swap);
      var given = _groupRowApartOf(a);
      var apart: Record<string, string[]> = {};
      Object.keys(given).forEach(function (sid) {
        apart[sid] = (apart[sid] || []).concat(_groupRowList(given[sid]).map(swap));
      });
      if (a.apart) a.apart = apart;
      if (JSON.stringify([a.eachStudent, a.apart]) !== before) hit = true;
    });
    return hit;
  };
  if (_applyingRemoteRekey) return void _rekeyField('assessments', cid, rowsSwapped as (v: FvAssessment[]) => boolean);
  var list = _cloneValue(getAssessments(cid) || []);
  if (rowsSwapped(list)) saveAssessments(cid, list);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _groupRowValue,
  backToGroupRowMoves,
  groupRowMovesOn,
  setRowForEachStudent,
  backToGroupOnRowSource,
  setApartOnRow,
  _copyGroupRowTo,
  withEachStudentRows,
  _collabStudentIds,
  _collabParamIds,
  _groupRowsSendable,
  _rekeyGroupRows,
});
