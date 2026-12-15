// @ts-check
/* Rubrics: getRubrics and saveRubrics, the load and save to the server, Advanced Rubric checkboxes (moveRubricScores), printed rubrics,
   competency descriptors and deleteRubric. Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
/* ── Rubrics ───────────────────────────────────────────────── */
import { ClassCopies } from './class-copies.js';
import { _gradeAfter, _repointGradeReturns } from './data-server-rows.js';
import { _isUuid } from './data-utilities.js';
import { _listSaveIsLast, _listSaveSent, _rubricsAsSent, _runListSave } from './data-list-saves.js';
import { _registerRubricRows, _savedId } from './data-map-helpers.js';
import { _reportScoreWriteFailure } from './data-write-scores.js';
import { _rubricSaveRecord } from './rubric-rows-as-sent.js';

/**
 * @param {string} cid
 */
export function getRubrics(cid) {
  if (_cache.rubrics[cid] !== undefined) return _cache.rubrics[cid];
  try {
    return JSON.parse(/** @type {string} */ (ClassCopies.get('rubrics', cid))) || [];
  } catch (e) {
    console.warn('Rubrics parse fallback:', e);
    return [];
  }
}
/** @type {Record<string, Promise<any>>} */
export var _rubricSaveQueue = {};
/**
 * @param {FvRubric | null | undefined} rubric
 */
export function _rubricName(rubric) {
  return (rubric && (rubric.name || rubric.title)) || '';
}
/**
 * @param {FvRubric | null | undefined} rubric
 * @returns {any}
 */
export function _rubricCriteriaPayload(rubric) {
  // A rubric with level columns of its own (shared/rubric-scale.js) may
  // use slots 5 and 6 for descriptors and checkboxes.
  var six = _rubricScale(rubric).length > 0;
  var topLevel = six ? 6 : 4;
  return (rubric && rubric.criteria ? rubric.criteria : []).map(function (crit, idx) {
    var levels = crit && crit.levels ? crit.levels : {};
    var levelValues = crit && crit.levelValues ? crit.levelValues : {};
    /** @type {Record<string, any>} */
    var payload = {
      name: (crit && (crit.name || crit.label)) || '',
      level4Descriptor: levels[4] || levels['4'] || '',
      level3Descriptor: levels[3] || levels['3'] || '',
      level2Descriptor: levels[2] || levels['2'] || '',
      level1Descriptor: levels[1] || levels['1'] || '',
      weight: crit && crit.weight != null && !isNaN(Number(crit.weight)) ? Number(crit.weight) : 1,
      displayOrder: idx, // its place in the list: a moved or copied criterion keeps an old number (rubric-rows-as-sent.js)
      linkedTagIds: (crit && crit.tagIds ? crit.tagIds : []).filter(_isUuid), // as saved: server ids only
    };
    if (six) {
      payload.level6Descriptor = levels[6] || levels['6'] || '';
      payload.level5Descriptor = levels[5] || levels['5'] || '';
    }
    if (levelValues[4] != null || levelValues['4'] != null)
      payload.level4Value = Number(levelValues[4] != null ? levelValues[4] : levelValues['4']);
    if (levelValues[3] != null || levelValues['3'] != null)
      payload.level3Value = Number(levelValues[3] != null ? levelValues[3] : levelValues['3']);
    if (levelValues[2] != null || levelValues['2'] != null)
      payload.level2Value = Number(levelValues[2] != null ? levelValues[2] : levelValues['2']);
    if (levelValues[1] != null || levelValues['1'] != null)
      payload.level1Value = Number(levelValues[1] != null ? levelValues[1] : levelValues['1']);
    if (crit && _savedId('criterion', crit.id)) payload.id = crit.id;
    if (_commentBankOn()) payload.comments = _criterionCommentsOf(crit); // the comment bank (comment-bank-plan.md)
    payload.gradeIndividually = !!(crit && crit.gradeIndividually); // the rubric's default (2026120207)
    // Advanced Rubrics: the checkboxes in each level cell, ordered within
    // their level. A Standard rubric sends an empty list, which clears any
    // checkboxes it had.
    /** @type {Record<number, number>} */
    var perLevel = {};
    payload.checks = (crit && crit.checks ? crit.checks : [])
      .filter(function (check) {
        return check && Number(check.level) >= 1 && Number(check.level) <= topLevel;
      })
      .map(function (check) {
        var level = Number(check.level);
        var at = perLevel[level] || 0;
        perLevel[level] = at + 1;
        /** @type {Record<string, any>} */
        var row = { level: level, label: String(check.label == null ? '' : check.label), displayOrder: at };
        if (_savedId('check', check.id)) row.id = check.id;
        return row;
      });
    return payload;
  });
}
/* The Comment Bank is live for this build (shared/build-flags.js). */
export function _commentBankOn() {
  return typeof BuildFlags !== 'undefined' && BuildFlags.on('commentBank');
}
/* A criterion's banked comments as {level, text}, bad rows dropped. */
/**
 * @param {FvCriterion | null | undefined} crit
 * @returns {any}
 */
export function _criterionCommentsOf(crit) {
  return ((crit && crit.comments) || [])
    .filter(function (c) {
      return c && Number(c.level) >= 1 && typeof c.text === 'string' && c.text !== '';
    })
    .map(function (c) {
      return { level: Number(c.level), text: c.text };
    });
}
/* A rubric's overall comments, empty ones dropped. */
/**
 * @param {FvRubric | null | undefined} rubric
 */
export function _overallCommentsOf(rubric) {
  return ((rubric && rubric.overallComments) || []).filter(function (t) {
    return typeof t === 'string' && t !== '';
  });
}
/* A comments column from the server (jsonb) as the list the client keeps. */
/**
 * @param {unknown} value
 */
export function _commentsFromRow(value) {
  return Array.isArray(value)
    ? value
        .filter(function (c) {
          return c && Number(c.level) >= 1 && typeof c.text === 'string';
        })
        .map(function (c) {
          return { level: Number(c.level), text: c.text };
        })
    : [];
}
/* 'advanced' or 'single_point' when the rubric says so; anything else, a
   missing field included, is a Standard rubric. */
export var RUBRIC_STYLES = ['standard', 'advanced', 'single_point'];
/* A rubric's own level columns as saved: [] for the four FullVision
   levels (rubric.scale, migrations/2026111901_rubric_levels.sql). */
/**
 * @param {FvRubric | null | undefined} rubric
 * @returns {any}
 */
export function _rubricScale(rubric) {
  var s = rubric && !rubric.kind && Array.isArray(rubric.scale) ? rubric.scale : [];
  if (s.length < 2) return [];
  return s
    .map(function (c) {
      return { k: Number(c.k), name: String(c.name || ''), level: Number(c.level), mod: Number(c.mod) || 0 };
    })
    .sort(function (a, b) {
      return a.k - b.k;
    });
}
/**
 * @param {{ style?: any } | null | undefined} rubric
 */
export function rubricStyle(rubric) {
  return rubric && RUBRIC_STYLES.indexOf(/** @type {string} */ (rubric.style)) > 0 ? rubric.style : 'standard';
}
/**
 * @param {string} cid
 */
export async function _loadCanonicalRubrics(cid) {
  var sb = getSupabase();
  if (!sb || !_isUuid(cid) || typeof sb.from !== 'function') return [];
  if (_signInWait) await _signInWait; // not read before start-up's re-check has passed

  var rubricsQuery = sb
    .from('rubric')
    .select('id,name,created_at,copy_group,style,scale' + (_commentBankOn() ? ',overall_comments' : ''));
  if (typeof rubricsQuery.eq === 'function') rubricsQuery = rubricsQuery.eq('course_id', cid);
  var rubricsRes = await rubricsQuery;
  if (rubricsRes.error) throw rubricsRes.error;

  var rubricRows = (rubricsRes.data || []).slice().sort(function (a, b) {
    var aKey = a.created_at || a.id || '';
    var bKey = b.created_at || b.id || '';
    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
  });
  if (rubricRows.length === 0) return [];

  var rubricIds = rubricRows.map(function (r) {
    return r.id;
  });
  var criteriaQuery = sb
    .from('criterion')
    .select(
      'id,rubric_id,name,level_6_descriptor,level_5_descriptor,level_4_descriptor,level_3_descriptor,level_2_descriptor,level_1_descriptor,' +
        'level_4_value,level_3_value,level_2_value,level_1_value,weight,display_order,grade_individually' +
        (_commentBankOn() ? ',comments' : ''),
    );
  if (typeof criteriaQuery.in === 'function') criteriaQuery = criteriaQuery.in('rubric_id', rubricIds);
  var criteriaRes = await criteriaQuery;
  if (criteriaRes.error) throw criteriaRes.error;

  var criterionRows = (criteriaRes.data || []).slice().sort(function (a, b) {
    var ao = Number(a.display_order || 0);
    var bo = Number(b.display_order || 0);
    if (ao !== bo) return ao - bo;
    return (a.id || '') < (b.id || '') ? -1 : 1;
  });
  var criterionIds = criterionRows.map(function (c) {
    return c.id;
  });

  /** @type {Record<string, any>[]} */
  var criterionTagRows = [];
  /** @type {Record<string, any>[]} */
  var criterionCheckRows = [];
  if (criterionIds.length > 0) {
    var tagsQuery = sb.from('criterion_tag').select('criterion_id,tag_id');
    if (typeof tagsQuery.in === 'function') tagsQuery = tagsQuery.in('criterion_id', criterionIds);
    var tagsRes = await tagsQuery;
    if (tagsRes.error) throw tagsRes.error;
    criterionTagRows = tagsRes.data || [];

    var checksQuery = sb.from('criterion_check').select('id,criterion_id,level,label,display_order');
    if (typeof checksQuery.in === 'function') checksQuery = checksQuery.in('criterion_id', criterionIds);
    var checksRes = await checksQuery;
    if (checksRes.error) throw checksRes.error;
    criterionCheckRows = checksRes.data || [];
  }

  // Competencies the whole rubric scores.
  var rubricTagQuery = sb.from('rubric_tag').select('rubric_id,tag_id');
  if (typeof rubricTagQuery.in === 'function') rubricTagQuery = rubricTagQuery.in('rubric_id', rubricIds);
  var rubricTagRes = await rubricTagQuery;
  if (rubricTagRes.error) throw rubricTagRes.error;

  return _canonicalRubricRowsToCache(
    rubricRows,
    criterionRows,
    criterionTagRows,
    criterionCheckRows,
    rubricTagRes.data || [],
  );
}

/* rubric, criterion, criterion_tag, criterion_check and rubric_tag rows →
   the client's rubric list. Used by the table reads above and by
   get_class_bundle. A rubric row without `style` (a bundle from before
   Advanced Rubrics) is Standard. rubric_tag rows are the competencies the
   whole rubric scores (`tagIds`); a bundle from before them has none. */
/**
 * @param {Record<string, any>[]} rubricRows
 * @param {Record<string, any>[]} criterionRows
 * @param {Record<string, any>[]} criterionTagRows
 * @param {Record<string, any>[]} criterionCheckRows
 * @param {Record<string, any>[]} rubricTagRows
 * @returns {any}
 */
export function _canonicalRubricRowsToCache(
  rubricRows,
  criterionRows,
  criterionTagRows,
  criterionCheckRows,
  rubricTagRows,
) {
  rubricRows = (rubricRows || []).slice().sort(function (a, b) {
    var aKey = a.created_at || a.id || '';
    var bKey = b.created_at || b.id || '';
    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
  });
  criterionRows = (criterionRows || []).slice().sort(function (a, b) {
    var ao = Number(a.display_order || 0);
    var bo = Number(b.display_order || 0);
    if (ao !== bo) return ao - bo;
    return (a.id || '') < (b.id || '') ? -1 : 1;
  });
  criterionTagRows = criterionTagRows || [];
  /** @type {Record<string, string[]>} */
  var tagsByCriterion = {};
  criterionTagRows.forEach(function (row) {
    if (!row || !row.criterion_id || !row.tag_id) return;
    if (!tagsByCriterion[row.criterion_id]) tagsByCriterion[row.criterion_id] = [];
    tagsByCriterion[row.criterion_id].push(row.tag_id);
  });
  // Checkboxes in display order within their level, then by id.
  /** @type {Record<string, FvRubricCheck[]>} */
  var checksByCriterion = {};
  (criterionCheckRows || [])
    .slice()
    .sort(function (a, b) {
      var ao = Number(a.display_order || 0);
      var bo = Number(b.display_order || 0);
      if (ao !== bo) return ao - bo;
      return (a.id || '') < (b.id || '') ? -1 : 1;
    })
    .forEach(function (row) {
      if (!row || !row.criterion_id || !row.id) return;
      if (!checksByCriterion[row.criterion_id]) checksByCriterion[row.criterion_id] = [];
      checksByCriterion[row.criterion_id].push({
        id: row.id,
        level: Number(row.level),
        label: row.label || '',
        displayOrder: Number(row.display_order || 0),
      });
    });

  /** @type {Record<string, string[]>} */
  var tagsByRubric = {};
  (rubricTagRows || []).forEach(function (row) {
    if (!row || !row.rubric_id || !row.tag_id) return;
    if (!tagsByRubric[row.rubric_id]) tagsByRubric[row.rubric_id] = [];
    tagsByRubric[row.rubric_id].push(row.tag_id);
  });

  /** @type {Record<string, FvCriterion[]>} */
  var criteriaByRubric = {};
  criterionRows.forEach(function (row) {
    if (!row || !row.rubric_id) return;
    /** @type {Record<string, number>} */
    var levelValues = {};
    var level4Value = Number(row.level_4_value);
    var level3Value = Number(row.level_3_value);
    var level2Value = Number(row.level_2_value);
    var level1Value = Number(row.level_1_value);
    if (!isNaN(level4Value) && level4Value !== 4) levelValues[4] = level4Value;
    if (!isNaN(level3Value) && level3Value !== 3) levelValues[3] = level3Value;
    if (!isNaN(level2Value) && level2Value !== 2) levelValues[2] = level2Value;
    if (!isNaN(level1Value) && level1Value !== 1) levelValues[1] = level1Value;
    if (!criteriaByRubric[row.rubric_id]) criteriaByRubric[row.rubric_id] = [];
    criteriaByRubric[row.rubric_id].push({
      id: row.id,
      name: row.name || '',
      label: row.name || '',
      tagIds: (tagsByCriterion[row.id] || []).slice(),
      levels: {
        6: row.level_6_descriptor || '',
        5: row.level_5_descriptor || '',
        4: row.level_4_descriptor || '',
        3: row.level_3_descriptor || '',
        2: row.level_2_descriptor || '',
        1: row.level_1_descriptor || '',
      },
      weight: row.weight != null && !isNaN(Number(row.weight)) ? Number(row.weight) : 1,
      displayOrder: Number(row.display_order || 0),
      levelValues: Object.keys(levelValues).length ? levelValues : null,
      checks: checksByCriterion[row.id] || [],
      comments: _commentsFromRow(row.comments),
      gradeIndividually: row.grade_individually === true || undefined, // the rubric's default (G6), only when ticked
    });
  });

  return rubricRows.map(function (row) {
    /** @type {FvRubric} */
    var rubric = {
      id: row.id,
      name: row.name || '',
      title: row.name || '',
      style: rubricStyle(row),
      tagIds: (tagsByRubric[row.id] || []).slice(),
      criteria: criteriaByRubric[row.id] || [],
      overallComments: Array.isArray(row.overall_comments)
        ? row.overall_comments.filter(function (t) {
            return typeof t === 'string';
          })
        : [],
    };
    if (row.copy_group) rubric.copyGroup = row.copy_group;
    if (Array.isArray(row.scale) && row.scale.length >= 2) rubric.scale = row.scale;
    return rubric;
  });
}

/**
 * @param {FvRubric[] | null | undefined} localArr
 * @param {FvRubric[] | null | undefined} canonicalArr
 * @param {Record<string, string> | null | undefined} idMap
 */
export function _reconcileCanonicalRubrics(localArr, canonicalArr, idMap) {
  localArr = localArr || [];
  canonicalArr = canonicalArr || [];
  idMap = idMap || {};
  /** @type {Record<string, FvRubric>} */
  var canonicalById = {};
  canonicalArr.forEach(function (rubric) {
    if (rubric && rubric.id) canonicalById[rubric.id] = rubric;
  });
  /** @type {Record<string, boolean>} */
  var used = {};
  /** @type {FvRubric[]} */
  var merged = [];

  localArr.forEach(function (rubric) {
    if (!rubric) return;
    var canonicalId = idMap[/** @type {string} */ (rubric.id)] || (_isUuid(rubric.id) ? rubric.id : null);
    var canonical = canonicalId ? canonicalById[canonicalId] : null;
    if (!canonical) {
      var matches = canonicalArr.filter(function (candidate) {
        return (
          candidate &&
          !used[candidate.id] &&
          _rubricName(candidate) === _rubricName(rubric) &&
          (candidate.criteria || []).length === (rubric.criteria || []).length
        );
      });
      if (matches.length === 1) canonical = matches[0];
    }
    if (canonical) {
      used[canonical.id] = true;
      merged.push(canonical);
    } else {
      merged.push(rubric);
    }
  });

  canonicalArr.forEach(function (rubric) {
    if (rubric && !used[rubric.id]) merged.push(rubric);
  });
  return merged;
}
/* The fields a rubric is saved with; equal signatures need no write. */
/**
 * @param {FvRubric | null | undefined} rubric
 */
export function _rubricSignature(rubric) {
  return JSON.stringify([
    _rubricName(rubric),
    _rubricCriteriaPayload(rubric),
    (rubric && rubric.copyGroup) || null,
    rubricStyle(rubric),
    _rubricWholeTagIds(rubric),
    _rubricScale(rubric),
    _commentBankOn() ? _overallCommentsOf(rubric) : null,
  ]);
}
/* The competencies a whole rubric scores, as saved: server ids only. */
/**
 * @param {FvRubric | null | undefined} rubric
 */
export function _rubricWholeTagIds(rubric) {
  return ((rubric && rubric.tagIds) || []).filter(_isUuid);
}
/* What the teacher typed, ids left out: a save in progress re-keys ids. */
/**
 * @param {FvRubric[] | null | undefined} rubrics
 */
export function _rubricsContentSignature(rubrics) {
  return JSON.stringify(
    (rubrics || []).map(function (rubric) {
      /** @type {any[]} */
      var parts = [
        _rubricName(rubric),
        _rubricCriteriaPayload(rubric).map(function (/** @type {Record<string, any>} */ c) {
          var copy = Object.assign({}, c);
          delete copy.id;
          return copy;
        }),
      ];
      if (_commentBankOn()) parts.push(_overallCommentsOf(rubric));
      return parts;
    }),
  );
}

/**
 * @param {string} cid
 * @param {FvRubric[] | null | undefined} prev
 * @param {FvRubric[] | null | undefined} arr
 */
export function _persistRubricsToCanonical(cid, prev, arr) {
  // Every write is in the outbox before this returns (shared/data-list-saves.js).
  var next = _runListSave(_rubricSaveQueue, cid, async function () {
    var target = Array.isArray(arr) ? arr : [];
    // Against a confirmed baseline only changed rubrics are sent; without
    // one, every rubric is sent as before.
    var hasBaseline = _hasServerState('rubrics', cid);
    var previous = _serverStateOr('rubrics', cid, Array.isArray(prev) ? prev : []) || [];
    const before = hasBaseline ? _cloneValue(previous) : undefined;
    /** @type {Record<string, string>} */
    var sentById = {};
    previous.forEach(function (/** @type {FvRubric} */ r) {
      if (r && _savedId('rubric', r.id)) sentById[r.id] = _rubricSignature(r);
    });
    var startedWith = _rubricsContentSignature(target);
    /** @type {Record<string, string>} */
    var idMap = {};
    /** @type {Record<string, boolean>} */
    var keptCanonicalIds = {};
    var insertedRows = false;
    // Every upsert is pushed before any is awaited, so an offline save
    // leaves them all in the outbox.
    /** @type {Promise<any>[]} */
    var ops = [];
    /** @type {any[]} */
    var landed = [];

    target.forEach(function (rubric) {
      if (!rubric) return;
      if (rubric.id) keptCanonicalIds[rubric.id] = true; // still in the list, whatever its id: never cancelled below
      // Nor deleted: a list saved before the rubric's id was known still has the local one.
      if (rubric.id) keptCanonicalIds[_resolveKnownId('rubric', rubric.id)] = true;
      if (hasBaseline && rubric.id && sentById[rubric.id] === _rubricSignature(rubric)) return;
      if (
        !_isUuid(rubric.id) ||
        (rubric.criteria || []).some(function (c) {
          return (
            !(c && _isUuid(c.id)) ||
            (c.checks || []).some(function (check) {
              return !(check && _isUuid(check.id));
            })
          );
        })
      ) {
        insertedRows = true;
      }
      // Its new rows' records, which name the entry this upsert is.
      const rec = _rubricSaveRecord(cid, rubric);
      ops.push(
        /** @type {(params: unknown, options?: unknown) => Promise<RpcResult<'upsert_rubric'>>} */ (
          window.v2.upsertRubric
        )(
          {
            id: rubric.id,
            courseId: cid,
            name: _rubricName(rubric),
            style: rubricStyle(rubric),
            scale: _rubricScale(rubric),
            criteria: _rubricCriteriaPayload(rubric),
            copyGroup: rubric.copyGroup || null,
            // null when this copy never loaded them: the server keeps its own.
            linkedTagIds: rubric && Array.isArray(rubric.tagIds) ? _rubricWholeTagIds(rubric) : null,
            // Only once the database takes it (the Comment Bank switch).
            overallComments: _commentBankOn() ? _overallCommentsOf(rubric) : undefined,
          },
          { entryId: rec ? rec.entryId : undefined },
        ).then(function (res) {
          if (res && res.error) {
            if (res.error.cancelled) return;
            throw res.error;
          }
          var canonicalId = res && res.data ? res.data : _isUuid(rubric.id) ? rubric.id : null;
          if (canonicalId) {
            keptCanonicalIds[canonicalId] = true;
            if (rubric.id && rubric.id !== canonicalId) idMap[rubric.id] = canonicalId;
          }
          // Re-keys the rubric, then reads the criteria ids back
          // (already done when the outbox reported success).
          if (rec) landed.push(_onCreateLanded(rec.entryId, res && res.data));
        }),
      );
    });

    // A rubric removed while its insert is still queued is simply not
    // inserted; one whose insert was sent is deleted by its server id.
    previous.forEach(function (/** @type {FvRubric} */ oldRubric) {
      if (!oldRubric || !oldRubric.id || keptCanonicalIds[oldRubric.id]) return;
      var gone = _cancelPendingCreateOrResolve(cid, 'rubric', oldRubric.id);
      if (!gone || keptCanonicalIds[gone]) return; // the list holds it under its server id
      ops.push(
        window.v2.deleteRubric(gone).then(function (/** @type {Record<string, any>} */ res) {
          if (res && res.error && !res.error.cancelled) throw res.error; // cancelled: there was nothing to delete
        }),
      );
    });
    // Handed over: the baseline is this list as sent, so the next save sends only what changed since.
    const writes = Promise.all(ops).then(() => Promise.all(landed));
    const turn = await _listSaveSent('rubrics', cid, _rubricsAsSent(target), before, writes);

    // Nothing new was created, so every id the cache holds is already the
    // server's: no reload needed.
    if (!insertedRows) return { rubrics: target, idMap: idMap };

    var canonicalArr = await _loadCanonicalRubrics(cid);
    var reconciled = _reconcileCanonicalRubrics(target, canonicalArr, idMap);
    // The server's copy becomes the baseline, unless another save of the list came after or is still on its
    // way: the copy would be behind it. This page takes it too if nothing was edited while this ran (_rekey
    // already put the new ids in the live copy, so compare with those applied).
    const last = _listSaveIsLast('rubrics', cid, turn);
    if (last) _rememberServerState('rubrics', cid, _rubricsAsSent(reconciled));
    var live = _cache.rubrics[cid];
    if (last && live === target && _rubricsContentSignature(live) === startedWith) {
      _saveCourseField('rubrics', cid, reconciled);
    }
    return { rubrics: reconciled, idMap: idMap };
  }).catch(function (/** @type {unknown} */ err) {
    console.warn('Rubric sync to canonical RPCs failed:', err);
    if (typeof showSyncToast === 'function') {
      showSyncToast('Rubric saved locally. Cloud sync needs attention.', 'error');
    }
    return { rubrics: arr || [], idMap: {} };
  });
  _rubricSaveQueue[cid] = _trackPendingSync(next);
  return _rubricSaveQueue[cid];
}
/* Re-send a class's rubrics once, after the competencies they link to get
   their server ids (see the 'tag' re-key). Several competencies landing
   together send one save. */
/** @type {Record<string, any>} */
export var _rubricLinkResend = {};
/**
 * @param {string} cid
 */
export function _resendRubricLinks(cid) {
  if (_rubricLinkResend[cid]) return;
  _rubricLinkResend[cid] = setTimeout(function () {
    delete _rubricLinkResend[cid];
    if (_isUuid(cid)) saveRubrics(cid, getRubrics(cid));
  }, 0);
}
/**
 * @param {string} cid
 * @param {FvRubric[] | null | undefined} arr
 */
export function saveRubrics(cid, arr) {
  var nextArr = Array.isArray(arr) ? arr : [];
  var prev = _readCopy('rubrics', cid, []);
  _saveCourseField('rubrics', cid, nextArr);
  if (!_writesEnabled() || !_isUuid(cid)) {
    return Promise.resolve({ rubrics: nextArr, idMap: {} });
  }
  _registerRubricRows(cid, nextArr);
  return _persistRubricsToCanonical(cid, prev, nextArr);
}
/**
 * @param {string} cid
 * @param {string | null | undefined} rubricId
 * @returns {any}
 */
export function getRubricById(cid, rubricId) {
  return /** @type {FvRubric[]} */ (getRubrics(cid)).find(r => r.id === rubricId);
}

/* ── Advanced Rubric checkboxes (migrations/20261022_advanced_rubric_checks.sql)
   A tick is a rubric_check_score row: (enrollment, assessment, check). In
   the cache they are { 'sid:aid': [checkId, …] }, in localStorage under
   gb-rubric-checks-<cid>, written through the outbox with set_rubric_check
   so a tick made offline lands later. The level a tick suggests is the
   client's business (shared/rubric-checks.js); nothing here changes a score. */
/**
 * @param {string} cid
 */
export function getRubricChecks(cid) {
  if (_cache.rubricChecks[cid] !== undefined) return _cache.rubricChecks[cid];
  var stored = _readCopy('rubric-checks', cid, {});
  _cache.rubricChecks[cid] = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return _cache.rubricChecks[cid];
}
/* Replace every tick in a class at once, cache and localStorage only.
   Demo Mode's seed uses it; nothing is sent to the server. */
/**
 * @param {string} cid
 * @param {Record<string, string[]>} checks
 */
export function saveRubricChecks(cid, checks) {
  checks = checks && typeof checks === 'object' && !Array.isArray(checks) ? checks : {};
  var gradesWere = _gradeBefore(cid, 'rubricChecks');
  _saveCourseField('rubricChecks', cid, checks);
  _gradeAfter(cid, gradesWere, checks);
}
/* Edit a Copy on scored work (assessment form redesign PR 10): the copy's
   criteria and checkboxes have new ids, so this assessment's rubric scores
   (with their ± and comments) and ticked checkboxes move to them. On this
   device at once, in the cache and its saved copy, so a later save sends
   nothing for the move; on the server in one transaction
   (move_rubric_scores, migrations/20261102_move_rubric_scores.sql, which checks every target is on the copied rubric
   and that rubric is in the assessment's class). Other assessments are
   untouched. maps: { rubricId, criteria: { old: new }, checks: { old: new } } */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {{ rubricId?: string | null, criteria?: Record<string, string>, checks?: Record<string, string> }} maps
 */
export function moveRubricScores(cid, aid, maps) {
  var crit = (maps && maps.criteria) || {};
  var chk = (maps && maps.checks) || {};
  if (!aid || !Object.keys(crit).length) return Promise.resolve({ data: 0, error: null });
  var scores = getScores(cid) || {};
  /** @type {Record<string, any>} */
  var next = {};
  Object.keys(scores).forEach(function (sid) {
    var list = scores[sid];
    next[sid] = Array.isArray(list)
      ? list.map(function (/** @type {FvScoreEntry} */ e) {
          if (!e || e.assessmentId !== aid || !crit[/** @type {string} */ (e.tagId)]) return e;
          var to = crit[/** @type {string} */ (e.tagId)];
          return Object.assign({}, e, { tagId: to, id: aid + ':' + to });
        })
      : list;
  });
  _saveCourseField('scores', cid, next);
  var checks = Object.assign({}, getRubricChecks(cid));
  Object.keys(checks).forEach(function (key) {
    if (key.split(':')[1] !== aid || !Array.isArray(checks[key])) return;
    checks[key] = checks[key].map(function (id) {
      return chk[id] || id;
    });
  });
  _saveCourseField('rubricChecks', cid, checks);
  _repointGradeReturns(cid, aid, crit, chk);
  if (typeof clearProfCache === 'function') clearProfCache();
  return _writeRpc('move_rubric_scores', {
    p_assessment_id: aid,
    p_rubric_id: maps.rubricId || null,
    p_criterion_map: crit,
    p_check_map: chk,
  });
}
/* The ids of the checkboxes ticked for one student on one assessment. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getRubricCheckIds(cid, sid, aid) {
  var list = getRubricChecks(cid)[sid + ':' + aid];
  return Array.isArray(list) ? list.slice() : [];
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} checkId
 */
export function isRubricCheckOn(cid, sid, aid, checkId) {
  return getRubricCheckIds(cid, sid, aid).indexOf(checkId) >= 0;
}
/* Tick (on) or clear (off) one checkbox. The cache changes at once; the
   server row follows when both ids can be sent. Returns the ticked ids. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 * @param {string} checkId
 * @param {unknown} on
 */
export function _setRubricCheckOne(cid, sid, aid, checkId, on) {
  if (!cid || !sid || !aid || !checkId) return getRubricCheckIds(cid, sid, aid);
  var checks = getRubricChecks(cid);
  var key = sid + ':' + aid;
  var list = Array.isArray(checks[key]) ? checks[key].slice() : [];
  var i = list.indexOf(checkId);
  var changed = false;
  if (on && i < 0) {
    list.push(checkId);
    changed = true;
  } else if (!on && i >= 0) {
    list.splice(i, 1);
    changed = true;
  }
  if (!changed) return list;
  if (list.length) checks[key] = list;
  else delete checks[key];
  var gradesWere = _gradeBefore(cid, 'rubricChecks');
  _saveCourseField('rubricChecks', cid, checks);
  _gradeAfter(cid, gradesWere, checks);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid) && _isSendableId(checkId)) {
    _trackPendingSync(
      _writeRpc('set_rubric_check', {
        p_enrollment_id: sid,
        p_assessment_id: aid,
        p_check_id: checkId,
        p_on: !!on,
      }).then(function (/** @type {Record<string, any>} */ res) {
        if (res && res.error) _reportScoreWriteFailure('set_rubric_check', res.error);
      }),
    );
  }
  return list;
}

/* ── Printed rubrics (migrations/20261102_rubric_print.sql) ──────────────
   Print Rubrics records each scored student it prints: a rubric_print row
   (enrollment, assessment) with the time and a fingerprint of what the sheet
   showed (RubricPrint.fingerprint in teacher/rubric-print.js). In the cache
   they are { 'sid:aid': { at, hash } }, in localStorage under
   gb-rubric-prints-<cid>, written through the outbox with set_rubric_printed
   so a print made offline is recorded later. Nothing here changes a score. */
/**
 * @param {string} cid
 */
export function getRubricPrints(cid) {
  if (_cache.rubricPrints[cid] !== undefined) return _cache.rubricPrints[cid];
  var stored = _readCopy('rubric-prints', cid, {});
  _cache.rubricPrints[cid] = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return _cache.rubricPrints[cid];
}
/* One student's print of one assessment's rubric, or null. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
export function getRubricPrint(cid, sid, aid) {
  var p = getRubricPrints(cid)[sid + ':' + aid];
  return p && p.at && p.hash ? { at: String(p.at), hash: String(p.hash) } : null;
}
/* Record prints, or clear them, for several students at once. `marks` is
   [{ sid, hash, at? }]; a mark with no hash clears that student's print.
   The cache changes at once; each row goes up as its own write. */
/**
 * @param {string} cid
 * @param {string} aid
 * @param {{ sid: string, hash?: string | null, at?: string }[]} marks
 */
export function setRubricPrints(cid, aid, marks) {
  if (!cid || !aid || !Array.isArray(marks) || !marks.length) return;
  var prints = getRubricPrints(cid);
  /** @type {{ sid: string, hash: string | null, at: string | null }[]} */
  var sent = [];
  marks.forEach(function (m) {
    if (!m || !m.sid) return;
    var key = m.sid + ':' + aid;
    var hash = m.hash ? String(m.hash).slice(0, 64) : '';
    if (hash) {
      var at = m.at || new Date().toISOString();
      var prev = prints[key];
      if (prev && prev.at === at && prev.hash === hash) return;
      prints[key] = { at: at, hash: hash };
      sent.push({ sid: m.sid, hash: hash, at: at });
    } else {
      if (!prints[key]) return;
      delete prints[key];
      sent.push({ sid: m.sid, hash: null, at: null });
    }
  });
  if (!sent.length) return;
  _saveCourseField('rubricPrints', cid, prints);
  if (!_writesEnabled() || !_isSendableId(aid)) return;
  sent.forEach(function (m) {
    if (!_isSendableId(m.sid)) return;
    _trackPendingSync(
      _writeRpc('set_rubric_printed', {
        p_enrollment_id: m.sid,
        p_assessment_id: aid,
        p_hash: m.hash,
        p_printed_at: m.at,
      }).then(function (/** @type {Record<string, any>} */ res) {
        if (res && res.error) _reportScoreWriteFailure('set_rubric_printed', res.error);
      }),
    );
  });
}

/* ── Competency descriptors (one teacher's own wording) ──────────────
   { competencyKey: { 1: text, 2: text, 3: text, 4: text } }, the start of a
   "From competency" draft (RubricDraft.competencyKey makes the keys). Per
   teacher, not per class: loaded once a session, kept in localStorage so
   it works offline and in Demo Mode, written through the outbox. */
/** @type {Record<string, Record<number, string>> | null} */
export var _competencyDescriptors = null;
/** @type {Promise<Record<string, Record<number, string>>> | null} */
export var _competencyDescriptorsLoad = null;
/** @returns {Record<string, Record<number, string>>} */
export function getCompetencyDescriptors() {
  if (!_competencyDescriptors) {
    var stored = _readCopy('competency-descriptors', null, {});
    _competencyDescriptors = stored && typeof stored === 'object' ? stored : {};
  }
  return /** @type {Record<string, Record<number, string>>} */ (_competencyDescriptors);
}
/**
 * @param {string | null | undefined} key
 */
export function getCompetencyDescriptor(key) {
  return (key && getCompetencyDescriptors()[key]) || null;
}
/* entries: [{ key, level, text }]; an empty text forgets that level. Only
   real changes are kept and sent. */
/**
 * @param {{ key: string, level: number | string, text?: string | null }[] | null | undefined} entries
 */
export function saveCompetencyDescriptors(entries) {
  var bank = getCompetencyDescriptors();
  /** @type {{ key: string, level: number, text: string }[]} */
  var sent = [];
  (entries || []).forEach(function (e) {
    var level = e ? Number(e.level) : 0;
    if (!e || !e.key || !(level >= 1 && level <= 4)) return;
    var text = String(e.text == null ? '' : e.text)
      .trim()
      .slice(0, 2000);
    var row = bank[e.key] || {};
    if ((row[level] || '') === text) return;
    if (text) row[level] = text;
    else delete row[level];
    if (Object.keys(row).length) bank[e.key] = row;
    else delete bank[e.key];
    sent.push({ key: e.key, level: level, text: text });
  });
  if (!sent.length) return Promise.resolve({ data: 0, error: null });
  _saveCopy('competency-descriptors', null, JSON.stringify(bank));
  if (!_writesEnabled()) return Promise.resolve({ data: sent.length, error: null });
  return _writeRpc('save_competency_descriptors', { p_entries: sent });
}
/* The texts in saves still waiting in the outbox, which a load must not
   overwrite with the server's older copy. */
export function _pendingCompetencyDescriptors() {
  /** @type {Record<string, any>} */
  var out = {};
  try {
    // The outbox's waiting saves (shared/data-student-cards.js reads them for any endpoint).
    _queuedCardWrites('save_competency_descriptors').forEach(function (/** @type {Record<string, any>} */ entry) {
      ((entry.payload && entry.payload.p_entries) || []).forEach(function (/** @type {Record<string, any>} */ e) {
        if (e && e.key) out[e.key + '|' + e.level] = e;
      });
    });
  } catch (err) {
    /* an unreadable queue only means nothing is known to be pending */
  }
  return out;
}
/* Fetch the signed-in teacher's descriptors once a session. Resolves to the
   bank either way; offline or in Demo Mode it is the stored copy. */
export function loadCompetencyDescriptors() {
  if (_competencyDescriptorsLoad) return _competencyDescriptorsLoad;
  if (!_writesEnabled() || typeof getSupabase !== 'function' || !getSupabase()) {
    _competencyDescriptorsLoad = Promise.resolve(getCompetencyDescriptors());
    return _competencyDescriptorsLoad;
  }
  _competencyDescriptorsLoad = _rpcOrNoop('list_competency_descriptors', {}).then(
    function (/** @type {Record<string, any>} */ res) {
      if (!res || res.error || !Array.isArray(res.data)) {
        _competencyDescriptorsLoad = null; // try again next time
        return getCompetencyDescriptors();
      }
      /** @type {Record<string, Record<number, string>>} */
      var bank = {};
      res.data.forEach(function (/** @type {Record<string, any>} */ r) {
        if (!r || !r.competency_key || !r.text) return;
        if (!bank[r.competency_key]) bank[r.competency_key] = {};
        bank[r.competency_key][Number(r.level)] = r.text;
      });
      var pending = _pendingCompetencyDescriptors();
      Object.keys(pending).forEach(function (k) {
        var e = pending[k];
        var row = bank[e.key] || {};
        if (e.text) row[e.level] = e.text;
        else delete row[e.level];
        if (Object.keys(row).length) bank[e.key] = row;
        else delete bank[e.key];
      });
      _competencyDescriptors = bank;
      _saveCopy('competency-descriptors', null, JSON.stringify(bank));
      return bank;
    },
  );
  return _competencyDescriptorsLoad;
}
/**
 * @param {string} cid
 * @param {string} rubricId
 */
export function deleteRubric(cid, rubricId) {
  var savePromise = saveRubrics(
    cid,
    /** @type {FvRubric[]} */ (getRubrics(cid)).filter(r => r.id !== rubricId),
  );
  const assessments = /** @type {FvAssessment[]} */ (structuredClone(getAssessments(cid) || []));
  let changed = false;
  assessments.forEach(a => {
    if (a.rubricId === rubricId) {
      delete a.rubricId;
      changed = true;
    }
  });
  if (changed) saveAssessments(cid, assessments);
  return savePromise;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _rubricName,
  _rubricCriteriaPayload,
  _commentBankOn,
  _criterionCommentsOf,
  _overallCommentsOf,
  _commentsFromRow,
  RUBRIC_STYLES,
  _rubricScale,
  rubricStyle,
  _loadCanonicalRubrics,
  _canonicalRubricRowsToCache,
  _reconcileCanonicalRubrics,
  _rubricSignature,
  _rubricWholeTagIds,
  _rubricsContentSignature,
  _persistRubricsToCanonical,
  _rubricLinkResend,
  _resendRubricLinks,
  _setRubricCheckOne,
  setRubricPrints,
  getCompetencyDescriptors,
  getCompetencyDescriptor,
  saveCompetencyDescriptors,
  _pendingCompetencyDescriptors,
  loadCompetencyDescriptors,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubrics: { get: () => getRubrics, set: value => (getRubrics = value), configurable: true },
  _rubricSaveQueue: { get: () => _rubricSaveQueue, set: value => (_rubricSaveQueue = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveRubrics: { get: () => saveRubrics, set: value => (saveRubrics = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubricById: { get: () => getRubricById, set: value => (getRubricById = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubricChecks: { get: () => getRubricChecks, set: value => (getRubricChecks = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveRubricChecks: { get: () => saveRubricChecks, set: value => (saveRubricChecks = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  moveRubricScores: { get: () => moveRubricScores, set: value => (moveRubricScores = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubricCheckIds: { get: () => getRubricCheckIds, set: value => (getRubricCheckIds = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isRubricCheckOn: { get: () => isRubricCheckOn, set: value => (isRubricCheckOn = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubricPrints: { get: () => getRubricPrints, set: value => (getRubricPrints = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getRubricPrint: { get: () => getRubricPrint, set: value => (getRubricPrint = value), configurable: true },
  _competencyDescriptors: { get: () => _competencyDescriptors, set: value => (_competencyDescriptors = value) },
  _competencyDescriptorsLoad: {
    get: () => _competencyDescriptorsLoad,
    set: value => (_competencyDescriptorsLoad = value),
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  deleteRubric: { get: () => deleteRubric, set: value => (deleteRubric = value), configurable: true },
});
