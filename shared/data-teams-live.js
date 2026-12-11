// @ts-check
/* data-teams-live.js — groups students make, for a signed-in teacher: TeamRequests' live half (shared/data-teams.js
   asks it whenever the session is not Demo Mode). The database side is migrations/2026120103_teams.sql:
     list_team_requests(course)                the groups that stand in the class, read into a cache per class
     answer_team_request(team, ok | no, asked_at, key)   OK or Say No to the group as the teacher saw it, through
                                               the outbox with an idempotency key (changed: it changed since)
     change_groups(assessment, groups, key)    Change Groups' save, through the outbox with an idempotency key
   asking, count and madeByStudents read the cache that refresh (or asking) last filled; answer, okAll and
   changeGroups read it again once the server has answered. The piece's groups the server wrote are laid into the
   class's copy of the piece and its server baseline at once, so the grader's units follow without a second save
   (the next class load reads them from the server anyway). A refusal rejects with an Error whose `code` names it. */
/** @type {TeamRequestsApi} */
export const TeamRequestsLive = (function () {
  'use strict';

  /** @type {Record<string, any[]>} */
  var teams = {}; // cid → the teams list_team_requests last answered

  /** @param {string} code */
  function refuse(code) {
    var err = /** @type {Error & { code: string }} */ (new Error(code));
    err.code = code;
    return Promise.reject(err);
  }

  /** @param {string} cid */
  function refresh(cid) {
    if (!_isUuid(cid)) return Promise.resolve(null);
    return _rpcOrNoop('list_team_requests', { p_course_id: cid }).then(function (/** @type {any} */ res) {
      var data = res && !res.error ? _rpcObject(res.data) : null;
      if (data && Array.isArray(data.teams)) teams[cid] = data.teams;
      return null;
    });
  }

  /** @param {string} cid @param {string} sid */
  function person(cid, sid) {
    var s = (getStudents(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === sid;
    });
    var name = s ? [s.preferred || s.firstName, s.lastName].filter(Boolean).join(' ') : 'A Student';
    return { id: sid, name: name, initials: initialsOf(name) };
  }

  /** @param {string} name */
  function initialsOf(name) {
    var words = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return '?';
    return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  }

  /** @param {string} cid @param {any} t */
  function askOut(cid, t) {
    var ids = (t.members || []).map(function (/** @type {any} */ m) {
      return String(m.enrollment_id);
    });
    return {
      id: String(t.id),
      code: String(t.code || ''),
      members: ids.map(function (/** @type {string} */ sid) {
        return person(cid, sid);
      }),
      startedBy: String(t.started_by || ''),
      askedAt: t.asked_at,
      added: { photos: Number((t.added || {}).photos) || 0, writing: !!(t.added || {}).writing, parts: 0 },
    };
  }

  /** @param {string} cid */
  function asking(cid) {
    return refresh(cid).then(function () {
      /** @type {Record<string, any>} */
      var by = {};
      /** @type {any[]} */
      var out = [];
      (teams[cid] || []).forEach(function (t) {
        if (t.state !== 'asking') return;
        var a = (getAssessments(cid) || []).find(function (/** @type {any} */ x) {
          return x && x.id === t.assessment_id;
        });
        if (!a) return;
        if (!by[a.id]) out.push((by[a.id] = { assessmentId: a.id, title: a.title || '', groups: [] }));
        by[a.id].groups.push(askOut(cid, t));
      });
      return out;
    });
  }

  /** @param {string} cid @param {string} [aid] */
  function count(cid, aid) {
    return (teams[cid] || []).filter(function (t) {
      return t.state === 'asking' && (!aid || t.assessment_id === aid);
    }).length;
  }

  /** @param {string} cid @param {string} aid */
  function madeByStudents(cid, aid) {
    return (teams[cid] || [])
      .filter(function (t) {
        return t.assessment_id === aid;
      })
      .map(function (t) {
        return {
          id: String(t.id),
          code: String(t.code || ''),
          state: t.state,
          members: (t.members || []).map(function (/** @type {any} */ m) {
            return String(m.enrollment_id);
          }),
          startedBy: String(t.started_by || ''),
          removed: (t.removed || []).map(function (/** @type {any} */ r) {
            return { id: String(r.enrollment_id), by: r.by ? String(r.by) : '', at: r.at };
          }),
        };
      });
  }

  /** One write through the outbox, its answer as an object, or a refusal. @param {string} name @param {any} params */
  function write(name, params) {
    params.p_idempotency_key = _newEntryId();
    var sent = _writeRpc(name, params);
    if (sent && /** @type {any} */ (sent).refused) return refuse('failed');
    _trackPendingSync(Promise.resolve(sent));
    return Promise.resolve(sent).then(function (/** @type {any} */ res) {
      var data = res && !res.error ? _rpcObject(res.data) : null;
      return data || refuse(res && res.error && res.error.code === 'P0002' ? 'not_found' : 'failed');
    });
  }

  /** The piece's groups as the server now holds them, laid into the class's copy and its server baseline. */
  function layGroups(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string[][]} */ groups) {
    /** @param {any[]} list */
    function laid(list) {
      return (list || []).map(function (a) {
        if (!a || a.id !== aid) return a;
        var b = Object.assign({}, a);
        delete b.pairs;
        b.collaboration = groups.length ? 'group' : 'individual';
        if (groups.length) b.groups = groups;
        else delete b.groups;
        return b;
      });
    }
    _saveCourseField('assessments', cid, laid(getAssessments(cid)));
    if (_hasServerState('assessments', cid)) {
      _rememberServerState('assessments', cid, laid(_serverStateOr('assessments', cid, [])));
    }
  }

  /** The teacher answers the group as they saw it: askedAt is its asked_at on their screen.
   *  @param {string} cid @param {string} aid @param {string} teamId @param {'ok' | 'no'} answer @param {string} askedAt */
  function answer(cid, aid, teamId, answer, askedAt) {
    if (!_isUuid(teamId)) return refuse('not_found');
    if (!askedAt) return refuse('changed');
    return write('answer_team_request', { p_team_id: teamId, p_answer: answer, p_asked_at: askedAt }).then(
      function (data) {
        return refresh(cid).then(function () {
          if (data.result === 'answered') return refuse('answered');
          if (data.result === 'changed') return refuse('changed');
          return { ok: true, state: data.state };
        });
      },
    );
  }

  /** @param {string} cid @param {string} aid */
  function okAll(cid, aid) {
    var list = (teams[cid] || []).filter(function (t) {
      return t.assessment_id === aid && t.state === 'asking';
    });
    return list
      .reduce(
        function (chain, t) {
          return chain.then(function () {
            return answer(cid, aid, String(t.id), 'ok', t.asked_at).catch(function () {
              return null;
            });
          });
        },
        Promise.resolve(/** @type {any} */ (null)),
      )
      .then(function () {
        return { ok: true, count: list.length };
      });
  }

  /** @param {string} cid @param {string} aid @param {string[][]} groups */
  function changeGroups(cid, aid, groups) {
    if (!_isUuid(aid) || !Array.isArray(groups)) return refuse('not_found');
    var a = (getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    var before = a ? (a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : []) || [] : [];
    return write('change_groups', { p_assessment_id: aid, p_groups: groups }).then(function (data) {
      var saved = Array.isArray(data.groups) ? data.groups : [];
      layGroups(cid, aid, saved);
      var TG = /** @type {any} */ (window).TeamGroups;
      var started = function (/** @type {string} */ sid) {
        var sub = typeof getStudentSubmission === 'function' ? getStudentSubmission(cid, sid, aid) : null;
        return !!sub;
      };
      return refresh(cid).then(function () {
        return {
          moved: Array.isArray(data.moved) ? data.moved : [],
          joined: TG ? TG.joinedParts(before, saved, started) : [],
          stayed: Array.isArray(data.stayed) ? data.stayed : [],
        };
      });
    });
  }

  return {
    asking: asking,
    count: count,
    refresh: refresh,
    answer: answer,
    okAll: okAll,
    changeGroups: changeGroups,
    madeByStudents: madeByStudents,
  };
})();

window.TeamRequestsLive = TeamRequestsLive; // bridge until the classic files that read it import it
