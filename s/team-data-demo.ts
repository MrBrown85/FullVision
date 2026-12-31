// @ts-check
/* team-data-demo.js — Work Together on the student's page in Demo Mode (s/team-data.js answers through it). A
   small made-up world kept in memory, never sent anywhere: Cece and her classmates, the code KTVM (Noor and Sam's
   group to join, or Cece's own with Jordan and Liam in the presets where she is in one, as on artboards 59 and
   70), a full group HZPN on a piece that allows four.
   Every piece starts from the preset the first time it is asked; TeamData.demo(preset) starts them all again.
   Join tries are counted per hour, right or wrong, as the server counts them. */
export type TeamMember = {
  id: string;
  name: string;
  initials: string;
  joinedAt: string;
  isMe: boolean;
  startedIt: boolean;
};
export type DemoTeam = {
  id: string;
  code: string;
  state: string;
  startedBy: string;
  members: { id: string; at: string }[];
  removed: { id: string; by: string; at: string }[];
};

export const TeamDataDemo = (function () {
  'use strict';

  const LETTERS = 'BCDFGHJKMNPQRSTVWXYZ';
  const TRIES_PER_HOUR = 10;
  const HOUR_MS = 60 * 60 * 1000;
  const MIN_MS = 60 * 1000;
  let clock = function () {
    return Date.now();
  };

  /* ── Demo Mode's world ─────────────────────────────────────── */

  const ME = 'demo-cece';
  const NAMES: Record<string, string> = {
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
  let world: ReturnType<typeof makeWorld> | null = null;

  function ago(min: number) {
    return new Date(clock() - min * MIN_MS).toISOString();
  }

  function team(code: string, state: string, ids: string[]): DemoTeam {
    return {
      id: 'demo-team-' + code.toLowerCase(),
      code: code,
      state: state,
      startedBy: ids[0],
      members: ids.map(function (id, i) {
        return { id: id, at: ago(ids.length + 2 - i) };
      }),
      removed: [],
    };
  }

  // A full group (the piece allows four) whose code a test can try.
  function fullTeam() {
    return team('HZPN', 'ok', ['demo-priya', 'demo-marcus', 'demo-amara', 'demo-raj']);
  }

  /** The world a preset starts from: what every piece answers until something changes it. */
  function makeWorld(preset: string) {
    const mine = ({ started: 'ok', waiting: 'asking', ok: 'ok', refused: 'no' } as Record<string, string>)[preset];
    const teams = [fullTeam()];
    if (mine) teams.push(team('KTVM', mine, [ME, 'demo-jordan', 'demo-liam']));
    else teams.push(team('KTVM', 'asking', ['demo-noor', 'demo-sam']));
    return {
      preset: preset,
      needsOk: preset !== 'started',
      max: 4,
      closed: preset === 'closed',
      // sent: Cece has sent work on every piece already, so she cannot start or join (she Unsends first).
      sent: preset === 'sent',
      teams: teams,
      byAid: {} as Record<string, DemoTeam[]>,
      tries: [] as number[],
    };
  }

  function demoWorld() {
    if (!world) world = makeWorld('none');
    return world;
  }

  /**
   *@returns the teams on one piece, made from the preset the first time it is asked
   */
  function teamsOf(aid: string): DemoTeam[] {
    const w = demoWorld();
    if (!w.byAid[aid]) w.byAid[aid] = JSON.parse(JSON.stringify(w.teams));
    return w.byAid[aid];
  }

  function hasMember(t: DemoTeam, id: string) {
    return t.members.some(function (m) {
      return m.id === id;
    });
  }

  /** The student's group on a piece that still works, or the one the teacher said No to. */
  function mineOn(aid: string) {
    const list = teamsOf(aid);
    const live = list.filter(function (t) {
      return t.state !== 'no' && hasMember(t, ME);
    })[0];
    if (live) return live;
    return (
      list.filter(function (t) {
        return t.state === 'no' && hasMember(t, ME);
      })[0] || null
    );
  }

  function initials(name: string) {
    return window.TeamData.initials(name);
  }

  function memberOut(t: DemoTeam, m: { id: string; at: string }): TeamMember {
    const name = NAMES[m.id] || 'A Student';
    return {
      id: m.id,
      name: name,
      initials: initials(name),
      joinedAt: m.at,
      isMe: m.id === ME,
      startedIt: m.id === t.startedBy,
    };
  }

  function demoGet(aid: string) {
    const w = demoWorld();
    const t = mineOn(aid);
    const working = !!t && t.state !== 'no';
    return {
      state: t ? t.state : 'none',
      code: working && t ? t.code : null,
      members: t
        ? t.members.map(function (m) {
            return memberOut(t, m);
          })
        : [],
      canStart: !working && !w.closed && !w.sent,
      needsOk: w.needsOk,
      max: w.max,
      byTeacher: false,
      alreadySent: !!w.sent,
    };
  }

  const refuse = window.TeamData.refuse;

  function freeCode(aid: string) {
    const used = teamsOf(aid).map(function (t) {
      return t.code;
    });
    for (let n = 0; n < 1000; n++) {
      let code = '';
      for (let i = 0; i < 4; i++) code += LETTERS.charAt(Math.floor(Math.random() * LETTERS.length));
      if (used.indexOf(code) < 0) return code;
    }
    return 'BCDF';
  }

  /** Why the student cannot start or join a group on this piece now, or ''. */
  function cannotGroup(aid: string) {
    if (demoWorld().closed) return 'closed';
    const t = mineOn(aid);
    if (t && t.state !== 'no') return 'already_in_group';
    return demoWorld().sent ? 'already_sent' : '';
  }

  function newTeam(aid: string, ids: string[]) {
    const w = demoWorld();
    const t = {
      id: 'demo-team-' + clock().toString(36) + teamsOf(aid).length,
      code: freeCode(aid),
      state: w.needsOk ? 'asking' : 'ok',
      startedBy: ME,
      members: ids.map(function (id) {
        return { id: id, at: new Date(clock()).toISOString() };
      }),
      removed: [],
    } as DemoTeam;
    teamsOf(aid).push(t);
    return t;
  }

  function demoStart(aid: string) {
    const why = cannotGroup(aid);
    if (why) return refuse(why);
    newTeam(aid, [ME]);
    return Promise.resolve(demoGet(aid));
  }

  // Join tries are counted per card per hour, right or wrong, as the server counts them.
  function triedTooOften() {
    const w = demoWorld();
    const now = clock();
    w.tries = w.tries.filter(function (at: number) {
      return now - at < HOUR_MS;
    });
    if (w.tries.length >= TRIES_PER_HOUR) return true;
    w.tries.push(now);
    return false;
  }

  function demoJoin(aid: string, code: string) {
    if (triedTooOften()) return refuse('too_many_tries');
    const why = cannotGroup(aid);
    if (why) return refuse(why);
    const clean = cleanCode(code);
    const t = teamsOf(aid).filter(function (x) {
      return x.code === clean && x.state !== 'no';
    })[0];
    if (!t || clean.length !== 4) return refuse('wrong_code');
    const w = demoWorld();
    if (w.max && t.members.length >= w.max) return refuse('full');
    t.members.push({ id: ME, at: new Date(clock()).toISOString() });
    // Someone new in a group the teacher has OK'd asks again.
    if (w.needsOk && t.state === 'ok') t.state = 'asking';
    return Promise.resolve(demoGet(aid));
  }

  function demoLeave(aid: string) {
    const t = mineOn(aid);
    if (!t || t.state === 'no') return refuse('not_in_group');
    if (demoWorld().closed) return refuse('closed');
    t.members = t.members.filter(function (m) {
      return m.id !== ME;
    });
    if (!t.members.length) {
      const list = teamsOf(aid);
      list.splice(list.indexOf(t), 1);
    }
    return Promise.resolve(demoGet(aid));
  }

  function demoRemove(aid: string, memberId: string) {
    const t = mineOn(aid);
    if (!t || t.state === 'no') return refuse('not_in_group');
    if (memberId === ME || !hasMember(t, memberId)) return refuse('not_in_group');
    if (demoWorld().closed) return refuse('closed');
    t.members = t.members.filter(function (m) {
      return m.id !== memberId;
    });
    t.removed.push({ id: memberId, by: ME, at: new Date(clock()).toISOString() });
    return Promise.resolve(demoGet(aid));
  }

  function cleanCode(text: string) {
    return window.TeamData.cleanCode(text);
  }

  return {
    get: function (aid: string) {
      return Promise.resolve(demoGet(aid));
    },
    start: demoStart,
    join: demoJoin,
    leave: demoLeave,
    remove: demoRemove,
    /** Every piece starts again from a preset; null forgets the world (a new student). */
    reset: function (preset: string | null) {
      world = preset ? makeWorld(preset) : null;
    },
    setClock: function (fn: () => number) {
      clock = fn;
    },
    world: function () {
      return demoWorld();
    },
  };
})();

window.TeamDataDemo = TeamDataDemo; // bridge until the classic files that read it import it
