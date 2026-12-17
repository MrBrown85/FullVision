// @ts-check
/* data-teams-demo.js — Work Together in Demo Mode, for the teacher (shared/data-teams.js answers through it):
   the groups students made, kept in localStorage under gb-teams-<cid>, seeded once on Science 8's Light
   Refraction Lab with the three groups asking of artboard 71 (Priya, Jordan and Liam; Noor and Sam; Tessa,
   Anisa, Marcus, Jas and Ethan). A group works as soon as it is made: it goes on the piece's groups
   (assessment.groups, the app's own collaboration data) at once, so grading units, the grader and group work
   read it unchanged. OK keeps it there, Say No takes it off (each student keeps what they added, call 6),
   and Change Groups writes the groups the teacher set (shared/team-groups.js has its rules).
   window.TeamRequestsDemo has the same calls as TeamRequests. */
/** @typedef {{ id: string, aid: string, code: string, state: 'asking' | 'ok' | 'no' | 'changed', members: string[], joined: Record<string, string>, startedBy: string, askedAt: string, removed?: { id: string, by: string, at: string }[], answeredAt?: string }} DemoTeam */
/** @typedef {{ collaboration?: string, pairs?: unknown, groups?: unknown, [key: string]: unknown }} DemoPiece */
/** @type {TeamRequestsApi} */
export const TeamRequestsDemo = (function () {
  'use strict';

  var DEMO_PIECE = 'sci8a21';
  // [members (the first started it), minutes ago they asked]
  var DEMO_ASKING = [
    [['st9', 'st10', 'st4'], 180],
    [['st2', 'st3'], 150],
    [['st27', 'st25', 'st12', 'st7', 'st6'], 60],
  ];
  var DEMO_CODES = ['KTVM', 'BRHW', 'NXQD'];

  /* ── Demo Mode's store ─────────────────────────────────────── */

  /** @param {string} cid */
  function key(cid) {
    return 'gb-teams-' + cid;
  }

  /**
   * @param {string} cid
   * @returns {{ v: number, teams: DemoTeam[] }}
   */
  function stored(cid) {
    /** @type {any} */ var value = null;
    try {
      value = JSON.parse(localStorage.getItem(key(cid)) || 'null');
    } catch (e) {
      value = null;
    }
    if (value && Array.isArray(value.teams)) return value;
    var seeded = seed(cid);
    if (!seeded) return { v: 1, teams: [] };
    write(cid, seeded);
    // A group works as soon as it is made, OK'd or not: it is on the piece's groups from the start.
    seeded.teams.forEach(function (t) {
      var a = pieceOf(cid, t.aid).a;
      if (a) setGroups(cid, t.aid, withGroup(a, t.members));
    });
    return seeded;
  }

  /**
   * @param {string} cid
   * @param {{ v: number, teams: DemoTeam[] }} value
   */
  function write(cid, value) {
    _safeLSSet(key(cid), JSON.stringify(value));
  }

  /** @param {number} [minAgo] */
  function nowIso(minAgo) {
    return new Date(Date.now() - (minAgo || 0) * 60000).toISOString();
  }

  /** Science 8's three groups asking, once, on a device that has the piece and the students. */
  /**
   * @param {string} cid
   * @returns {{ v: number, teams: DemoTeam[] } | null}
   */
  function seed(cid) {
    if (cid !== 'sci8') return null;
    var piece = (getAssessments(cid) || []).some(function (/** @type {{ id?: string }} */ a) {
      return a && a.id === DEMO_PIECE;
    });
    /** @type {Record<string, boolean>} */
    var ids = {};
    (getStudents(cid) || []).forEach(function (/** @type {{ id: string }} */ s) {
      ids[s.id] = true;
    });
    if (!piece || !ids.st9) return null;
    /** @type {DemoTeam[]} */
    var teams = DEMO_ASKING.map(function (row, i) {
      var members = /** @type {string[]} */ (row[0]);
      var asked = /** @type {number} */ (row[1]);
      /** @type {Record<string, string>} */
      var joined = {};
      members.forEach(function (sid, k) {
        joined[sid] = nowIso(asked - k);
      });
      return {
        id: 'demo-team-' + (i + 1),
        aid: DEMO_PIECE,
        code: DEMO_CODES[i],
        state: 'asking',
        members: members.slice(),
        joined: joined,
        startedBy: members[0],
        askedAt: nowIso(asked),
        removed: [],
      };
    });
    return { v: 1, teams: teams };
  }

  /* ── Reading ───────────────────────────────────────────────── */

  /**
   * @param {string} cid
   * @param {string} sid
   */
  function nameOf(cid, sid) {
    var s = (getStudents(cid) || []).find(function (/** @type {{ id: string }} */ x) {
      return x && x.id === sid;
    });
    if (!s) return 'A Student';
    return [s.preferred || s.firstName, s.lastName].filter(Boolean).join(' ');
  }

  /** @param {unknown} name */
  function initials(name) {
    var words = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return '?';
    return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  }

  /**
   * @param {string} cid
   * @param {string} sid
   */
  function person(cid, sid) {
    var name = nameOf(cid, sid);
    return { id: sid, name: name, initials: initials(name) };
  }

  /** What the group has added so far: pages sent, writing, recorded parts. */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string[]} members
   */
  function addedBy(cid, aid, members) {
    var out = { photos: 0, writing: false, parts: 0 };
    members.forEach(function (/** @type {string} */ sid) {
      var sub = typeof getStudentSubmission === 'function' ? getStudentSubmission(cid, sid, aid) : null;
      if (sub && sub.enrollment_id === sid) {
        out.photos += Array.isArray(sub.files) ? sub.files.length : 0;
        if (sub.writing) out.writing = true;
      }
      out.parts += partsOf(cid, aid, sid);
    });
    return out;
  }

  // Recorded parts, when the recordings seam is on the page (shared/data-recordings.js).
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} sid
   */
  function partsOf(cid, aid, sid) {
    var RD = /** @type {any} */ (window).RecordingData;
    var rec = RD && typeof RD.of === 'function' ? RD.of(cid, aid, sid) : null;
    if (!rec || !Array.isArray(rec.parts)) return 0;
    return rec.parts.filter(function (/** @type {any} */ p) {
      return p && p.by === sid;
    }).length;
  }

  /**
   * @param {string} cid
   * @param {DemoTeam} t
   */
  function askOut(cid, t) {
    return {
      id: t.id,
      code: t.code,
      members: t.members.map(function (/** @type {string} */ sid) {
        return person(cid, sid);
      }),
      startedBy: t.startedBy,
      askedAt: t.askedAt,
      added: addedBy(cid, t.aid, t.members),
    };
  }

  /**
   * @param {string} cid
   * @param {string} aid
   */
  function titleOf(cid, aid) {
    var a = (getAssessments(cid) || []).find(function (/** @type {{ id?: string, title?: string }} */ x) {
      return x && x.id === aid;
    });
    return a ? a.title || '' : null;
  }

  /** @param {string} cid */
  function demoAsking(cid) {
    /** @type {Record<string, { assessmentId: string, title: string, groups: TeamAsk[] }>} */
    var by = {};
    /** @type {{ assessmentId: string, title: string, groups: TeamAsk[] }[]} */
    var out = [];
    stored(cid).teams.forEach(function (t) {
      if (t.state !== 'asking') return;
      var title = titleOf(cid, t.aid);
      if (title == null) return;
      if (!by[t.aid]) {
        by[t.aid] = { assessmentId: t.aid, title: title, groups: [] };
        out.push(by[t.aid]);
      }
      by[t.aid].groups.push(askOut(cid, t));
    });
    out.forEach(function (p) {
      p.groups.sort(function (/** @type {any} */ x, /** @type {any} */ y) {
        return x.askedAt < y.askedAt ? -1 : 1;
      });
    });
    return out.sort(function (x, y) {
      return x.groups[0].askedAt < y.groups[0].askedAt ? -1 : 1;
    });
  }

  /**
   * @param {string} cid
   * @param {string} [aid]
   */
  function demoCount(cid, aid) {
    return stored(cid).teams.filter(function (t) {
      return t.state === 'asking' && (!aid || t.aid === aid);
    }).length;
  }

  /**
   * @param {string} cid
   * @param {string} aid
   */
  function demoMade(cid, aid) {
    return stored(cid)
      .teams.filter(
        /** @returns {t is DemoTeam & { state: 'asking' | 'ok' }} */
        function (t) {
          return t.aid === aid && (t.state === 'asking' || t.state === 'ok');
        },
      )
      .map(function (t) {
        return {
          id: t.id,
          code: t.code,
          state: t.state,
          members: t.members.slice(),
          startedBy: t.startedBy,
          removed: (t.removed || []).slice(),
        };
      });
  }

  /* ── The piece's groups (the app's own collaboration data) ─── */

  /**
   * @param {string} cid
   * @param {string} aid
   */
  function pieceOf(cid, aid) {
    var list = getAssessments(cid) || [];
    var a = list.find(function (/** @type {{ id?: string }} */ x) {
      return x && x.id === aid;
    });
    return { list: list, a: a || null };
  }

  /** The piece's groups as lists of ids: its groups, or its pairs on a Pair piece. */
  /** @param {DemoPiece} a */
  function groupsOf(a) {
    var lists = a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : null;
    return (Array.isArray(lists) ? lists : []).filter(Array.isArray).map(function (/** @type {string[]} */ g) {
      return g.slice();
    });
  }

  /** Writes the groups onto the piece as Group work, sent as One per Group. */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string[][]} groups
   */
  function setGroups(cid, aid, groups) {
    var p = pieceOf(cid, aid);
    if (!p.a) return;
    var a = Object.assign({}, p.a);
    delete a.pairs;
    a.collaboration = 'group';
    a.groups = groups.filter(function (/** @type {string[]} */ g) {
      return g.length >= 2;
    });
    saveAssessments(
      cid,
      p.list.map(function (/** @type {{ id?: string }} */ x) {
        return x && x.id === aid ? a : x;
      }),
    );
    oneSendPerGroup(cid, aid);
  }

  // A group's work is shared: the piece takes one send per group (Students Send's group_work).
  /**
   * @param {string} cid
   * @param {string} aid
   */
  function oneSendPerGroup(cid, aid) {
    if (typeof getCourseSubmissions !== 'function' || typeof saveDemoStudentWork !== 'function') return;
    var work = getCourseSubmissions(cid);
    var list = Array.isArray(work.assessments) ? work.assessments : [];
    var row = list.find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    if (row && row.group_work === 'group') return;
    if (row) row.group_work = 'group';
    else list.push({ id: aid, students_send: 'nothing', after_due: 'keep', accept_until: null, group_work: 'group' });
    work.assessments = list;
    saveDemoStudentWork(cid, work);
  }

  /** The piece's groups with `members` as one group, each member taken out of any other. */
  /**
   * @param {DemoPiece} a
   * @param {string[]} members
   */
  function withGroup(a, members) {
    var rest = groupsOf(a).map(function (/** @type {string[]} */ g) {
      return g.filter(function (/** @type {string} */ sid) {
        return members.indexOf(sid) < 0;
      });
    });
    return rest
      .filter(function (/** @type {string[]} */ g) {
        return g.length;
      })
      .concat([members.slice()]);
  }

  /**
   * @param {DemoPiece} a
   * @param {string[]} members
   */
  function withoutGroup(a, members) {
    return groupsOf(a).filter(function (g) {
      return !(g.length === members.length && g.every((/** @type {string} */ sid) => members.indexOf(sid) >= 0));
    });
  }

  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} teamId
   * @param {'ok' | 'no'} answer
   * @param {string} [askedAt]
   */
  function demoAnswer(cid, aid, teamId, answer, askedAt) {
    var store = stored(cid);
    var t = store.teams.find(function (x) {
      return x.id === teamId && x.aid === aid;
    });
    if (!t) return refuse('not_found');
    var a = pieceOf(cid, aid).a;
    if (!a) return refuse('not_found');
    if (t.state !== 'asking' && t.state !== 'ok') return refuse('answered');
    // The teacher answers the group they saw: one that changed since (someone joined, so it asked again) is not it.
    if (askedAt && askedAt !== t.askedAt) return refuse('changed');
    // OK keeps the group on the piece (it has been there since it was made); No takes it off.
    setGroups(cid, aid, answer === 'ok' ? withGroup(a, t.members) : withoutGroup(a, t.members));
    t.state = answer;
    t.answeredAt = nowIso();
    write(cid, store);
    return Promise.resolve({ ok: true, state: t.state });
  }

  /**
   * @param {string} cid
   * @param {string} aid
   */
  function demoOkAll(cid, aid) {
    var asking = stored(cid).teams.filter(function (t) {
      return t.aid === aid && t.state === 'asking';
    });
    return asking
      .reduce(
        function (chain, t) {
          return chain.then(function () {
            return demoAnswer(cid, aid, t.id, 'ok', t.askedAt);
          });
        },
        Promise.resolve(/** @type {any} */ (null)),
      )
      .then(
        /** @returns {{ ok: true, count: number }} */
        function () {
          return { ok: true, count: asking.length };
        },
      );
  }

  const refuse = /** @type {any} */ (window).TeamRequests.refuse;

  /* ── Change Groups ─────────────────────────────────────────── */

  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string[][]} groups
   */
  function demoChange(cid, aid, groups) {
    var a = pieceOf(cid, aid).a;
    if (!a) return refuse('not_found');
    if (!Array.isArray(groups)) return refuse('bad_groups');
    var before = groupsOf(a);
    var plan = window.TeamGroups.plan(before, groups, function (/** @type {string} */ sid) {
      return studentWorkGradingStarted(cid, sid, aid);
    });
    var joined = window.TeamGroups.joinedParts(before, plan.groups, function (/** @type {string} */ sid) {
      return started(cid, aid, sid);
    });
    setGroups(cid, aid, plan.groups);
    followTeams(cid, aid, plan.groups);
    return Promise.resolve({ moved: plan.moved, joined: joined, stayed: plan.stayed });
  }

  // Whether a student has added anything to the piece yet (sent work, writing, a recorded part).
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} sid
   */
  function started(cid, aid, sid) {
    var added = addedBy(cid, aid, [sid]);
    return added.photos > 0 || added.writing || added.parts > 0;
  }

  /* A group students made that the teacher has changed is the teacher's now: it stops being Made by Students
     and its code stops working. One the teacher left as it was stays theirs. */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string[][]} groups
   */
  function followTeams(cid, aid, groups) {
    var store = stored(cid);
    store.teams.forEach(function (t) {
      if (t.aid !== aid || (t.state !== 'asking' && t.state !== 'ok')) return;
      var same = groups.some(function (/** @type {string[]} */ g) {
        return g.length === t.members.length && t.members.every((/** @type {string} */ sid) => g.indexOf(sid) >= 0);
      });
      if (!same) t.state = 'changed';
    });
    write(cid, store);
  }

  return {
    asking: function (/** @type {string} */ cid) {
      return Promise.resolve(demoAsking(cid));
    },
    count: demoCount,
    refresh: function () {
      return Promise.resolve(null);
    },
    answer: demoAnswer,
    okAll: demoOkAll,
    changeGroups: demoChange,
    madeByStudents: demoMade,
  };
})();

window.TeamRequestsDemo = TeamRequestsDemo; // bridge until the classic files that read it import it
