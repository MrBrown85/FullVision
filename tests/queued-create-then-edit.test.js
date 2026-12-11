/**
 * A record made offline, then edited after a reload, before its create has
 * reached the server.
 *
 * The bug (Dec 10, 2026): a unit, a category, a rubric or a learning-map row
 * saved again while its create still waited in the outbox was queued a
 * second time under the create's own entry id. Within one page load the
 * saves are chained, so it took a reload (or a tab opened later) to do it.
 * The outbox sent the first entry and dropped both, so the server kept the
 * first version and the sync dot showed nothing. A new rubric was worse: the
 * edit cancelled the queued create, and the writes waiting on the rubric
 * went with it.
 *
 * The rule (shared/data-map-helpers.js, _createQueued): while a record's create waits in
 * the outbox, its entry is never written to again. A later save of the
 * record is its own entry, with its own idempotency key, naming the record
 * by its local id; it waits on that id and is re-keyed when the create lands.
 *
 * Each test queues a create offline, reloads (new module state, the same
 * storage), edits, reconnects, and reads what a small model of the server
 * holds: the latest version, once, with nothing left in the outbox and
 * nothing in the failed list. The model replays an idempotency key it has
 * seen, as fv_idem_check does, and refuses an id that is not a uuid.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { settle } from './helpers/fake-supabase.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appSource(resolve(root, 'shared/offline-queue.js'));

const CID = '11111111-1111-4111-8111-111111111111';
const ENR_Y = '22222222-2222-4222-8222-222222222222';
const STU_Y = '33333333-3333-4333-8333-333333333333';
const TAG1 = '77777777-7777-4777-8777-777777777777';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function setOnline(value) {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get() {
      return value;
    },
  });
}

/* ── The server ─────────────────────────────────────────────────────────── */

// The table each plain upsert writes, and the param that holds its name.
const UPSERTS = {
  upsert_module: ['module', 'p_name'],
  upsert_subject: ['subject', 'p_name'],
  upsert_competency_group: ['group', 'p_name'],
  upsert_section: ['section', 'p_name'],
  upsert_tag: ['tag', 'p_label'],
};

function makeServer() {
  var seq = 0;
  var answers = {}; // idempotency key → the answer given the first time
  var lost = {}; // name → how many answers to lose after the write commits
  var stuck = {}; // name → how many calls commit and then never answer
  var hanging = []; // those calls, so a test can end them

  function newId() {
    seq += 1;
    return 'aaaaaaaa-0000-4000-8000-' + String(seq).padStart(12, '0');
  }
  function refuse(code, message) {
    return { data: null, error: { code: code, message: message } };
  }
  // Every id a call names, top level and inside its rows.
  function idsIn(value, name, out) {
    if (Array.isArray(value)) value.forEach(v => idsIn(v, name, out));
    else if (value && typeof value === 'object') Object.keys(value).forEach(k => idsIn(value[k], k, out));
    else if (typeof value === 'string' && /^(p_)?(.+_)?ids?$/.test(name || '')) out.push(value);
    return out;
  }

  function apply(name, p) {
    var bad = idsIn(p, '', []).filter(id => !UUID.test(id));
    if (bad.length) return refuse('22P02', 'invalid input syntax for type uuid: ' + bad[0]);

    if (UPSERTS[name]) {
      var table = srv.rows[UPSERTS[name][0]];
      var id = p.p_id || newId();
      if (p.p_id && !table[p.p_id]) return refuse('P0002', 'not found');
      table[id] = { id: id, name: p[UPSERTS[name][1]], parent: p.p_subject_id || p.p_section_id || null };
      return { data: id, error: null };
    }
    if (name === 'delete_module') {
      if (!srv.rows.module[p.p_id]) return refuse('P0002', 'not found');
      delete srv.rows.module[p.p_id];
      return { data: null, error: null };
    }
    if (name === 'list_categories') {
      return { data: srv.categories.map((c, i) => Object.assign({ display_order: i }, c)), error: null };
    }
    if (name === 'save_categories') {
      var unknown = p.p_categories.filter(c => c.id && !srv.categories.some(row => row.id === c.id));
      if (unknown.length) return refuse('P0002', 'category not found');
      srv.categories = p.p_categories.map(c => ({ id: c.id || newId(), name: c.name, weight: c.weight }));
      return { data: srv.categories.map(c => c.id), error: null };
    }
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
      rubric.criteria = p.p_criteria.map(c => ({ id: c.id || newId(), name: c.name, display_order: c.display_order }));
      return { data: rubric.id, error: null };
    }
    if (name === 'add_rubric_overall_comment') {
      if (!srv.rubrics[p.p_rubric_id]) return refuse('P0002', 'rubric not found');
      srv.overallComments.push({ rubric: p.p_rubric_id, text: p.p_text });
      return { data: null, error: null };
    }
    if (name === 'create_student_and_enroll') {
      var enrolled = { id: newId(), person: newId(), firstName: p.p_first_name, designations: p.p_designations };
      srv.students[enrolled.id] = enrolled;
      return { data: { student_id: enrolled.person, enrollment_id: enrolled.id }, error: null };
    }
    if (name === 'update_enrollment') {
      if (!srv.students[p.p_id]) return refuse('P0002', 'enrollment not found');
      if (p.p_patch.designations) srv.students[p.p_id].designations = p.p_patch.designations;
      return { data: null, error: null };
    }
    if (name === 'update_student') {
      var person = Object.keys(srv.students)
        .map(id => srv.students[id])
        .find(row => row.person === p.p_id);
      if (!person) return refuse('P0002', 'student not found');
      if (p.p_patch.first_name !== undefined) person.firstName = p.p_patch.first_name;
      return { data: null, error: null };
    }
    if (name === 'create_assessment') {
      var aid = newId();
      srv.assessments[aid] = { id: aid, title: p.p_title };
      return { data: aid, error: null };
    }
    if (name === 'update_assessment') {
      if (!srv.assessments[p.p_id]) return refuse('P0002', 'assessment not found');
      if (p.p_patch.title !== undefined) srv.assessments[p.p_id].title = p.p_patch.title;
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }

  function table(name) {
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
    return [];
  }

  var srv = {
    calls: [], // every call that arrived
    refused: [], // the ones the server said no to
    replays: 0, // answered from a key it had seen
    rows: { module: {}, subject: {}, group: {}, section: {}, tag: {} },
    categories: [],
    rubrics: {},
    overallComments: [],
    assessments: {},
    students: {},
    // The write commits; the answer never reaches the device.
    loseAnswer(name) {
      lost[name] = (lost[name] || 0) + 1;
    },
    // The write commits; the device waits for an answer that never comes.
    neverAnswer(name) {
      stuck[name] = (stuck[name] || 0) + 1;
    },
    // The page that was waiting is gone: end its calls, so no queue is left busy for the next test.
    hangUp() {
      hanging.splice(0).forEach(resolve => resolve({ data: null, error: { message: 'network: failed to fetch' } }));
    },
    count(name, where) {
      return srv.calls.filter(c => c.name === name && (!where || where(c.params))).length;
    },
    names(kind) {
      return Object.keys(srv.rows[kind])
        .map(id => srv.rows[kind][id].name)
        .sort();
    },
    rpc(name, params) {
      params = structuredClone(params || {});
      srv.calls.push({ name: name, params: params });
      var key = params.p_idempotency_key;
      var answer;
      if (key && answers[key]) {
        srv.replays += 1;
        answer = answers[key];
      } else {
        answer = apply(name, params);
        if (answer.error) srv.refused.push({ name: name, params: params, error: answer.error });
        else if (key) answers[key] = answer;
      }
      if (stuck[name] > 0) {
        stuck[name] -= 1;
        return new Promise(resolve => hanging.push(resolve));
      }
      if (lost[name] > 0) {
        lost[name] -= 1;
        return Promise.resolve({ data: null, error: { message: 'network: failed to fetch' } });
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

// A reload: the copy that was current gives up the queue and a new one
// takes it. New memory, the same localStorage; offline until the test says.
function loadQueueModule() {
  setOnline(false);
  runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.js' });
  TABS.push(window.v2Queue);
  return window.v2Queue;
}

// A second tab: the current copy keeps the queue and the new one waits.
function openTab() {
  window.v2Queue = undefined;
  return loadQueueModule();
}

const ORIGINAL_QUEUE = loadQueueModule();

function seed(field, value) {
  _cache[field][CID] = value;
  localStorage.setItem('gb-' + _DATA_KEYS[field] + '-' + CID, JSON.stringify(value));
}

function resetSession() {
  Object.keys(_cache).forEach(function (field) {
    if (_cache[field] && typeof _cache[field] === 'object' && field !== 'courses' && field !== 'config') {
      _cache[field] = {};
    }
  });
  _studentSaveQueue = {};
  _studentDispatchQueue = {};
  _assessmentSaveQueue = {};
  _assessmentDispatchQueue = {};
  _learningMapSaveQueue = {};
  _learningMapIdRemap = {};
  _moduleSaveQueue = {};
  _categorySaveQueue = {};
  _rubricSaveQueue = {};
  _noteSaveQueue = {};
  _serverState = {};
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

// Reconnect and let everything go: a write freed by a landing create goes on
// a later turn (a rubric's criteria are read back first).
async function reconnect(queue) {
  setOnline(true);
  for (var i = 0; i < 6; i++) {
    await queue.flush();
    await settle();
    if (!queue.stats().queued) break;
  }
}

function queuedIds() {
  return JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries.map(e => e.id);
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
  server.hangUp();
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

// Nothing waiting, nothing failed, nothing the server refused, and no two
// entries ever shared an id.
function expectAllLanded(queue) {
  expect(queue.stats().queued).toBe(0);
  expect(queue.deadLetter()).toEqual([]);
  expect(server.refused).toEqual([]);
}

function expectNoSharedEntryId() {
  var ids = queuedIds();
  expect(new Set(ids).size).toBe(ids.length);
}

describe('a unit edited after a reload, before its create has landed', () => {
  function addUnit() {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
  }
  function renameUnit(name) {
    var modules = structuredClone(getModules(CID));
    modules[0].name = name;
    saveModules(CID, modules);
  }

  it('sends the rename: the server holds the latest name, once', async () => {
    addUnit();
    await settle();
    expect(server.calls).toEqual([]);

    var queue = reloadPage();
    renameUnit('Unit 1: Cells');
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expectAllLanded(queue);
    expect(_isUuid(getModules(CID)[0].id)).toBe(true);
    expect(getModules(CID)[0].name).toBe('Unit 1: Cells');
    // The create first, then the rename by the id the create was given.
    var sent = server.calls.filter(c => c.name === 'upsert_module').map(c => [c.params.p_id, c.params.p_name]);
    expect(sent).toEqual([
      [null, 'Unit 1'],
      [getModules(CID)[0].id, 'Unit 1: Cells'],
    ]);
  });

  it('sends two renames in the order they were made', async () => {
    addUnit();
    await settle();
    var queue = reloadPage();
    renameUnit('Unit 1: Cells');
    await settle();
    queue = reloadPage();
    renameUnit('Unit 1: Cells and Systems');
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells and Systems']);
    expectAllLanded(queue);
  });

  // The create reached the server and its answer was lost, so its key has
  // landed with the first name. The rename must not ride that key.
  it('sends the rename when the create had landed and its answer was lost', async () => {
    seed('modules', []);
    server.loseAnswer('upsert_module');
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1']);
    expect(window.v2Queue.stats().queued).toBe(1);

    var queue = reloadPage();
    renameUnit('Unit 1: Cells');
    await settle();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expect(server.replays).toBe(1);
    expectAllLanded(queue);
  });

  // The page closed while the create was out: nothing on the entry says it
  // was ever sent (the next owner clears the mark), and it has landed.
  it('sends the rename when the page closed while the create was on its way', async () => {
    seed('modules', []);
    server.neverAnswer('upsert_module');
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1']);

    var queue = reloadPage();
    renameUnit('Unit 1: Cells');
    await settle();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expectAllLanded(queue);
  });

  it('sends a rename made in a tab opened after the create was queued', async () => {
    var tabA = loadQueueModule();
    _outbox();
    addUnit();
    await settle();

    // The second tab: its own memory, the same storage; tab A still sends.
    resetSession();
    var tabB = openTab();
    _outbox();
    tabA.configure({ send: (name, params) => server.rpc(name, params) });
    renameUnit('Unit 1: Cells');
    await settle();
    expectNoSharedEntryId();

    await reconnect(tabB);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expectAllLanded(tabB);
  });

  // With no baseline after a reload every unit is sent again, as before; the
  // one whose create waits goes as an update behind it, not under its id.
  it('sends a unit that was not changed as it stands, after its create', async () => {
    addUnit();
    await settle();
    var queue = reloadPage();
    var modules = structuredClone(getModules(CID));
    modules.push({ id: 'mLOCAL2', name: 'Unit 2', color: '#10b981', sortOrder: 1 });
    saveModules(CID, modules);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1', 'Unit 2']);
    expect(server.count('upsert_module', p => !p.p_id)).toBe(2);
    expect(server.replays).toBe(0);
    expectAllLanded(queue);
  });
});

describe('a unit edited in the same page, before its create has landed', () => {
  it('sends the rename after the create, and deletes nothing', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1: Cells', color: '#3b82f6', sortOrder: 0 }]);
    await settle();

    await reconnect(window.v2Queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expect(server.count('delete_module')).toBe(0);
    expectAllLanded(window.v2Queue);
  });

  // The page closes and its saves in memory go with it; what the first page
  // left behind still runs here, as it would in a tab left open. A unit the
  // list still holds under its server id is not deleted by its old local id.
  it('keeps the unit when a save made before the create landed runs after it', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1: Cells', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    var queue = reloadPage();

    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expect(server.count('delete_module')).toBe(0);
    expectAllLanded(queue);
  });
});

// The other half: a unit removed before its create was sent used to be
// created anyway, and came back at the next load.
describe('a unit removed after a reload, before its create has landed', () => {
  it('does not create the unit, and drops the rename that waited on it', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    var queue = reloadPage();
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1: Cells', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    queue = reloadPage();
    saveModules(CID, []);
    await settle();
    expect(queue.stats().queued).toBe(0);

    await reconnect(queue);

    expect(server.calls).toEqual([]);
    expectAllLanded(queue);
  });

  it('deletes the unit when its create had already landed with the answer lost', async () => {
    seed('modules', []);
    await settle(1);
    server.neverAnswer('upsert_module');
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1']);

    // Still on its way when the unit is removed: the delete waits for its id.
    saveModules(CID, []);
    await settle();
    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual([]);
    expectAllLanded(queue);
  });
});

describe('a category edited after a reload, before its create has landed', () => {
  it('sends the later list: the server holds the latest name and weight, once', async () => {
    seed('categories', []);
    setOnline(false);
    saveCategories(CID, [{ id: 'catLOCAL1', name: 'Tests', weight: 100, displayOrder: 0 }]);
    await settle();

    var queue = reloadPage();
    saveCategories(CID, [
      { id: 'catLOCAL1', name: 'Tests and Quizzes', weight: 60, displayOrder: 0 },
      { id: 'catLOCAL2', name: 'Labs', weight: 40, displayOrder: 1 },
    ]);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.categories.map(c => [c.name, c.weight])).toEqual([
      ['Tests and Quizzes', 60],
      ['Labs', 40],
    ]);
    expectAllLanded(queue);
    // The second list named the first row by the id its create was given.
    var lists = server.calls.filter(c => c.name === 'save_categories');
    expect(lists.length).toBe(2);
    expect(lists[1].params.p_categories[0].id).toBe(server.categories[0].id);
    expect(getCategories(CID).map(c => c.id)).toEqual(server.categories.map(c => c.id));
  });

  // Class Settings saves its list straight to the server, once the outbox is
  // empty. A list built while the row's create still waited names the row by
  // its local id; it goes with the id the create was given, not as a new row.
  it('saves a list made while the create waited over the row, not beside it', async () => {
    seed('categories', []);
    setOnline(false);
    var first = [{ id: 'catLOCAL1', name: 'Tests', weight: 100, displayOrder: 0 }];
    saveCategories(CID, first);
    await settle();

    setOnline(true);
    var saved = saveCategoriesNow(
      CID,
      [{ id: 'catLOCAL1', name: 'Tests and Quizzes', weight: 100, displayOrder: 0 }],
      structuredClone(first),
    );
    await window.v2Queue.flush();
    var res = await saved;

    expect(res.ok).toBe(true);
    expect(server.categories.map(c => c.name)).toEqual(['Tests and Quizzes']);
    expectAllLanded(window.v2Queue);
  });
});

describe('learning-map rows edited after a reload, before their creates have landed', () => {
  it('sends the later names of a folder, a subject, a section and a tag', async () => {
    // The flat map: a standard's section and its tag share one local id.
    seed('learningMaps', { subjects: [], sections: [], _customized: true, _version: 1, _flatVersion: 2 });
    setOnline(false);
    var made = getLearningMap(CID);
    made.competencyGroups = [{ id: 'grpL', name: 'Thinking' }];
    made.subjects.push({ id: 'subL', name: 'Science', color: '#6366f1' });
    made.sections.push({
      id: 'stdL',
      subject: 'subL',
      name: 'Questioning',
      shortName: 'Questioning',
      tags: [{ id: 'stdL', label: 'Ask', subject: 'subL', name: 'Ask', shortName: 'Ask' }],
    });
    saveLearningMap(CID, made);
    await settle();
    expect(window.v2Queue.stats().queued).toBe(4);

    var queue = reloadPage();
    var map = structuredClone(getLearningMap(CID));
    map.competencyGroups[0].name = 'Critical Thinking';
    map.subjects[0].name = 'Science 8';
    map.sections[0].name = 'Questioning and Predicting';
    map.sections[0].tags[0].label = 'Ask Questions';
    saveLearningMap(CID, map);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.names('group')).toEqual(['Critical Thinking']);
    expect(server.names('subject')).toEqual(['Science 8']);
    expect(server.names('section')).toEqual(['Questioning and Predicting']);
    expect(server.names('tag')).toEqual(['Ask Questions']);
    expectAllLanded(queue);
  });
});

describe('a new rubric edited after a reload, before its create has landed', () => {
  function rubric(name, criteria) {
    return { id: 'rubLOCAL1', name: name, criteria: criteria };
  }
  function crit(id, name) {
    return { id: id, name: name, tagIds: [], levels: {}, weight: 1 };
  }
  function serverRubrics() {
    return Object.keys(server.rubrics).map(id => server.rubrics[id]);
  }

  it('sends the rubric and then the edit; the create is not cancelled', async () => {
    seed('rubrics', []);
    setOnline(false);
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method')])]);
    await settle();
    expect(window.v2Queue.stats().queued).toBe(1);

    var queue = reloadPage();
    saveRubrics(CID, [rubric('Lab Report (Revised)', [crit('critLOCAL1', 'Method and Safety')])]);
    await settle();
    expectNoSharedEntryId();
    expect(queue.stats().queued).toBe(2);

    await reconnect(queue);

    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)']);
    expect(serverRubrics()[0].criteria.map(c => c.name)).toEqual(['Method and Safety']);
    expectAllLanded(queue);
    // The criterion kept the id its create was given: a score on it stays.
    var first = server.calls.filter(c => c.name === 'upsert_rubric');
    expect(first.length).toBe(2);
    expect(first[1].params.p_id).toBe(serverRubrics()[0].id);
    expect(first[1].params.p_criteria[0].id).toBe(serverRubrics()[0].criteria[0].id);
    expect(getRubrics(CID)[0].id).toBe(serverRubrics()[0].id);
    expect(getRubrics(CID)[0].criteria[0].id).toBe(serverRubrics()[0].criteria[0].id);
  });

  it('sends a criterion added in the edit, and gives it its server id', async () => {
    seed('rubrics', []);
    setOnline(false);
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method')])]);
    await settle();

    var queue = reloadPage();
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method'), crit('critLOCAL2', 'Analysis')])]);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(serverRubrics().length).toBe(1);
    expect(serverRubrics()[0].criteria.map(c => c.name)).toEqual(['Method', 'Analysis']);
    expectAllLanded(queue);
    expect(getRubrics(CID)[0].criteria.map(c => c.id)).toEqual(serverRubrics()[0].criteria.map(c => c.id));
  });

  // A write waiting on the rubric (blocked on its local id) used to go with
  // the cancelled create.
  it('keeps a write that waits on the rubric, and sends it after the rubric', async () => {
    seed('rubrics', []);
    setOnline(false);
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method')])]);
    await settle();
    _writeRpc('add_rubric_overall_comment', { p_rubric_id: 'rubLOCAL1', p_text: 'Clear and careful.' });
    await settle();
    expect(window.v2Queue.stats().blocked).toBe(1);

    var queue = reloadPage();
    saveRubrics(CID, [rubric('Lab Report (Revised)', [crit('critLOCAL1', 'Method')])]);
    await settle();
    await reconnect(queue);

    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)']);
    expect(server.overallComments).toEqual([{ rubric: serverRubrics()[0].id, text: 'Clear and careful.' }]);
    expectAllLanded(queue);
  });

  it('sends the edit when the create had landed and its answer was lost', async () => {
    seed('rubrics', []);
    server.loseAnswer('upsert_rubric');
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method')])]);
    await settle();
    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report']);

    var queue = reloadPage();
    saveRubrics(CID, [rubric('Lab Report (Revised)', [crit('critLOCAL1', 'Method')])]);
    await settle();
    await reconnect(queue);

    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)']);
    expect(serverRubrics()[0].criteria.length).toBe(1);
    expectAllLanded(queue);
  });

  // The cancel is still right for a rubric that was really removed.
  it('does not create a rubric removed before its create was sent', async () => {
    seed('rubrics', []);
    setOnline(false);
    saveRubrics(CID, [rubric('Lab Report', [crit('critLOCAL1', 'Method')])]);
    await settle();

    var queue = reloadPage();
    saveRubrics(CID, []);
    await settle();
    await reconnect(queue);

    expect(serverRubrics()).toEqual([]);
    expectAllLanded(queue);
  });
});

describe('a criterion added to a saved rubric, edited after a reload', () => {
  it('sends the criterion once and then its edit', async () => {
    var made = await server.rpc('upsert_rubric', {
      p_id: null,
      p_course_id: CID,
      p_name: 'Essay',
      p_criteria: [{ name: 'Ideas', display_order: 0 }],
    });
    var saved = server.rubrics[made.data];
    server.calls = [];
    var ideas = { id: saved.criteria[0].id, name: 'Ideas', tagIds: [], levels: {}, weight: 1 };
    seed('rubrics', [{ id: saved.id, name: 'Essay', criteria: [ideas] }]);
    setOnline(false);
    var voice = { id: 'critLOCAL9', name: 'Voice', tagIds: [], levels: {}, weight: 1 };
    saveRubrics(CID, [{ id: saved.id, name: 'Essay', criteria: [ideas, voice] }]);
    await settle();

    var queue = reloadPage();
    saveRubrics(CID, [
      { id: saved.id, name: 'Essay', criteria: [ideas, Object.assign({}, voice, { name: 'Voice and Style' })] },
    ]);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(server.rubrics[saved.id].criteria.map(c => c.name)).toEqual(['Ideas', 'Voice and Style']);
    expectAllLanded(queue);
    // The edit named the new criterion by its server id: it was not made twice.
    var edits = server.calls.filter(c => c.name === 'upsert_rubric');
    expect(edits[edits.length - 1].params.p_criteria[1].id).toBe(server.rubrics[saved.id].criteria[1].id);
  });
});

// These already went as their own entry, naming the record by its local id
// (update_assessment); kept here so every kind is covered by one file.
describe('an assessment edited after a reload, before its create has landed', () => {
  it('sends the create and then the new title', async () => {
    seed('students', [{ id: ENR_Y, personId: STU_Y, firstName: 'Yara', lastName: 'Young', designations: [] }]);
    seed('assessments', []);
    setOnline(false);
    saveAssessments(CID, [{ id: 'aLOCAL1', title: 'Lab', type: 'summative', tagIds: [TAG1] }]);
    await settle();

    var queue = reloadPage();
    var list = structuredClone(getAssessments(CID));
    list[0].title = 'Lab: Cells';
    saveAssessments(CID, list);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(Object.keys(server.assessments).map(id => server.assessments[id].title)).toEqual(['Lab: Cells']);
    expectAllLanded(queue);
  });
});

// A student's name is the person's, and update_student names the person, whose
// id only the enrol returns. The edit used to be left unsent, with or without
// a reload, and the device kept showing the new name.
describe('a student edited before the enrol has landed', () => {
  function addStudent() {
    seed('students', []);
    setOnline(false);
    saveStudents(CID, [{ id: 'sLOCAL1', firstName: 'Ann', lastName: 'Lee', designations: [] }]);
  }
  function serverStudents() {
    return Object.keys(server.students).map(id => [server.students[id].firstName, server.students[id].designations]);
  }

  it('sends a name fixed in the same page', async () => {
    await settle(1);
    addStudent();
    await settle();
    var list = structuredClone(getStudents(CID));
    list[0].firstName = 'Anna';
    saveStudents(CID, list);
    await settle();
    expectNoSharedEntryId();

    await reconnect(window.v2Queue);

    expect(serverStudents()).toEqual([['Anna', []]]);
    expectAllLanded(window.v2Queue);
    expect(server.count('update_student', p => p.p_id === getStudents(CID)[0].personId)).toBe(1);
  });

  it('sends a name and a designation changed after a reload', async () => {
    addStudent();
    await settle();
    var queue = reloadPage();
    var list = structuredClone(getStudents(CID));
    list[0].firstName = 'Anna';
    list[0].designations = ['IEP'];
    saveStudents(CID, list);
    await settle();
    expectNoSharedEntryId();

    await reconnect(queue);

    expect(serverStudents()).toEqual([['Anna', ['IEP']]]);
    expectAllLanded(queue);
  });

  it('sends nothing for a student removed again, and leaves nothing waiting', async () => {
    addStudent();
    await settle();
    var queue = reloadPage();
    var list = structuredClone(getStudents(CID));
    list[0].firstName = 'Anna';
    saveStudents(CID, list);
    await settle();
    saveStudents(CID, []);
    await settle();

    await reconnect(queue);

    expect(server.calls).toEqual([]);
    expectAllLanded(queue);
    expect(localStorage.getItem('fv-idmap-v1')).toBeNull();
  });
});

// The outbox's own guard, for a caller that breaks the rule: it keeps one
// entry for an id. Before, the second was stored, never sent, and dropped
// with the first.
describe('another write pushed under the id of a create that still waits', () => {
  it('is refused where the sync dot shows it; the create and its record stay', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    var entryId = queuedIds()[0];

    var res = await _writeRpc(
      'upsert_module',
      { p_id: null, p_course_id: CID, p_name: 'Unit 1: Cells', p_color: '#3b82f6', p_display_order: 0 },
      { entryId: entryId },
    );

    expect(res.error.refused).toBe('id_taken');
    expect(getSyncDotState().status).toBe('error');
    expect(queuedIds()).toEqual([entryId]);
    expect(_pendingCreateFor('module', 'mLOCAL1')).toBeTruthy();

    await reconnect(window.v2Queue);
    expect(server.names('module')).toEqual(['Unit 1']);
    expect(_isUuid(getModules(CID)[0].id)).toBe(true);
  });
});

// Found and not fixed here: the saves of a list (units, categories, rubrics,
// the learning map) wait for one another in memory, each for the one before
// it to land. A second save made while the first waits is in the outbox only
// once the first has landed, so a page closed before then takes it along,
// whatever the record's id: offline, Add Module, type its name, close the tab.
// Marked it.fails as the pin. The follow-up (a second branch on this one:
// every save of a list is in the outbox before the call returns, for all four
// kinds) flips these to it().
describe('a second save made in the same page while the first still waits', () => {
  const MOD1 = '44444444-4444-4444-8444-444444444444';
  function queuedNames() {
    return JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries.map(e => e.payload.p_name);
  }

  it.fails('is in the outbox before the page can close: a unit the server has, renamed twice', async () => {
    seed('modules', [{ id: MOD1, name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    setOnline(false);
    saveModules(CID, [{ id: MOD1, name: 'Unit 1: Cells', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    saveModules(CID, [{ id: MOD1, name: 'Unit 1: Cells and Systems', color: '#3b82f6', sortOrder: 0 }]);
    await settle();

    expect(queuedNames()).toContain('Unit 1: Cells and Systems');
  });

  it.fails('is in the outbox before the page can close: a new unit, then its rename', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1', color: '#3b82f6', sortOrder: 0 }]);
    await settle();
    saveModules(CID, [{ id: 'mLOCAL1', name: 'Unit 1: Cells', color: '#3b82f6', sortOrder: 0 }]);
    await settle();

    expect(queuedNames()).toContain('Unit 1: Cells');
  });
});
