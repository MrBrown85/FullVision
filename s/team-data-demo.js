// @ts-check
/* team-data-demo.js — Work Together on the student's page in Demo Mode (s/team-data.js answers through it). A
   small made-up world kept in memory, never sent anywhere: Cece and her classmates, the code KTVM (Noor and Sam's
   group to join, or Cece's own with Jordan and Liam in the presets where she is in one, as on artboards 59 and
   70), a full group HZPN on a piece that allows four, and Jordan and Liam as her group on Light Refraction Lab (Same Group as Last Time, artboard 69).
   Every piece starts from the preset the first time it is asked; TeamData.demo(preset) starts them all again.
   Join tries are counted per hour, right or wrong, as the server counts them. */
(function () {
  'use strict';

  /** @typedef {{ id: string, name: string, initials: string, joinedAt: string | null, isMe: boolean, startedIt: boolean, invited: boolean }} TeamMember */
  /** @typedef {{ id: string, code: string, state: string, startedBy: string, members: { id: string, at: string }[], removed: { id: string, by: string, at: string }[], invited: string[] }} DemoTeam */

  var LETTERS = 'BCDFGHJKMNPQRSTVWXYZ';
  var TRIES_PER_HOUR = 10;
  var HOUR_MS = 60 * 60 * 1000;
  var MIN_MS = 60 * 1000;
  var clock = function () {
    return Date.now();
  };

  /* ── Demo Mode's world ─────────────────────────────────────── */

  var ME = 'demo-cece';
  /** @type {Record<string, string>} */
  var NAMES = {
    'demo-cece': 'Cece Adeyemi',
    'demo-jordan': 'Jordan Kim',
    'demo-liam': 'Liam Chen',
    'demo-noor': 'Noor Al-Rashid',
    'demo-sam': 'Sam Blackwood',
    'demo-priya': 'Priya Kaur',
    'demo-marcus': 'Marcus Lee',
    'demo-amara': 'Amara Osei',
    'demo-raj': 'Raj Venkatesh',
  };
  /** @type {any} */
  var world = null;

  function ago(min) {
    return new Date(clock() - min * MIN_MS).toISOString();
  }

  /** @returns {DemoTeam} */
  function team(code, state, ids) {
    return {
      id: 'demo-team-' + code.toLowerCase(),
      code: code,
      state: state,
      startedBy: ids[0],
      members: ids.map(function (id, i) {
        return { id: id, at: ago(ids.length + 2 - i) };
      }),
      removed: [],
      invited: [],
    };
  }

  // A full group (the piece allows four) whose code a test can try.
  function fullTeam() {
    return team('HZPN', 'ok', ['demo-priya', 'demo-marcus', 'demo-amara', 'demo-raj']);
  }

  /** The world a preset starts from: what every piece answers until something changes it. */
  function makeWorld(preset) {
    var mine = { started: 'ok', waiting: 'asking', ok: 'ok', refused: 'no' }[preset];
    var teams = [fullTeam()];
    if (mine) teams.push(team('KTVM', mine, [ME, 'demo-jordan', 'demo-liam']));
    else teams.push(team('KTVM', 'asking', ['demo-noor', 'demo-sam']));
    // invited: Jordan made Same Group as Last Time; Cece is asked, and is not in it until she accepts.
    if (preset === 'invited') {
      var asked = team('QWRT', 'asking', ['demo-jordan']);
      asked.invited = [ME, 'demo-liam'];
      teams.push(asked);
    }
    return {
      preset: preset,
      needsOk: preset !== 'started',
      max: 4,
      closed: preset === 'closed',
      // sent: Cece has sent work on every piece already, so she cannot start, join or accept (she Unsends first).
      sent: preset === 'sent',
      teams: teams,
      byAid: {},
      tries: [],
      last: { members: ['demo-jordan', 'demo-liam'], fromTitle: 'Light Refraction Lab' },
    };
  }

  function demoWorld() {
    if (!world) world = makeWorld('none');
    return world;
  }

  /** @returns {DemoTeam[]} the teams on one piece, made from the preset the first time it is asked */
  function teamsOf(aid) {
    var w = demoWorld();
    if (!w.byAid[aid]) w.byAid[aid] = JSON.parse(JSON.stringify(w.teams));
    return w.byAid[aid];
  }

  function hasMember(t, id) {
    return t.members.some(function (m) {
      return m.id === id;
    });
  }

  /** The student's group on a piece that still works, or the one the teacher said No to. */
  function mineOn(aid) {
    var list = teamsOf(aid);
    var live = list.filter(function (t) {
      return t.state !== 'no' && hasMember(t, ME);
    })[0];
    if (live) return live;
    return (
      list.filter(function (t) {
        return t.state === 'no' && hasMember(t, ME);
      })[0] || null
    );
  }

  function initials(name) {
    return /** @type {any} */ (window).TeamData.initials(name);
  }

  /** @returns {TeamMember} */
  function memberOut(t, m) {
    var name = NAMES[m.id] || 'A Student';
    return {
      id: m.id,
      name: name,
      initials: initials(name),
      joinedAt: m.at || null,
      isMe: m.id === ME,
      startedIt: m.id === t.startedBy,
      invited: !!m.invited,
    };
  }

  /** The members, then those asked who have not accepted (invited: true). */
  function listOut(t) {
    return t.members
      .concat(
        (t.invited || []).map(function (/** @type {string} */ id) {
          return { id: id, at: null, invited: true };
        }),
      )
      .map(function (m) {
        return memberOut(t, m);
      });
  }

  function person(id) {
    var name = NAMES[id] || 'A Student';
    return { id: id, name: name, initials: initials(name) };
  }

  /** A group on the piece that has asked this student in (Same Group as Last Time), or null. */
  function inviteOn(aid) {
    return (
      teamsOf(aid).filter(function (t) {
        return t.state !== 'no' && (t.invited || []).indexOf(ME) >= 0;
      })[0] || null
    );
  }

  function lastOut() {
    var last = demoWorld().last;
    if (!last) return null;
    return {
      members: last.members.map(function (id) {
        var name = NAMES[id] || 'A Student';
        return { id: id, name: name, initials: initials(name) };
      }),
      fromTitle: last.fromTitle,
    };
  }

  function demoGet(aid) {
    var w = demoWorld();
    var t = mineOn(aid);
    var working = !!t && t.state !== 'no';
    var asked = working ? null : inviteOn(aid);
    return {
      state: t ? t.state : 'none',
      code: working && t ? t.code : null,
      members: t ? listOut(t) : [],
      canStart: !working && !w.closed && !w.sent,
      needsOk: w.needsOk,
      max: w.max,
      byTeacher: false,
      alreadySent: !!w.sent,
      invite: asked
        ? {
            from: person(asked.startedBy),
            members: asked.members.map(function (m) {
              return person(m.id);
            }),
          }
        : null,
      last: working ? null : lastOut(),
    };
  }

  function refuse(code) {
    var err = /** @type {Error & { code: string }} */ (new Error(code));
    err.code = code;
    return Promise.reject(err);
  }

  function freeCode(aid) {
    var used = teamsOf(aid).map(function (t) {
      return t.code;
    });
    for (var n = 0; n < 1000; n++) {
      var code = '';
      for (var i = 0; i < 4; i++) code += LETTERS.charAt(Math.floor(Math.random() * LETTERS.length));
      if (used.indexOf(code) < 0) return code;
    }
    return 'BCDF';
  }

  /** Why the student cannot start or join a group on this piece now, or ''. */
  function cannotGroup(aid) {
    if (demoWorld().closed) return 'closed';
    var t = mineOn(aid);
    if (t && t.state !== 'no') return 'already_in_group';
    return demoWorld().sent ? 'already_sent' : '';
  }

  function newTeam(aid, ids) {
    var w = demoWorld();
    var t = /** @type {DemoTeam} */ ({
      id: 'demo-team-' + clock().toString(36) + teamsOf(aid).length,
      code: freeCode(aid),
      state: w.needsOk ? 'asking' : 'ok',
      startedBy: ME,
      members: ids.map(function (id) {
        return { id: id, at: new Date(clock()).toISOString() };
      }),
      removed: [],
      invited: [],
    });
    teamsOf(aid).push(t);
    return t;
  }

  function demoStart(aid) {
    var why = cannotGroup(aid);
    if (why) return refuse(why);
    newTeam(aid, [ME]);
    return Promise.resolve(demoGet(aid));
  }

  // Join tries are counted per card per hour, right or wrong, as the server counts them.
  function triedTooOften() {
    var w = demoWorld();
    var now = clock();
    w.tries = w.tries.filter(function (at) {
      return now - at < HOUR_MS;
    });
    if (w.tries.length >= TRIES_PER_HOUR) return true;
    w.tries.push(now);
    return false;
  }

  function demoJoin(aid, code) {
    if (triedTooOften()) return refuse('too_many_tries');
    var why = cannotGroup(aid);
    if (why) return refuse(why);
    var clean = cleanCode(code);
    var t = teamsOf(aid).filter(function (x) {
      return x.code === clean && x.state !== 'no';
    })[0];
    if (!t || clean.length !== 4) return refuse('wrong_code');
    var w = demoWorld();
    if (w.max && t.members.length >= w.max) return refuse('full');
    t.members.push({ id: ME, at: new Date(clock()).toISOString() });
    // Someone new in a group the teacher has OK'd asks again.
    if (w.needsOk && t.state === 'ok') t.state = 'asking';
    return Promise.resolve(demoGet(aid));
  }

  function demoLeave(aid) {
    var t = mineOn(aid);
    if (!t || t.state === 'no') return refuse('not_in_group');
    if (demoWorld().closed) return refuse('closed');
    t.members = t.members.filter(function (m) {
      return m.id !== ME;
    });
    if (!t.members.length) {
      var list = teamsOf(aid);
      list.splice(list.indexOf(t), 1);
    }
    return Promise.resolve(demoGet(aid));
  }

  function demoRemove(aid, memberId) {
    var t = mineOn(aid);
    if (!t || t.state === 'no') return refuse('not_in_group');
    if (memberId === ME || !hasMember(t, memberId)) return refuse('not_in_group');
    if (demoWorld().closed) return refuse('closed');
    t.members = t.members.filter(function (m) {
      return m.id !== memberId;
    });
    t.removed.push({ id: memberId, by: ME, at: new Date(clock()).toISOString() });
    return Promise.resolve(demoGet(aid));
  }

  function demoAgain(aid) {
    var why = cannotGroup(aid);
    if (why) return refuse(why);
    var last = demoWorld().last;
    if (!last || !last.members.length) return refuse('no_last_group');
    // A groupmate already in another group on this piece stays there.
    var busy = function (id) {
      return teamsOf(aid).some(function (t) {
        return t.state !== 'no' && hasMember(t, id);
      });
    };
    // Only Cece is in it: the others are asked, and each joins by accepting (nobody is put in a group without their own act).
    var w = demoWorld();
    newTeam(aid, [ME]).invited = last.members
      .filter(function (/** @type {string} */ id) {
        return !busy(id);
      })
      .slice(0, w.max ? w.max - 1 : undefined);
    return Promise.resolve(demoGet(aid));
  }

  function demoAccept(aid) {
    var why = cannotGroup(aid);
    if (why) return refuse(why);
    var t = inviteOn(aid);
    if (!t) return refuse('not_invited');
    var w = demoWorld();
    if (w.max && t.members.length >= w.max) return refuse('full');
    t.invited = t.invited.filter(function (/** @type {string} */ id) {
      return id !== ME;
    });
    t.members.push({ id: ME, at: new Date(clock()).toISOString() });
    if (w.needsOk && t.state === 'ok') t.state = 'asking';
    return Promise.resolve(demoGet(aid));
  }

  function demoDecline(aid) {
    var t = inviteOn(aid);
    if (!t) return refuse('not_invited');
    t.invited = t.invited.filter(function (/** @type {string} */ id) {
      return id !== ME;
    });
    return Promise.resolve(demoGet(aid));
  }

  function cleanCode(text) {
    return /** @type {any} */ (window).TeamData.cleanCode(text);
  }

  /** @type {any} */ (window).TeamDataDemo = {
    get: function (/** @type {string} */ aid) {
      return Promise.resolve(demoGet(aid));
    },
    start: demoStart,
    join: demoJoin,
    leave: demoLeave,
    remove: demoRemove,
    again: demoAgain,
    accept: demoAccept,
    decline: demoDecline,
    /** Every piece starts again from a preset; null forgets the world (a new student). */
    reset: function (/** @type {string | null} */ preset) {
      world = preset ? makeWorld(preset) : null;
    },
    setClock: function (/** @type {() => number} */ fn) {
      clock = fn;
    },
    world: function () {
      return demoWorld();
    },
  };
})();
