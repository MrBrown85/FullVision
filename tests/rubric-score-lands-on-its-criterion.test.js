/**
 * A rubric score always lands on the criterion the teacher scored.
 *
 * A criterion added offline has no server id until its rubric's save lands. upsert_rubric answers with the
 * rubric's id only, so the new criterion's id is read back from the rubric tables afterwards, and a score
 * waiting on the criterion is sent with that id.
 *
 * The bug (Dec 11, 2026, found by the review of PR #2634): the read paired each new criterion with the row in
 * the same place in the rubric as the server held it at the time of the read. After a reload, a later save of
 * the rubric that no longer had the new criterion could land first, and the score was written onto whichever
 * criterion then sat in that place: a criterion added in its stead, or one the teacher had scored already,
 * whose score it overwrote (upsert_rubric_score takes no key and overwrites by student, piece and criterion).
 *
 * The rule (shared/rubric-rows-as-sent.ts): a new row is matched against what the save that made it sent,
 * never against the rubric as it is now. A score on a criterion the teacher removed before it landed goes with
 * the criterion, as its scores would. When the rubric changed some other way after the save, no row is
 * certain: the score waits on the failed list, where the sync dot shows it, and lands on nothing.
 *
 * Each test saves offline, scores, reloads (new module state, the same storage) where the steps say so, saves
 * again, reconnects, and reads what a small model of the server holds.
 */
import { appScript, appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { settle } from './helpers/fake-supabase.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appScript(resolve(root, 'shared/offline-queue.ts'));
// The read-back keeps the reads it has begun, and the ones it owes, in its module's own memory: a reload starts anew.
const READ_BACK_SOURCE = '(function () {' + appSource(resolve(root, 'shared/rubric-rows-as-sent.ts')) + '\n})();';

const CID = '11111111-1111-4111-8111-111111111111';
const ENR = '22222222-2222-4222-8222-222222222222';
const WORK = '99999999-9999-4999-8999-9999999999a0';
const LAB = '66666666-6666-4666-8666-666666666661';
// Saved criteria. Their ids sort after the ones the model gives new rows, as a real uuid may.
const METHOD = 'ffffffff-6666-4666-8666-66666666c001';
const ANALYSIS = 'ffffffff-6666-4666-8666-66666666c002';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function setOnline(value) {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get() {
      return value;
    },
  });
}

/* ── The server: rubrics, their criteria and checkboxes, and the scores on them ── */

function makeServer() {
  var seq = 0;
  var answers = {}; // idempotency key → the answer given the first time
  var beforeRead = []; // run once, as the next read of the criterion table arrives

  function newId() {
    seq += 1;
    return 'aaaaaaaa-0000-4000-8000-' + String(seq).padStart(12, '0');
  }
  function refuse(code, message) {
    return { data: null, error: { code: code, message: message } };
  }
  function criterionById(id) {
    var hit = null;
    Object.keys(srv.rubrics).forEach(rid => {
      srv.rubrics[rid].criteria.forEach(c => {
        if (c.id === id) hit = c;
      });
    });
    return hit;
  }
  function checkById(id) {
    var hit = null;
    Object.keys(srv.rubrics).forEach(rid => {
      srv.rubrics[rid].criteria.forEach(c => {
        (c.checks || []).forEach(k => {
          if (k.id === id) hit = k;
        });
      });
    });
    return hit;
  }
  // A criterion or checkbox deleted takes its scores and ticks with it (on delete cascade).
  function cascade() {
    Object.keys(srv.scores).forEach(key => {
      if (!criterionById(key.split(':')[2])) delete srv.scores[key];
    });
    Object.keys(srv.ticks).forEach(key => {
      if (!checkById(key.split(':')[2])) delete srv.ticks[key];
    });
  }

  function apply(name, p) {
    var bad = [p.p_id, p.p_rubric_id, p.p_criterion_id, p.p_check_id, p.p_enrollment_id, p.p_assessment_id]
      .concat((p.p_criteria || []).flatMap(c => [c.id].concat((c.checks || []).map(k => k.id))))
      .filter(id => id != null && !UUID.test(id));
    if (bad.length) return refuse('22P02', 'invalid input syntax for type uuid: ' + bad[0]);

    if (name === 'upsert_rubric') {
      var rubric = p.p_id ? srv.rubrics[p.p_id] : null;
      if (p.p_id && !rubric) return refuse('P0002', 'rubric not found');
      if (!rubric) {
        rubric = { id: newId(), course_id: p.p_course_id, created_at: new Date(Date.now() + seq).toISOString() };
        rubric.criteria = [];
        srv.rubrics[rubric.id] = rubric;
      }
      var mine = rubric.criteria.map(c => c.id);
      if (p.p_criteria.some(c => c.id && mine.indexOf(c.id) < 0)) return refuse('P0002', 'criterion not found');
      rubric.name = p.p_name;
      rubric.criteria = p.p_criteria.map(c => ({
        id: c.id || newId(),
        name: c.name,
        display_order: c.display_order,
        checks: (c.checks || []).map(k => ({
          id: k.id || newId(),
          level: k.level,
          label: k.label,
          display_order: k.display_order,
        })),
      }));
      cascade();
      return { data: rubric.id, error: null };
    }
    if (name === 'delete_rubric') {
      if (!srv.rubrics[p.p_id]) return refuse('P0002', 'rubric not found');
      delete srv.rubrics[p.p_id];
      cascade();
      return { data: null, error: null };
    }
    if (name === 'upsert_rubric_score') {
      if (!criterionById(p.p_criterion_id)) return refuse('23503', 'criterion is not present in table "criterion"');
      srv.scores[[p.p_enrollment_id, p.p_assessment_id, p.p_criterion_id].join(':')] = p.p_value;
      return { data: newId(), error: null };
    }
    if (name === 'set_rubric_check') {
      if (!checkById(p.p_check_id)) return refuse('23503', 'check is not present in table "criterion_check"');
      var key = [p.p_enrollment_id, p.p_assessment_id, p.p_check_id].join(':');
      if (p.p_on) srv.ticks[key] = true;
      else delete srv.ticks[key];
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }

  function table(name) {
    if (name === 'criterion') beforeRead.splice(0).forEach(run => run());
    if (name === 'rubric') {
      return Object.keys(srv.rubrics).map(id => {
        var r = srv.rubrics[id];
        return { id: r.id, course_id: r.course_id, name: r.name, created_at: r.created_at };
      });
    }
    if (name === 'criterion') {
      return Object.keys(srv.rubrics).flatMap(id =>
        srv.rubrics[id].criteria.map(c => ({
          id: c.id,
          rubric_id: id,
          name: c.name,
          weight: 1,
          display_order: c.display_order,
        })),
      );
    }
    if (name === 'criterion_check') {
      return Object.keys(srv.rubrics).flatMap(id =>
        srv.rubrics[id].criteria.flatMap(c =>
          (c.checks || []).map(k => ({
            id: k.id,
            criterion_id: c.id,
            level: k.level,
            label: k.label,
            display_order: k.display_order,
          })),
        ),
      );
    }
    return [];
  }

  var srv = {
    calls: [],
    refused: [],
    rubrics: {},
    scores: {}, // 'enrollment:assessment:criterion' → value
    ticks: {}, // 'enrollment:assessment:check' → true
    // Something else changes the rubric after a save lands and before its criteria are read back.
    changeBeforeRead(run) {
      beforeRead.push(run);
    },
    rpc(name, params) {
      params = structuredClone(params || {});
      srv.calls.push({ name: name, params: params });
      var key = params.p_idempotency_key;
      var answer;
      if (key && answers[key]) answer = answers[key];
      else {
        answer = apply(name, params);
        if (answer.error) srv.refused.push({ name: name, params: params, error: answer.error });
        else if (key) answers[key] = answer;
      }
      return Promise.resolve(structuredClone(answer));
    },
    from(name) {
      var filters = [];
      return {
        select() {
          return this;
        },
        eq(column, value) {
          filters.push(row => row[column] === value);
          return this;
        },
        in(column, values) {
          filters.push(row => values.includes(row[column]));
          return this;
        },
        then(res, rej) {
          var rows = table(name).filter(row => filters.every(f => f(row)));
          return Promise.resolve({ data: structuredClone(rows), error: null }).then(res, rej);
        },
      };
    },
  };
  return srv;
}

/* ── The page ───────────────────────────────────────────────────────────── */

var TABS = [];

// A reload: the copy that was current gives up the queue and a new one takes it. New memory, the same
// localStorage; offline until the test says.
function loadQueueModule() {
  setOnline(false);
  runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
  TABS.push(window.v2Queue);
  return window.v2Queue;
}

const ORIGINAL_QUEUE = loadQueueModule();

function resetSession() {
  Object.keys(_cache).forEach(function (field) {
    if (_cache[field] && typeof _cache[field] === 'object' && field !== 'courses' && field !== 'config') {
      _cache[field] = {};
    }
  });
  _rubricSaveQueue = {};
  _serverState = {};
  Object.keys(_listSaves).forEach(key => delete _listSaves[key]);
  // A new page owes no read-backs: the module's own memory starts anew.
  runInThisContext(READ_BACK_SOURCE, { filename: 'shared/rubric-rows-as-sent.ts' });
  _idRekeys = {};
  _localWrites = {};
  _refreshState = {};
  _pendingSyncs = 0;
  _pendingLocalCids.clear();
  _idmapRaw = null;
  _idmapCache = null;
  _outboxConfigured = false;
}

function reloadPage() {
  resetSession();
  var queue = loadQueueModule();
  _outbox();
  return queue;
}

// Reconnect and let everything go. A write freed by a landing save goes on a later turn: a rubric's new
// criteria are read back first, in several reads.
async function reconnect(queue) {
  setOnline(true);
  for (var i = 0; i < 8; i++) {
    await queue.flush();
    await settle(40);
    if (!queue.stats().queued) break;
  }
}

var server;
var originalShowSyncToast;
var originalGetSupabase;
var originalUseSupabase;

beforeEach(() => {
  TABS.forEach(tab => tab.release());
  TABS = [ORIGINAL_QUEUE];
  window.v2Queue = ORIGINAL_QUEUE;
  ORIGINAL_QUEUE.claim();
  localStorage.clear();
  resetSession();
  server = makeServer();
  originalGetSupabase = globalThis.getSupabase;
  originalUseSupabase = _useSupabase;
  globalThis.getSupabase = () => server;
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-uuid';
  COURSES = {};
  originalShowSyncToast = globalThis.showSyncToast;
  globalThis.showSyncToast = () => {};
  setOnline(true);
  window.v2Queue.clear();
});

afterEach(async () => {
  setOnline(false);
  await settle(2);
  window.v2Queue.clear();
  window.v2Queue = ORIGINAL_QUEUE;
  window.v2Queue.clear();
  await settle(5);
  globalThis.showSyncToast = originalShowSyncToast;
  globalThis.getSupabase = originalGetSupabase;
  _useSupabase = originalUseSupabase;
  setOnline(false);
});

/* ── The teacher's steps ────────────────────────────────────────────────── */

function crit(id, name, checks) {
  return { id: id, name: name, tagIds: [], levels: {}, weight: 1, checks: checks || [] };
}

// Lab Report, which the server has, with these criteria and a score on each (name → level).
function savedLab(criteria, scores) {
  server.rubrics[LAB] = {
    id: LAB,
    course_id: CID,
    name: 'Lab Report',
    created_at: '2026-09-01T00:00:00.000Z',
    criteria: criteria.map((c, i) => ({ id: c.id, name: c.name, display_order: i, checks: [] })),
  };
  Object.keys(scores || {}).forEach(name => {
    var c = criteria.find(row => row.name === name);
    server.scores[[ENR, WORK, c.id].join(':')] = scores[name];
  });
  // As a class load leaves it: each criterion with the place the server gave it.
  var list = [{ id: LAB, name: 'Lab Report', criteria: criteria.map((c, i) => Object.assign({ displayOrder: i }, c)) }];
  _cache.rubrics[CID] = structuredClone(list);
  localStorage.setItem('gb-rubrics-' + CID, JSON.stringify(list));
  _rememberServerState('rubrics', CID, structuredClone(list));
}

// The rubric as the device holds it now: a copy to edit, as the editor makes one.
function onDevice(id) {
  return structuredClone(getRubrics(CID).find(r => r.id === id));
}

function saveLab(criteria) {
  var lab = onDevice(LAB);
  lab.criteria = criteria;
  var others = getRubrics(CID).filter(r => r.id !== LAB);
  return saveRubrics(CID, structuredClone(others.concat([lab])));
}

function deviceCrit(name) {
  return getRubrics(CID)
    .flatMap(r => r.criteria)
    .find(c => c.name === name);
}

// Score the student on a criterion, as the grader does: by the id the device has for it.
function score(name, level) {
  _writeRpc('upsert_rubric_score', {
    p_enrollment_id: ENR,
    p_assessment_id: WORK,
    p_criterion_id: deviceCrit(name).id,
    p_value: level,
  });
}

// Every score the server holds for the student on the piece, by the name of its criterion.
function serverScores() {
  var out = {};
  Object.keys(server.scores).forEach(key => {
    var id = key.split(':')[2];
    Object.keys(server.rubrics).forEach(rid => {
      server.rubrics[rid].criteria.forEach(c => {
        if (c.id === id) out[c.name] = server.scores[key];
      });
    });
  });
  return out;
}

function serverCriteria(rubricId) {
  var rubric = server.rubrics[rubricId];
  return rubric.criteria
    .slice()
    .sort((a, b) => Number(a.display_order || 0) - Number(b.display_order || 0))
    .map(c => c.name);
}

function rubricByName(name) {
  return Object.keys(server.rubrics)
    .map(id => server.rubrics[id])
    .find(r => r.name === name);
}

// Nothing waiting, nothing failed, nothing refused.
function expectAllLanded(queue) {
  expect(queue.stats().queued).toBe(0);
  expect(queue.deadLetter()).toEqual([]);
  expect(server.refused).toEqual([]);
}

/* ── A rubric the server has ────────────────────────────────────────────── */

describe('a criterion added offline to a saved rubric, scored, then changed after a reload', () => {
  // Offline: add Plan, Save, score a student on Plan; close and reopen the app, still offline; remove Plan,
  // add Evidence, Save; reconnect.
  it('does not put the Plan score on Evidence', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Method'), crit('critEVID', 'Evidence')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence']);
    expect(serverScores()).toEqual({ Method: 2 });
    expectAllLanded(queue);
  });

  // Offline: add Plan above Method, Save, score Plan; reopen; remove Plan, Save; reconnect.
  it('does not overwrite the Method score with the Plan score when Plan was above it', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([crit('critPLAN', 'Plan'), deviceCrit('Method')]);
    await settle();
    score('Plan', 1);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Method')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Method']);
    expect(serverScores()).toEqual({ Method: 2 });
    expectAllLanded(queue);
  });

  // Offline: add Plan between Method and Analysis, Save, score Plan; reopen; put Evidence where Plan was
  // (remove Plan, add Evidence, move it up), Save; reconnect.
  it('does not put a score on a criterion inserted mid-list in its place', async () => {
    savedLab([crit(METHOD, 'Method'), crit(ANALYSIS, 'Analysis')], { Method: 2, Analysis: 3 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan'), deviceCrit('Analysis')]);
    await settle();
    score('Plan', 4);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Method'), crit('critEVID', 'Evidence'), deviceCrit('Analysis')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence', 'Analysis']);
    expect(serverScores()).toEqual({ Method: 2, Analysis: 3 });
    expectAllLanded(queue);
  });

  // Offline: add Plan at the top, Save, score Plan; reopen; remove Plan and move Analysis above Method, Save;
  // reconnect.
  it('does not overwrite another score when the rest were reordered', async () => {
    savedLab([crit(METHOD, 'Method'), crit(ANALYSIS, 'Analysis')], { Method: 2, Analysis: 3 });
    setOnline(false);
    saveLab([crit('critPLAN', 'Plan'), deviceCrit('Method'), deviceCrit('Analysis')]);
    await settle();
    score('Plan', 1);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Analysis'), deviceCrit('Method')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Analysis', 'Method']);
    expect(serverScores()).toEqual({ Method: 2, Analysis: 3 });
    expectAllLanded(queue);
  });

  // Offline: add Plan, Save, score Plan; reopen; move Plan above Method (kept), Save; reconnect.
  it('puts the score on Plan when Plan was kept and moved', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Plan'), deviceCrit('Method')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Plan', 'Method']);
    expect(serverScores()).toEqual({ Method: 2, Plan: 3 });
    expectAllLanded(queue);
  });

  // Offline: add Plan, Save, score Plan; reopen; rename it Planning, Save; reconnect.
  it('puts the score on the criterion when it was renamed', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();

    var queue = reloadPage();
    saveLab([deviceCrit('Method'), Object.assign(deviceCrit('Plan'), { name: 'Planning' })]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Planning']);
    expect(serverScores()).toEqual({ Method: 2, Planning: 3 });
    expectAllLanded(queue);
  });

  it('puts the score on Plan with no reload, then removes it with Plan', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();
    saveLab([deviceCrit('Method'), crit('critEVID', 'Evidence')]);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence']);
    expect(serverScores()).toEqual({ Method: 2 });
    expectAllLanded(window.v2Queue);
  });
});

/* A rubric save that waits on the removed criterion's id still makes the criteria added after it. Dropping that
   save with the criterion took them, and the scores on them, with nothing on the failed list. */
describe('a criterion removed while a later save, with another new criterion, waits on it', () => {
  // Offline: add Plan, Save; reopen; add Evidence, Save, score Evidence and Plan; (reopen;) remove Plan, Save;
  // reconnect.
  async function steps(reopenAgain) {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    reloadPage();
    saveLab([deviceCrit('Method'), deviceCrit('Plan'), crit('critEVID', 'Evidence')]);
    await settle();
    score('Evidence', 3);
    score('Plan', 1);
    await settle();
    if (reopenAgain) reloadPage();
    saveLab([deviceCrit('Method'), deviceCrit('Evidence')]);
    await settle();
  }

  for (const reopenAgain of [false, true]) {
    it('keeps the score on the other criterion' + (reopenAgain ? ', with a second reopen' : ''), async () => {
      await steps(reopenAgain);
      await reconnect(window.v2Queue);

      expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence']);
      expect(getRubrics(CID)[0].criteria.map(c => c.name)).toEqual(['Method', 'Evidence']);
      expect(serverScores()).toEqual({ Method: 2, Evidence: 3 });
      expectAllLanded(window.v2Queue);
    });
  }

  // The read cannot say which row Plan is, because the rubric changed elsewhere first. The save that waits on
  // Plan must not go with it.
  it('keeps it when the removed criterion’s own row could not be matched', async () => {
    await steps(true);
    server.changeBeforeRead(() => {
      server.rubrics[LAB].criteria[1].name = 'Plan (renamed elsewhere)';
    });
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence']);
    expect(serverScores()).toEqual({ Method: 2, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });

  it('keeps it on a rubric made in the same offline spell, with a second reopen', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    var lab = onDevice(LAB);
    var debate = criteria => saveRubrics(CID, structuredClone([lab, { id: 'rubDEBATE', name: 'Debate', criteria }]));
    debate([crit('critPLAN', 'Plan')]);
    await settle();
    reloadPage();
    debate([deviceCrit('Plan'), crit('critEVID', 'Evidence')]);
    await settle();
    score('Evidence', 3);
    score('Plan', 1);
    await settle();
    reloadPage();
    debate([deviceCrit('Evidence')]);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Evidence']);
    expect(getRubrics(CID)[1].criteria.map(c => c.name)).toEqual(['Evidence']);
    expect(serverScores()).toEqual({ Method: 2, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });
});

describe('a criterion duplicated offline and scored', () => {
  // ··· Duplicate puts a copy under the criterion with the criterion's own place number; the server sorts two
  // rows in one place by id, which may put the copy first.
  it('puts the score on the copy, not on the criterion it was copied from', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    var method = deviceCrit('Method');
    saveLab([method, Object.assign(structuredClone(method), { id: 'critCOPY', name: 'Method (Copy)' })]);
    await settle();
    score('Method (Copy)', 4);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Method', 'Method (Copy)']);
    expect(serverScores()).toEqual({ Method: 2, 'Method (Copy)': 4 });
    expectAllLanded(window.v2Queue);
  });
});

describe('criteria reordered offline', () => {
  // Move Down on Method: the server keeps the order the teacher left.
  it('keeps the new order on the server', async () => {
    savedLab([crit(METHOD, 'Method'), crit(ANALYSIS, 'Analysis')], { Method: 2, Analysis: 3 });
    saveLab([deviceCrit('Analysis'), deviceCrit('Method')]);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Analysis', 'Method']);
    expect(serverScores()).toEqual({ Method: 2, Analysis: 3 });
    expectAllLanded(window.v2Queue);
  });
});

describe('a saved rubric changed elsewhere between its save and the read of its new criteria', () => {
  // Another device put its own criterion where Plan was, after this device's save landed.
  it('lands the score on no criterion, and shows it on the failed list', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();
    server.changeBeforeRead(() => {
      server.rubrics[LAB].criteria[1] = { id: 'bbbbbbbb-0000-4000-8000-000000000001', name: 'Other', display_order: 1 };
    });
    await reconnect(window.v2Queue);

    expect(serverScores()).toEqual({ Method: 2 });
    expect(server.calls.filter(c => c.name === 'upsert_rubric_score')).toEqual([]);
    expect(window.v2Queue.deadLetter().map(e => e.endpoint)).toEqual(['upsert_rubric_score']);
  });
});

describe('the class read from the server between a save and the read of its new criteria', () => {
  // The device then holds Plan under its server id: not there by its local id, and not removed.
  it('lands the score on Plan', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();
    server.changeBeforeRead(() => {
      var list = getRubrics(CID);
      list[0].criteria[1].id = server.rubrics[LAB].criteria[1].id;
      localStorage.setItem('gb-rubrics-' + CID, JSON.stringify(list));
    });
    await reconnect(window.v2Queue);

    expect(serverScores()).toEqual({ Method: 2, Plan: 3 });
    expectAllLanded(window.v2Queue);
  });
});

/* In one page the saves of a list wait for one another in memory, so a criterion can be added, and scored, before
   the save in front of it has gone. That save must not answer for it: it never sent it. */
describe('saved again in the same page before the first save has gone', () => {
  // Make Debate with Rebuttal, Save; at once add Claim above it, Save; score Claim and Rebuttal.
  it('puts each score on its own criterion, for a new rubric', async () => {
    _rememberServerState('rubrics', CID, []);
    var debate = criteria => saveRubrics(CID, [{ id: 'rubDEBATE', name: 'Debate', criteria }]);
    debate([crit('critREB', 'Rebuttal')]);
    debate([crit('critCLAIM', 'Claim'), crit('critREB', 'Rebuttal')]);
    score('Claim', 3);
    score('Rebuttal', 1);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Claim', 'Rebuttal']);
    expect(serverScores()).toEqual({ Claim: 3, Rebuttal: 1 });
    expectAllLanded(window.v2Queue);
  });

  // The same, with the second save made while the first is out and its new criterion's id is still being read back.
  it('puts the score on its own criterion, added while the first save’s answer was on its way', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    saveLab([crit('critPLAN', 'Plan'), deviceCrit('Method')]);
    while (!server.calls.length) await settle(1);
    saveLab([deviceCrit('Plan'), crit('critDATA', 'Data'), deviceCrit('Method')]);
    score('Data', 4);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Plan', 'Data', 'Method']);
    expect(serverScores()).toEqual({ Method: 2, Data: 4 });
    expectAllLanded(window.v2Queue);
  });

  // Make Debate, Save; score it; edit another rubric twice before Debate's id is back: Debate is made once, and
  // the score on it stays.
  it('makes a new rubric once, however many saves were waiting behind it', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    var lab = onDevice(LAB);
    var debate = { id: 'rubDEBATE', name: 'Debate', criteria: [crit('critPLAN', 'Plan')] };
    var save = name => saveRubrics(CID, structuredClone([Object.assign({}, lab, { name: name }), debate]));
    save('Lab Report');
    score('Plan', 3);
    save('Lab Report 2');
    save('Lab Report 3');
    await settle();
    await reconnect(window.v2Queue);

    expect(Object.keys(server.rubrics).map(id => server.rubrics[id].name)).toEqual(['Lab Report 3', 'Debate']);
    expect(serverScores()).toEqual({ Method: 2, Plan: 3 });
    expectAllLanded(window.v2Queue);
  });

  // Offline: add Plan, Save; swap it for Data, Save; swap Method for Evidence, Save; score Evidence; reconnect.
  it('puts the score on its own criterion, on a saved rubric', async () => {
    savedLab([crit(METHOD, 'Method')], {});
    setOnline(false);
    saveLab([crit('critPLAN', 'Plan'), deviceCrit('Method')]);
    await settle();
    saveLab([crit('critDATA', 'Data'), deviceCrit('Plan')]);
    await settle();
    saveLab([deviceCrit('Data'), crit('critEVID', 'Evidence')]);
    await settle();
    score('Evidence', 3);
    score('Data', 1);
    await settle();
    await reconnect(window.v2Queue);

    expect(serverCriteria(LAB)).toEqual(['Data', 'Evidence']);
    expect(serverScores()).toEqual({ Data: 1, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });
});

/* A new criterion's id is read back in several round trips after its rubric's save lands. A save made in that time
   names the row by its local id and waits for the read, as it waits for the save itself. Taken as new again, the
   row went under the landed save's record, and the read then looked for it in the wrong place. */
describe('saved again after a reopen, while the new criteria’s ids are still being read back', () => {
  const debate = () => onDeviceNamed('Debate');
  const onDeviceNamed = name => structuredClone(getRubrics(CID).find(r => r.name === name));
  const saveDebate = criteria => saveRubrics(CID, [Object.assign(debate(), { criteria: criteria })]);
  // Reads that take this many turns each, or fail, or never answer.
  function reads(how) {
    var from = server.from.bind(server);
    server.from = function (name) {
      var b = from(name);
      var then = b.then.bind(b);
      b.then = function (res, rej) {
        if (how.hang) return new Promise(() => {});
        if (how.fail > 0) {
          how.fail -= 1;
          return settle(2).then(() => res({ data: null, error: { message: 'network: failed to fetch' } }));
        }
        return settle(how.turns || 0).then(() => then(res, rej));
      };
      return b;
    };
    return how;
  }
  // Offline: make Debate with Claim, Plan and Data, Save, score all three; reopen; reconnect; its save lands.
  async function madeScoredAndSent(how) {
    _rememberServerState('rubrics', CID, []);
    setOnline(false);
    saveRubrics(CID, [
      {
        id: 'rubDEBATE',
        name: 'Debate',
        criteria: [crit('critC', 'Claim'), crit('critP', 'Plan'), crit('critD', 'Data')],
      },
    ]);
    await settle();
    score('Claim', 2);
    score('Plan', 1);
    score('Data', 4);
    await settle();
    reloadPage();
    reads(how);
    setOnline(true);
    window.v2Queue.flush();
    while (!server.calls.some(c => c.name === 'upsert_rubric')) await settle(1);
    await settle(3);
    expect(_isUuid(deviceCrit('Plan').id)).toBe(false); // the read is still out
  }
  async function allSent() {
    for (var i = 0; i < 6; i++) await reconnect(window.v2Queue);
  }

  it('keeps every score when a criterion is renamed', async () => {
    await madeScoredAndSent({ turns: 6 });
    saveDebate([deviceCrit('Claim'), Object.assign(deviceCrit('Plan'), { name: 'Planning' }), deviceCrit('Data')]);
    await allSent();

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Claim', 'Planning', 'Data']);
    expect(serverScores()).toEqual({ Claim: 2, Planning: 1, Data: 4 });
    expectAllLanded(window.v2Queue);
  });

  it('keeps every score when they are reordered and one is added and scored', async () => {
    await madeScoredAndSent({ turns: 6 });
    saveDebate([deviceCrit('Data'), crit('critE', 'Evidence'), deviceCrit('Claim'), deviceCrit('Plan')]);
    score('Evidence', 3);
    await allSent();

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Data', 'Evidence', 'Claim', 'Plan']);
    expect(serverScores()).toEqual({ Claim: 2, Plan: 1, Data: 4, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });

  // The waiting save must not wait for a read that will not come.
  for (const fails of [1, 4]) {
    it('lets the save go when the read fails ' + (fails > 1 ? fails + ' times' : 'once'), async () => {
      await madeScoredAndSent({ turns: 2, fail: fails });
      saveDebate([deviceCrit('Data'), crit('critE', 'Evidence'), deviceCrit('Claim'), deviceCrit('Plan')]);
      score('Evidence', 3);
      await allSent();

      expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Data', 'Evidence', 'Claim', 'Plan']);
      expect(serverScores()).toEqual({ Claim: 2, Plan: 1, Data: 4, Evidence: 3 });
      expectAllLanded(window.v2Queue);
    });
  }

  // The removed criterion is on no rubric any more, so the next page cannot look its rubric up by it.
  it('keeps the other scores when a criterion was removed and the app closed during the read', async () => {
    var how = { hang: true };
    await madeScoredAndSent(how);
    saveDebate([deviceCrit('Plan'), deviceCrit('Data')]);
    await settle();
    reloadPage();
    how.hang = false;
    await allSent();

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Plan', 'Data']);
    expect(serverScores()).toEqual({ Plan: 1, Data: 4 });
    expectAllLanded(window.v2Queue);
  });

  for (const savedAgain of [true, false]) {
    it('lets ' + (savedAgain ? 'the save' : 'the scores') + ' go when the app closes during the read', async () => {
      var how = { hang: true };
      await madeScoredAndSent(how);
      if (savedAgain) {
        saveDebate([deviceCrit('Data'), crit('critE', 'Evidence'), deviceCrit('Claim'), deviceCrit('Plan')]);
        score('Evidence', 3);
        await settle();
      }
      reloadPage();
      how.hang = false;
      await allSent();

      var names = savedAgain ? ['Data', 'Evidence', 'Claim', 'Plan'] : ['Claim', 'Plan', 'Data'];
      expect(serverCriteria(rubricByName('Debate').id)).toEqual(names);
      expect(serverScores()).toEqual(Object.assign({ Claim: 2, Plan: 1, Data: 4 }, savedAgain ? { Evidence: 3 } : {}));
      expect(getRubrics(CID)[0].criteria.every(c => _isUuid(c.id))).toBe(true);
      expectAllLanded(window.v2Queue);
    });
  }
});

/* ── A rubric made in the same offline spell ────────────────────────────── */

describe('a new rubric made offline, scored, then changed after a reload', () => {
  function saveDebate(criteria) {
    var others = getRubrics(CID).filter(r => r.name !== 'Debate');
    var debate = getRubrics(CID).find(r => r.name === 'Debate') || { id: 'rubDEBATE', name: 'Debate' };
    return saveRubrics(CID, structuredClone(others.concat([Object.assign({}, debate, { criteria: criteria })])));
  }

  // Offline: make Debate with Plan, Save, score Plan; reopen; replace Plan with Evidence, Save; reconnect.
  it('does not put the Plan score on Evidence', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveDebate([crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 3);
    await settle();

    var queue = reloadPage();
    saveDebate([crit('critEVID', 'Evidence')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Evidence']);
    expect(serverScores()).toEqual({ Method: 2 });
    expectAllLanded(queue);
  });

  // Offline: make Debate with Claim, Plan and Rebuttal, Save, score Claim and Plan; reopen; put Evidence where
  // Plan was, Save; reconnect.
  it('puts the Claim score on Claim and none on Evidence, with a criterion inserted mid-list', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveDebate([crit('critCLAIM', 'Claim'), crit('critPLAN', 'Plan'), crit('critREB', 'Rebuttal')]);
    await settle();
    score('Claim', 1);
    score('Plan', 4);
    await settle();

    var queue = reloadPage();
    saveDebate([deviceCrit('Claim'), crit('critEVID', 'Evidence'), deviceCrit('Rebuttal')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Claim', 'Evidence', 'Rebuttal']);
    expect(serverScores()).toEqual({ Method: 2, Claim: 1 });
    expectAllLanded(queue);
  });

  // Offline: make Debate with Plan and Claim, Save, score both; reopen; remove Plan and put Rebuttal above
  // Claim, Save; reconnect.
  it('puts the Claim score on Claim when the rest were reordered', async () => {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveDebate([crit('critPLAN', 'Plan'), crit('critCLAIM', 'Claim')]);
    await settle();
    score('Plan', 4);
    score('Claim', 1);
    await settle();

    var queue = reloadPage();
    saveDebate([crit('critREB', 'Rebuttal'), deviceCrit('Claim')]);
    await settle();
    await reconnect(queue);

    expect(serverCriteria(rubricByName('Debate').id)).toEqual(['Rebuttal', 'Claim']);
    expect(serverScores()).toEqual({ Method: 2, Claim: 1 });
    expectAllLanded(queue);
  });
});

/* ── Advanced Rubric checkboxes ─────────────────────────────────────────── */

describe('a checkbox added offline, ticked, then replaced after a reload', () => {
  function tick(label) {
    var check = deviceCrit('Method').checks.find(k => k.label === label);
    _writeRpc('set_rubric_check', { p_enrollment_id: ENR, p_assessment_id: WORK, p_check_id: check.id, p_on: true });
  }
  function serverTicks() {
    var out = [];
    Object.keys(server.ticks).forEach(key => {
      server.rubrics[LAB].criteria.forEach(c =>
        (c.checks || []).forEach(k => {
          if (k.id === key.split(':')[2]) out.push(k.label);
        }),
      );
    });
    return out;
  }

  it('does not tick the checkbox put in its place', async () => {
    savedLab([crit(METHOD, 'Method')], {});
    setOnline(false);
    var method = deviceCrit('Method');
    method.checks = [{ id: 'chkGOGGLES', level: 3, label: 'Goggles on', displayOrder: 0 }];
    saveLab([method]);
    await settle();
    tick('Goggles on');
    await settle();

    var queue = reloadPage();
    method = deviceCrit('Method');
    method.checks = [{ id: 'chkGLASS', level: 3, label: 'Handles glassware', displayOrder: 0 }];
    saveLab([method]);
    await settle();
    await reconnect(queue);

    expect(server.rubrics[LAB].criteria[0].checks.map(k => k.label)).toEqual(['Handles glassware']);
    expect(serverTicks()).toEqual([]);
    expectAllLanded(queue);
  });

  // Offline: add a checkbox, Save; reopen; add another, Save, tick both; (reopen;) remove the first, Save.
  for (const reopenAgain of [false, true]) {
    it('keeps the tick on the other checkbox' + (reopenAgain ? ', with a second reopen' : ''), async () => {
      savedLab([crit(METHOD, 'Method')], {});
      setOnline(false);
      var withChecks = checks => Object.assign(deviceCrit('Method'), { checks: checks });
      saveLab([withChecks([{ id: 'chkGOGGLES', level: 3, label: 'Goggles on', displayOrder: 0 }])]);
      await settle();
      reloadPage();
      var glass = { id: 'chkGLASS', level: 3, label: 'Handles glassware', displayOrder: 1 };
      saveLab([withChecks(deviceCrit('Method').checks.concat([glass]))]);
      await settle();
      tick('Handles glassware');
      tick('Goggles on');
      await settle();
      if (reopenAgain) reloadPage();
      saveLab([withChecks(deviceCrit('Method').checks.slice(1))]);
      await settle();
      await reconnect(window.v2Queue);

      expect(server.rubrics[LAB].criteria[0].checks.map(k => k.label)).toEqual(['Handles glassware']);
      expect(serverTicks()).toEqual(['Handles glassware']);
      expectAllLanded(window.v2Queue);
    });
  }

  it('ticks the checkbox when it was kept', async () => {
    savedLab([crit(METHOD, 'Method')], {});
    setOnline(false);
    var method = deviceCrit('Method');
    method.checks = [{ id: 'chkGOGGLES', level: 3, label: 'Goggles on', displayOrder: 0 }];
    saveLab([method]);
    await settle();
    tick('Goggles on');
    await settle();

    var queue = reloadPage();
    method = deviceCrit('Method');
    method.checks = method.checks.concat([{ id: 'chkGLASS', level: 3, label: 'Handles glassware', displayOrder: 1 }]);
    saveLab([method]);
    await settle();
    await reconnect(queue);

    expect(server.rubrics[LAB].criteria[0].checks.map(k => k.label)).toEqual(['Goggles on', 'Handles glassware']);
    expect(serverTicks()).toEqual(['Goggles on']);
    expectAllLanded(queue);
  });
});

/* ── The new app, which sends what waited and opens no class ────────────── */

describe('opened by the new app', () => {
  let fake;
  beforeEach(() => {
    fake = createFakeIndexedDB();
  });
  afterEach(() => {
    delete globalThis.indexedDB;
  });

  /** The page's own copy of the class is in fv-class-copies, as the old app left it, and nothing has read it. */
  async function openNewApp({ hasCopy = true } = {}) {
    const text = localStorage.getItem('gb-rubrics-' + CID);
    localStorage.removeItem('gb-rubrics-' + CID);
    if (hasCopy) {
      localStorage.setItem('gb-bundle-meta-' + CID, JSON.stringify({ store: { owner: 'teacher-uuid', version: 1 } }));
      await new Promise(done => {
        const ask = fake.indexedDB.open('fv-class-copies', 1);
        ask.onupgradeneeded = () => ['part', 'stamp'].forEach(name => ask.result.createObjectStore(name));
        ask.onsuccess = () => {
          const writing = ask.result.transaction(['part'], 'readwrite');
          writing.objectStore('part').put(text, [CID, 'rubrics']);
          writing.oncomplete = () => done(ask.result.close());
        };
      });
    }
    const queue = reloadPage();
    globalThis.indexedDB = fake.indexedDB; // the outbox here stays in localStorage
    await reconnect(queue);
  }
  /** Offline: Plan is added to the lab, and a student is scored on it and on Method. */
  async function scorePlan() {
    savedLab([crit(METHOD, 'Method')], { Method: 2 });
    setOnline(false);
    saveLab([deviceCrit('Method'), crit('critPLAN', 'Plan')]);
    await settle();
    score('Plan', 1);
    score('Method', 4);
    await settle();
  }
  const movedElsewhere = () =>
    server.changeBeforeRead(() => {
      server.rubrics[LAB].criteria[1].name = 'Plan (renamed elsewhere)';
    });

  for (const hasCopy of [true, false])
    it(`puts the score on Plan, ${hasCopy ? 'with' : 'without'} its copy of the class`, async () => {
      await scorePlan();
      await openNewApp({ hasCopy });

      expect(serverScores()).toEqual({ Method: 4, Plan: 1 });
      expectAllLanded(window.v2Queue);
    });

  for (const hasCopy of [true, false])
    it(`lets a score go with the criterion the teacher removed, ${hasCopy ? 'with' : 'without'} its copy`, async () => {
      await scorePlan();
      saveLab([deviceCrit('Method')]);
      await settle();
      await openNewApp({ hasCopy });

      expect(serverCriteria(LAB)).toEqual(['Method']);
      expect(serverScores()).toEqual({ Method: 4 });
      expectAllLanded(window.v2Queue);
    });

  it('says nothing failed when another criterion took the place of the one removed', async () => {
    await scorePlan();
    saveLab([deviceCrit('Method'), crit('critEVID', 'Evidence')]);
    await settle();
    score('Evidence', 3);
    await settle();
    await openNewApp();

    expect(serverScores()).toEqual({ Method: 4, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });

  it('keeps the scores behind a removed criterion that can’t be matched', async () => {
    await scorePlan();
    saveLab([deviceCrit('Method'), deviceCrit('Plan'), crit('critEVID', 'Evidence')]);
    await settle();
    score('Evidence', 3);
    saveLab([deviceCrit('Method'), deviceCrit('Evidence')]);
    await settle();
    movedElsewhere();
    await openNewApp();

    expect(serverCriteria(LAB)).toEqual(['Method', 'Evidence']);
    expect(serverScores()).toEqual({ Method: 4, Evidence: 3 });
    expectAllLanded(window.v2Queue);
  });

  for (const hasCopy of [true, false])
    it(`keeps a score it can’t place for the sync dot, ${hasCopy ? 'with' : 'without'} its copy`, async () => {
      await scorePlan();
      movedElsewhere();
      await openNewApp({ hasCopy });

      expect(serverScores()).toEqual({ Method: 4 });
      expect(window.v2Queue.deadLetter().map(e => e.endpoint)).toEqual(['upsert_rubric_score']);
    });
});
