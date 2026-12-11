/**
 * A student made offline (or just made, their create still in flight) put in a pair or a group before their create
 * lands (CLAUDE.md rule 6; docs/decisions/2026-12-02-offline-group-ids.md). The save_collab naming them waits on the
 * create in the outbox and goes with the server's id; the pieces on this device take the server's id in every list
 * without a new save; another tab sends nothing; member order never changes; a create that fails for good takes the
 * save with it into the dead letter, as a score write waiting on the student does.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, signIn, settle } from './helpers/pin-save-paths.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const CID = U(1);
const PAIR = U(31); // the new student in a pair, named first
const GRP = U(32); // in a group, apart on one row
const SEP = U(33); // in a group, Graded Separately
const EXC = U(34); // left out of the groups
const OTHER = U(35); // a group piece that never names them
const SOLO = U(36); // individual work
const RUB = U(45);
const NOTES = U(41);
const SIM = U(42);
const T1 = U(51);
const [S1, S2, S3, S4] = [101, 102, 103, 104].map(U);
const RUBRIC = {
  id: RUB,
  name: 'Jigsaw',
  criteria: [
    { id: NOTES, name: 'Notes', tagIds: [T1], levels: {} },
    { id: SIM, name: 'Simulation', tagIds: [T1], levels: {} },
  ],
};
const piece = (id, extra) => ({
  id,
  title: 'Piece ' + id.slice(-2),
  date: '2026-11-03',
  type: 'summative',
  tagIds: [T1],
  rubricId: RUB,
  collaboration: 'group',
  groups: [
    [S1, S2],
    [S3, S4],
  ],
  ...extra,
});
const LOCAL_PATTERN = /"s[A-Za-z0-9]+"|"local/; // a local-shaped id in a payload's text

let s;
let wasDemo;
let online;
const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
const stored = aid => getAssessments(CID).find(a => a.id === aid);
const queued = () => JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{}').entries || [];
const collabSent = () => s.fake.calls.filter(c => c.name === 'save_collab');

function seed() {
  seedClass(CID, {
    students: [S1, S2, S3, S4].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
    rubrics: [structuredClone(RUBRIC)],
    assessments: [
      piece(PAIR, { collaboration: 'pair', groups: undefined, pairs: [[S1, S2]] }),
      piece(GRP),
      piece(SEP),
      piece(EXC),
      piece(OTHER),
      piece(SOLO, { collaboration: 'individual', groups: undefined }),
    ],
  });
  _rememberServerState('students', CID, getStudents(CID));
  _rememberServerState('assessments', CID, getAssessments(CID));
}

/* Add a student the way the roster does: a local id, and create_student_and_enroll queued. */
function addStudent(first) {
  const list = getStudents(CID);
  const local = 's' + first + Date.now().toString(36);
  list.push({ id: local, firstName: first, lastName: 'New', designations: [], sortName: 'New ' + first });
  saveStudents(CID, list);
  return local;
}

/* Put the new student in a pair, a group (apart on Simulation), a group as Graded Separately, and the excluded list. */
function placeStudent(local) {
  const list = getAssessments(CID);
  const at = id => list.find(a => a.id === id);
  at(PAIR).pairs = [
    [local, S3],
    [S1, S2],
  ];
  Object.assign(at(GRP), {
    groups: [
      [S1, local, S2],
      [S3, S4],
    ],
    apart: { [local]: [SIM] },
  });
  Object.assign(at(SEP), {
    groups: [
      [S1, S2],
      [S3, local, S4],
    ],
    gradedSeparately: [local],
  });
  at(EXC).excludedStudents = [local];
  saveAssessments(CID, list);
}

const expectedConfigs = srv => ({
  [PAIR]: {
    pairs: [
      [srv, S3],
      [S1, S2],
    ],
  },
  [GRP]: {
    groups: [
      [S1, srv, S2],
      [S3, S4],
    ],
    apart: { [srv]: [SIM] },
  },
  [SEP]: {
    groups: [
      [S1, S2],
      [S3, srv, S4],
    ],
    gradedSeparately: [srv],
  },
  [EXC]: {
    groups: [
      [S1, S2],
      [S3, S4],
    ],
    excludedStudents: [srv],
  },
});

const configsOf = calls => Object.fromEntries(calls.map(c => [c.params.p_id, c.params.p_config]));
const serverIdOf = first => getStudents(CID).find(x => x.firstName === first).id;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  online = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
  wasDemo = window.isDemoMode;
  localStorage.clear();
  window.v2Queue.clear();
  s = signIn();
  window.isDemoMode = () => false;
  setOnline(true);
  seed();
});
afterEach(() => {
  window.v2Queue.clear();
  clearClass(CID);
  localStorage.clear();
  delete navigator.onLine;
  if (online) Object.defineProperty(Navigator.prototype, 'onLine', online);
  s.signOut();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe('a student made offline, put in pairs and groups before their create lands', () => {
  it('each save_collab waits on the create, goes after it, and carries only server ids, in the same order', async () => {
    setOnline(false);
    const local = addStudent('Nia');
    placeStudent(local);
    await settle();

    // Waiting on the create, with the local id, in the outbox only.
    const waiting = queued().filter(e => e.endpoint === 'save_collab');
    expect(waiting.map(e => e.payload.p_id).sort()).toEqual([PAIR, GRP, SEP, EXC].sort());
    waiting.forEach(e => expect(e.blocked_on).toEqual([local]));
    expect(s.fake.calls).toEqual([]);

    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();
    await window.v2Queue.flush();
    await settle();

    const srv = serverIdOf('Nia');
    expect(_isUuid(srv)).toBe(true);
    const names = s.fake.calls.map(c => c.name);
    const created = names.indexOf('create_student_and_enroll');
    expect(created).toBeGreaterThanOrEqual(0);
    s.fake.calls.forEach((c, i) => {
      if (c.name === 'save_collab') expect(i).toBeGreaterThan(created);
    });
    // One save per piece the teacher touched; nothing for OTHER or SOLO.
    expect(
      collabSent()
        .map(c => c.params.p_id)
        .sort(),
    ).toEqual([PAIR, GRP, SEP, EXC].sort());
    expect(configsOf(collabSent())).toEqual(expectedConfigs(srv));
    collabSent().forEach(c => expect(JSON.stringify(c.params.p_config)).not.toMatch(LOCAL_PATTERN));
    expect(queued()).toEqual([]);
  });

  it('the same while the create is in flight online', async () => {
    s.fake.hold();
    const local = addStudent('Oto');
    await settle();
    expect(s.fake.calls.map(c => c.name)).toEqual(['create_student_and_enroll']);
    placeStudent(local);
    await settle();
    expect(collabSent()).toEqual([]); // waiting on the create
    queued()
      .filter(e => e.endpoint === 'save_collab')
      .forEach(e => expect(e.blocked_on).toEqual([local]));

    await s.fake.release();
    await settle();
    await window.v2Queue.flush();
    await settle();

    const srv = serverIdOf('Oto');
    expect(configsOf(collabSent())).toEqual(expectedConfigs(srv));
    expect(collabSent()).toHaveLength(4);
  });

  it('after landing, the pieces on this device name the server id, member order kept, and nothing more is sent', async () => {
    setOnline(false);
    const local = addStudent('Pax');
    placeStudent(local);
    await settle();
    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();
    const srv = serverIdOf('Pax');
    const sentBefore = s.fake.calls.length;

    expect(stored(PAIR).pairs).toEqual([
      [srv, S3],
      [S1, S2],
    ]);
    expect(stored(GRP).groups).toEqual([
      [S1, srv, S2],
      [S3, S4],
    ]);
    expect(stored(GRP).apart).toEqual({ [srv]: [SIM] });
    expect(stored(SEP).groups[1]).toEqual([S3, srv, S4]);
    expect(stored(SEP).gradedSeparately).toEqual([srv]);
    expect(stored(EXC).excludedStudents).toEqual([srv]);
    expect(JSON.stringify(getAssessments(CID))).not.toContain(local);
    expect(JSON.stringify(_serverState.assessments[CID])).not.toContain(local);
    expect(localStorage.getItem('gb-assessments-' + CID)).not.toContain(local);

    // A save of the whole list finds nothing to send: the baseline moved with the cache.
    saveAssessments(CID, getAssessments(CID));
    await window.v2Queue.flush();
    await settle();
    expect(s.fake.calls.length).toBe(sentBefore);
  });

  it('after landing, the student is found in their group: a group mark copies to them, and their apart entry survives a save', async () => {
    setOnline(false);
    const local = addStudent('Quinn');
    placeStudent(local);
    await settle();
    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();
    const srv = serverIdOf('Quinn');

    expect(getCollabGroupOf(stored(GRP), srv).members).toEqual([S1, srv, S2]);
    expect(isLinkedGroupMember(CID, GRP, srv)).toBe(true);
    // Notes is the group's row: S1's mark copies to the new member. Simulation is their own.
    upsertScore(CID, S1, GRP, NOTES, 3, '2026-11-03', 'summative', '');
    const own = (getScores(CID)[srv] || []).filter(e => e.assessmentId === GRP);
    expect(own.map(e => [e.tagId, e.score])).toEqual([[NOTES, 3]]);
    upsertScore(CID, S1, GRP, SIM, 2, '2026-11-03', 'summative', '');
    expect((getScores(CID)[srv] || []).find(e => e.assessmentId === GRP && e.tagId === SIM)).toBeUndefined();

    // A later save of the piece (the teacher renames it) keeps the apart entry, here and in what is sent.
    const list = getAssessments(CID);
    list.find(a => a.id === GRP).groups = [
      [S1, srv, S2],
      [S4, S3],
    ];
    saveAssessments(CID, list);
    await window.v2Queue.flush();
    await settle();
    expect(stored(GRP).apart).toEqual({ [srv]: [SIM] });
    const last = collabSent()
      .filter(c => c.params.p_id === GRP)
      .pop();
    expect(last.params.p_config.apart).toEqual({ [srv]: [SIM] });
  });

  it('a group piece that does not name the new student sends nothing when they land (a guard against re-saving pieces)', async () => {
    const local = addStudent('Rae');
    // Only OTHER is saved while the create waits, and it does not name them.
    s.fake.hold();
    await settle();
    const list = getAssessments(CID);
    list.find(a => a.id === OTHER).groups = [
      [S2, S1],
      [S3, S4],
    ];
    saveAssessments(CID, list);
    await s.fake.release();
    await settle();
    await window.v2Queue.flush();
    await settle();
    expect(_isUuid(serverIdOf('Rae'))).toBe(true);
    expect(collabSent().map(c => c.params.p_id)).toEqual([OTHER]);
    expect(local).not.toBe(serverIdOf('Rae'));
  });
});

describe('another tab', () => {
  it('receiving the re-key sends nothing, and its copy holds the server id', async () => {
    const local = 'sOtherTab1';
    const srv = U(199);
    _cache.students[CID].push({ id: local, firstName: 'Sol', lastName: 'New' });
    // What this tab holds: the pieces as the other tab saved them, already its baseline.
    const list = getAssessments(CID);
    list.find(a => a.id === GRP).groups = [
      [S1, local, S2],
      [S3, S4],
    ];
    list.find(a => a.id === GRP).apart = { [local]: [SIM] };
    list.find(a => a.id === PAIR).pairs = [[local, S1]];
    _cache.assessments[CID] = list;
    _rememberServerState('assessments', CID, list);
    const shared = localStorage.getItem('gb-assessments-' + CID);

    _applyRemoteRekey({ cid: CID, kind: 'student', localId: local, serverId: srv });
    await settle();
    expect(s.fake.calls).toEqual([]);
    expect(queued()).toEqual([]);
    expect(stored(GRP).groups[0]).toEqual([S1, srv, S2]);
    expect(stored(GRP).apart).toEqual({ [srv]: [SIM] });
    expect(stored(PAIR).pairs).toEqual([[srv, S1]]);
    expect(JSON.stringify(_serverState.assessments[CID])).not.toContain(local);
    // The shared copy is the other tab's to write.
    expect(localStorage.getItem('gb-assessments-' + CID)).toBe(shared);
    saveAssessments(CID, getAssessments(CID));
    await settle();
    expect(s.fake.calls).toEqual([]);
  });
});

describe('another tab, a criterion made offline', () => {
  it('receiving the re-key saves nothing: no save_collab, and the shared copy (newer groups) is left alone', async () => {
    const LOCAL = 'sLocalCriterion9';
    const srv = U(48);
    const rubrics = getRubrics(CID);
    rubrics[0].criteria.push({ id: LOCAL, name: 'Reflection', tagIds: [T1], levels: {} });
    _cache.rubrics[CID] = rubrics;
    // This tab's memory: the piece before tab A changed its groups.
    const list = getAssessments(CID);
    list.find(a => a.id === GRP).eachStudent = [LOCAL];
    _cache.assessments[CID] = list;
    _rememberServerState('assessments', CID, list);
    // The shared copy as tab A left it: new groups, and the criterion already swapped.
    const newer = structuredClone(list);
    Object.assign(
      newer.find(a => a.id === GRP),
      {
        groups: [
          [S1, S3],
          [S2, S4],
        ],
        eachStudent: [srv],
      },
    );
    localStorage.setItem('gb-assessments-' + CID, JSON.stringify(newer));
    const shared = localStorage.getItem('gb-assessments-' + CID);

    _applyRemoteRekey({ cid: CID, kind: 'criterion', localId: LOCAL, serverId: srv });
    await settle();
    await window.v2Queue.flush();
    await settle();
    expect(s.fake.calls).toEqual([]);
    expect(queued()).toEqual([]);
    expect(localStorage.getItem('gb-assessments-' + CID)).toBe(shared);
    expect(stored(GRP).eachStudent).toEqual([srv]); // this tab's memory takes the swap
  });
});

describe('a create that fails for good', () => {
  it('takes the save_collab waiting on it into the dead letter, as it does a score write waiting on the student', async () => {
    setOnline(false);
    const local = addStudent('Tam');
    placeStudent(local);
    upsertScore(CID, local, SOLO, NOTES, 3, '2026-11-03', 'summative', '');
    await settle();
    const waiting = queued().filter(e => e.endpoint !== 'create_student_and_enroll');
    expect(waiting.map(e => e.endpoint)).toContain('upsert_rubric_score');
    waiting.forEach(e => expect(e.blocked_on).toEqual([local]));

    s.fake.on('create_student_and_enroll', () => ({ data: null, error: { code: 'P0001', message: 'rejected' } }));
    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();

    // Neither reached the server; both are in the dead letter, the score write and each save_collab alike.
    expect(s.fake.calls.map(c => c.name)).toEqual(['create_student_and_enroll']);
    const dead = window.v2Queue.deadLetter();
    const deadOf = name => dead.filter(e => e.endpoint === name);
    expect(deadOf('upsert_rubric_score')).toHaveLength(1);
    expect(
      deadOf('save_collab')
        .map(e => e.payload.p_id)
        .sort(),
    ).toEqual([PAIR, GRP, SEP, EXC].sort());
    expect(deadOf('save_collab')[0].last_error).toBe(deadOf('upsert_rubric_score')[0].last_error);
    expect(queued()).toEqual([]);
  });
});

describe('after a create fails for good', () => {
  it('the next save of the piece leaves the student out of every list, the rest in order; this device keeps its copy', async () => {
    setOnline(false);
    const local = addStudent('Vic');
    placeStudent(local);
    await settle();
    s.fake.on('create_student_and_enroll', () => ({ data: null, error: { code: 'P0001', message: 'rejected' } }));
    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();
    expect(collabSent()).toEqual([]);

    // The teacher reorders the groups on GRP and SEP, and the pair on PAIR.
    const list = getAssessments(CID);
    list.find(a => a.id === GRP).groups = [
      [S2, local, S1],
      [S4, S3],
    ];
    list.find(a => a.id === SEP).groups = [
      [S2, S1],
      [S4, local, S3],
    ];
    list.find(a => a.id === PAIR).pairs = [
      [S2, S1],
      [S3, local],
    ];
    saveAssessments(CID, list);
    await window.v2Queue.flush();
    await settle();

    collabSent().forEach(c => expect(JSON.stringify(c.params)).not.toContain(local));
    expect(configsOf(collabSent())).toEqual({
      [GRP]: {
        groups: [
          [S2, S1],
          [S4, S3],
        ],
      },
      [SEP]: {
        groups: [
          [S2, S1],
          [S4, S3],
        ],
        gradedSeparately: [],
      },
      [PAIR]: {
        pairs: [[S2, S1], [S3]],
      },
    });
    // This device keeps its own copy, the student included.
    expect(stored(GRP).groups[0]).toEqual([S2, local, S1]);
    expect(stored(GRP).apart).toEqual({ [local]: [SIM] });
    expect(stored(SEP).gradedSeparately).toEqual([local]);
    // The excluded list and a grade set aside under them are left out the same way.
    expect(
      _groupRowsSendable({
        groups: [[S1, S2]],
        excludedStudents: [local, S3],
        groupGradeAside: { [local]: { entries: [] }, [S1]: { entries: [] } },
      }),
    ).toEqual({ groups: [[S1, S2]], excludedStudents: [S3], groupGradeAside: { [S1]: { entries: [] } } });
  });
});

describe('Change Groups (change_groups)', () => {
  it('waits on a student whose create is pending, and goes after it with the server id, in order', async () => {
    setOnline(false);
    const local = addStudent('Wren');
    // The fake server answers with no groups, so the screen's promise refuses: only what is sent is read here.
    window.TeamRequestsLive.changeGroups(CID, GRP, [
      [local, S1],
      [S2, S3],
    ]).catch(() => {});
    await settle();
    const waiting = queued().filter(e => e.endpoint === 'change_groups');
    expect(waiting).toHaveLength(1);
    expect(waiting[0].blocked_on).toEqual([local]);

    setOnline(true);
    window.v2Queue.resume();
    await window.v2Queue.flush();
    await settle();
    await window.v2Queue.flush();
    await settle();
    const srv = serverIdOf('Wren');
    const names = s.fake.calls.map(c => c.name);
    expect(names.indexOf('change_groups')).toBeGreaterThan(names.indexOf('create_student_and_enroll'));
    expect(s.fake.calls.find(c => c.name === 'change_groups').params.p_groups).toEqual([
      [srv, S1],
      [S2, S3],
    ]);
  });
});

describe('the id walk on save_collab', () => {
  it('names every student in the config, and only students; a key already there keeps its value', () => {
    const seen = [];
    const config = {
      pairs: [['a', 'b']],
      groups: [['c', 'd']],
      excludedStudents: ['e'],
      gradedSeparately: ['f'],
      groupGradeAside: { g: { entries: [{ tagId: 'row1' }] }, h: { entries: [] } },
      apart: { i: ['row2'], g: ['row3'] },
      eachStudent: ['row4'],
      groupCount: 2,
    };
    const same = _collabStudentIds(config, (kind, id) => (seen.push(kind + ':' + id), id));
    expect(same).toBe(config);
    expect(seen.sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'g', 'h', 'i'].map(x => 'student:' + x));
    const moved = _collabStudentIds(config, (_k, id) => (id === 'h' ? 'g' : id === 'a' ? 'A' : id));
    expect(moved.pairs).toEqual([['A', 'b']]);
    expect(moved.groupGradeAside).toEqual({ g: { entries: [{ tagId: 'row1' }] } });
    expect(config.pairs).toEqual([['a', 'b']]); // the original is not changed
  });

  it('a direct send resolves a swap this page already knows; a pending create blocks it', () => {
    const local = 'sKnown1';
    (_idRekeys[CID] = _idRekeys[CID] || {})[local] = U(150);
    const params = { p_id: GRP, p_mode: 'groups', p_config: { groups: [[S1, local]], apart: { [local]: [SIM] } } };
    _applyKnownRekeys('save_collab', params);
    expect(params.p_config).toEqual({ groups: [[S1, U(150)]], apart: { [U(150)]: [SIM] } });
    const groups = { p_assessment_id: GRP, p_groups: [[local, S1]] };
    _applyKnownRekeys('change_groups', groups);
    expect(groups.p_groups).toEqual([[U(150), S1]]);
    delete _idRekeys[CID][local];

    setOnline(false);
    const pending = addStudent('Uma');
    expect(_blockedLocalIds('save_collab', { p_id: GRP, p_config: { gradedSeparately: [pending] } })).toEqual([
      pending,
    ]);
    expect(_blockedLocalIds('save_collab', { p_id: GRP, p_config: { groups: [[S1, S2]] } })).toEqual([]);
  });
});
