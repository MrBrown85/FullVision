// @ts-check
/* data-rekey.ts — _rekey: one id changed everywhere at once.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _isUuid } from './data-utilities.ts';
import { bumpGradeData } from './grade-version.ts';
import { _rekeyGradeReturns } from './data-server-rows.ts';
import { _rekeyResource } from './data-resources.ts';
import { _broadcastRekey } from './data-other-tabs.ts';
import { _LEARNING_MAP_KINDS } from './data-id-kinds.ts';
import { _rewriteQueuedIds } from './data-pending-ids.ts';
import {
  _rekeyAssessmentReference,
  _rekeyAssessmentRefs,
  _rekeyField,
  _rekeyInnerKeys,
  _rekeyRowId,
  _rekeyScoreEntries,
  _rekeyStudentRefs,
} from './data-rekey-rows.ts';
import type { RekeyExtra } from './data-other-tabs.ts';

/* The one re-key. Rewrites every local copy that names the row, the queued
   writes that were waiting on it, and tells pages holding the old id. */
export function _rekey(cid: string, kind: string, localId: string, serverId: string, extra?: RekeyExtra | null) {
  if (!cid || !kind || !localId || !serverId || localId === serverId) return;
  extra = extra || {};
  if (_LEARNING_MAP_KINDS[kind]) {
    if (!_learningMapIdRemap[cid]) _learningMapIdRemap[cid] = { subject: {}, group: {}, section: {}, tag: {} };
    _learningMapIdRemap[cid][kind][localId] = serverId;
  } else {
    (_idRekeys[cid] = _idRekeys[cid] || {})[localId] = serverId;
  }

  if (kind === 'student') {
    var patch: Record<string, unknown> = { rosterPosition: extra.rosterPosition };
    if (_isUuid(extra.personId)) patch.personId = extra.personId;
    if (patch.rosterPosition === undefined) delete patch.rosterPosition;
    _rekeyField('students', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId, patch);
    });
    _rekeyField('withdrawn', cid, function (list) {
      return _rekeyRowId(
        (Array.isArray(list) ? list : []).map(function (w) {
          return w && w.student;
        }),
        localId,
        serverId,
        _isUuid(patch.personId) ? { personId: patch.personId } : null,
      );
    });
    _rekeyStudentRefs(cid, localId, serverId);
  } else if (kind === 'assessment') {
    _rekeyField('assessments', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentRefs(cid, localId, serverId);
  } else if (_LEARNING_MAP_KINDS[kind]) {
    _rekeyField('learningMaps', cid, function (map) {
      return _patchLearningMapEntityId(map, kind, localId, serverId);
    });
    delete _allTagsCache[cid];
    delete _tagToSectionCache[cid];
    if (kind === 'section') {
      ['goals', 'goalDates', 'reflections', 'overrides'].forEach(function (field) {
        _rekeyField(field, cid, function (obj: Record<string, unknown>) {
          return _rekeyInnerKeys(obj, localId, serverId);
        });
      });
    }
    if (kind === 'tag') {
      _rekeyField('scores', cid, function (scores: Record<string, FvScoreEntry[]>) {
        return _rekeyScoreEntries(scores, 'tagId', localId, serverId);
      });
      var rubricLinksMoved = false;
      _rekeyField('rubrics', cid, function (rubrics) {
        var changed = false;
        (rubrics || []).forEach(function (r) {
          // The whole rubric's competencies, then each criterion's.
          if (r && Array.isArray(r.tagIds) && r.tagIds.indexOf(localId) >= 0) {
            r.tagIds = r.tagIds.map(function (id: string) {
              return id === localId ? serverId : id;
            });
            changed = true;
          }
          ((r && r.criteria) || []).forEach(function (c: FvCriterion) {
            if (c && Array.isArray(c.tagIds) && c.tagIds.indexOf(localId) >= 0) {
              c.tagIds = c.tagIds.map(function (id: string) {
                return id === localId ? serverId : id;
              });
              changed = true;
            }
          });
        });
        if (changed) rubricLinksMoved = true;
        return changed;
      });
      // upsert_rubric drops a competency link whose id is still local, so a
      // rubric saved before its competencies landed (a duplicated class, or
      // a rubric built right after adding competencies) reached the server
      // without them. Send the rubric again now the link has an id.
      if (rubricLinksMoved && !(extra && extra.remote)) _resendRubricLinks(cid);
      _rekeyAssessmentReference(cid, 'tag', localId, serverId);
      _rekeyField('observations', cid, function (obs: Record<string, FvObservation[]>) {
        var changed = false;
        Object.keys(obs || {}).forEach(function (sid) {
          (Array.isArray(obs[sid]) ? obs[sid] : []).forEach(function (o) {
            if (o && o.competencyId === localId) {
              o.competencyId = serverId;
              changed = true;
            }
          });
        });
        return changed;
      });
    }
  } else if (kind === 'rubric') {
    _rekeyField('rubrics', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'rubric', localId, serverId);
  } else if (kind === 'criterion') {
    _rekeyField('rubrics', cid, function (rubrics) {
      var changed = false;
      (rubrics || []).forEach(function (r) {
        if (_rekeyRowId(r && r.criteria, localId, serverId)) changed = true;
      });
      return changed;
    });
    _rekeyField('scores', cid, function (scores: Record<string, FvScoreEntry[]>) {
      return _rekeyScoreEntries(scores, 'tagId', localId, serverId);
    });
  } else if (kind === 'check') {
    // An Advanced Rubric checkbox: in its criterion's list and in the ticks.
    _rekeyField('rubrics', cid, function (rubrics) {
      var changed = false;
      (rubrics || []).forEach(function (r) {
        (r && r.criteria ? r.criteria : []).forEach(function (c) {
          if (_rekeyRowId(c && c.checks, localId, serverId)) changed = true;
        });
      });
      return changed;
    });
    _rekeyField('rubricChecks', cid, function (checks) {
      var changed = false;
      Object.keys(checks || {}).forEach(function (key) {
        var list = checks[key];
        if (!Array.isArray(list)) return;
        var i = list.indexOf(localId);
        if (i < 0) return;
        if (list.indexOf(serverId) >= 0) list.splice(i, 1);
        else list[i] = serverId;
        changed = true;
      });
      return changed;
    });
  } else if (kind === 'module') {
    _rekeyField('modules', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'module', localId, serverId);
  } else if (kind === 'category') {
    _rekeyField('categories', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'category', localId, serverId);
  } else if (kind === 'observation') {
    _rekeyField('observations', cid, function (obs: Record<string, FvObservation[]>) {
      var changed = false;
      Object.keys(obs || {}).forEach(function (sid) {
        if (_rekeyRowId(obs[sid], localId, serverId)) changed = true;
        // A follow-up is an observation on the server, kept under its own.
        (obs[sid] || []).forEach(function (ob) {
          if (ob && _rekeyRowId(ob.followUps, localId, serverId)) changed = true;
        });
      });
      return changed;
    });
  } else if (kind === 'observationTemplate') {
    _rekeyField('observationTemplates', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
  } else if (kind === 'resource') {
    // A handout or link (Handouts and Links).
    _rekeyResource(cid, localId, serverId);
  }
  _rekeyGradeReturns(cid, localId, serverId);
  bumpGradeData();
  _rekeyGroupRows(cid, kind, localId, serverId); // pair and group pieces (shared/data-group-rows-set.js)
  _rewriteQueuedIds(kind, localId, serverId);
  if (!extra.remote) _broadcastRekey(cid, kind, localId, serverId, extra);

  // Pages hold the old id in their state and markup; swap it and render
  // again, but only when the old id is on screen, so typing isn't disturbed.
  if (typeof document === 'undefined') return;
  if (typeof document.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    document.dispatchEvent(
      new CustomEvent('fv:id-rekeyed', { detail: { cid: cid, kind: kind, from: localId, to: serverId } }),
    );
  }
  var esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(localId) : localId;
  if (document.querySelector('[data-aid="' + esc + '"], [data-sid="' + esc + '"]')) _invalidateAndRerender();
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _rekey,
});
