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
import { appScript, appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { settle } from './helpers/fake-supabase.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appScript(resolve(root, 'shared/offline-queue.js'));
// The read-back of a rubric's new rows keeps the reads in flight in its module's own memory: a reload starts it anew.
const READ_BACK_SOURCE = '(function () {' + appSource(resolve(root, 'shared/rubric-rows-as-sent.js')) + '\n})();';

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

const DELETES = {
  delete_module: 'module',
  delete_subject: 'subject',
  delete_competency_group: 'group',
  delete_section: 'section',
  delete_tag: 'tag',
};

function makeServer() {
  var seq = 0;
  var answers = {}; // idempotency key → the answer given the first time
  var contents = {}; // idempotency key → what it first arrived with
  var lost = {}; // name → how many answers to lose after the write commits
  var stuck = {}; // name → how many calls commit and then never answer
  var refusing = []; // { name, where }: the next such call is refused, and writes nothing
  var dropping = []; // { name, where }: the next such call never arrives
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
    if (DELETES[name]) {
      if (!srv.rows[DELETES[name]][p.p_id]) return refuse('P0002', 'not found');
      delete srv.rows[DELETES[name]][p.p_id];
      return { data: null, error: null };
    }
    if (name === 'delete_rubric') {
      if (!srv.rubrics[p.p_id]) return refuse('P0002', 'rubric not found');
      delete srv.rubrics[p.p_id];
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
      if (p.p_linked_tag_ids) rubric.linked = p.p_linked_tag_ids; // null keeps them
      rubric.criteria = p.p_criteria.map(c => ({
        id: c.id || newId(),
        name: c.name,
        display_order: c.display_order,
        linked: c.linked_tag_ids || [],
      }));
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
    if (name === 'withdraw_student') {
      if (!srv.students[p.p_enrollment_id]) return refuse('P0002', 'enrollment not found');
      srv.students[p.p_enrollment_id].withdrawn = true;
      return { data: null, error: null };
    }
    if (name === 'delete_assessment') {
      if (!srv.assessments[p.p_id]) return refuse('P0002', 'assessment not found');
      delete srv.assessments[p.p_id];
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
    if (name === 'criterion_tag') {
      return Object.keys(srv.rubrics).flatMap(id =>
        srv.rubrics[id].criteria.flatMap(c => (c.linked || []).map(t => ({ criterion_id: c.id, tag_id: t }))),
      );
    }
    return [];
  }

  var srv = {
    calls: [], // every call that arrived
    refused: [], // the ones the server said no to
    replays: 0, // answered from a key it had seen
    keysReused: [], // a key that arrived again with other contents: the server answers it with the first answer
    readTurns: 0, // how many turns of the event loop each table read takes
    readsHang: false, // a read started now never returns: the page that asked has closed
    readsFail: 0, // how many reads to come are lost on a connection that drops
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
    // The server says no to the next such call (a rule it checks), and writes nothing.
    refuseOnce(name, where) {
      refusing.push({ name: name, where: where });
    },
    // The next such call is lost on its way: nothing is written, and the device tries again.
    dropOnce(name, where) {
      dropping.push({ name: name, where: where });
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
      var gone = dropping.findIndex(d => d.name === name && (!d.where || d.where(params)));
      if (gone >= 0) {
        dropping.splice(gone, 1);
        return Promise.resolve({ data: null, error: { message: 'network: failed to fetch' } });
      }
      srv.calls.push({ name: name, params: params });
      var key = params.p_idempotency_key;
      var answer;
      var text = JSON.stringify(params);
      if (key && contents[key] && contents[key] !== text) srv.keysReused.push(name);
      if (key && !contents[key]) contents[key] = text;
      if (key && answers[key]) {
        srv.replays += 1;
        answer = answers[key];
      } else {
        var no = refusing.findIndex(r => r.name === name && (!r.where || r.where(params)));
        answer = no < 0 ? apply(name, params) : refuse('23514', 'refused: ' + refusing.splice(no, 1)[0].name);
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
          if (srv.readsHang) return new Promise(() => {});
          if (srv.readsFail > 0) {
            srv.readsFail -= 1;
            return Promise.resolve({ data: null, error: { message: 'network: failed to fetch' } }).then(res, rej);
          }
          // Read when the answer leaves, as a round trip that takes a while does.
          return settle(srv.readTurns)
            .then(() => ({
              data: structuredClone(table(name).filter(row => filters.every(f => f(row)))),
              error: null,
            }))
            .then(res, rej);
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
  Object.keys(_listSaves).forEach(key => delete _listSaves[key]);
  // A new page owes no read-backs: the module's own memory starts anew.
  runInThisContext(READ_BACK_SOURCE, { filename: 'shared/rubric-rows-as-sent.js' });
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

// The outbox as storage holds it.
function stored() {
  return JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries;
}
function queuedIds() {
  return stored().map(e => e.id);
}

var server;
var originalShowSyncToast;
var originalGetSupabase;
var originalUseSupabase;

beforeEach(async () => {
  TABS.forEach(tab => tab.release());
  TABS = [ORIGINAL_QUEUE];
  window.v2Queue = ORIGINAL_QUEUE;
  // The outbox's new owner sends once on a timer if it is online (at once, when the page is more than two
  // seconds old). That send would land in the middle of the test, sooner or later by the machine's speed
  // and by how long the tests before it took. It takes the outbox while offline, so there is no such send.
  setOnline(false);
  ORIGINAL_QUEUE.claim();
  await settle(2);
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
  expect(server.keysReused).toEqual([]);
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

  it('deletes the unit removed while its create was on its way', async () => {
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

/* A create that was tried may have landed: the request can reach the server
   and its answer be lost on the way back. Nothing on the entry says which.
   Removing the record used to cancel such an entry like one never sent, and
   the server kept a row the teacher had removed, with nothing waiting, nothing
   failed and the sync dot idle; it came back at the next load.

   The rule: an entry that has been tried is not cancelled. The removal is
   queued after it, naming the record by its local id; it waits for the create
   and is re-keyed when the create lands, as a removal made while the create
   was on its way always was. */
describe('a record removed after its create was tried', () => {
  function unit(id, name, order) {
    return { id: id, name: name, color: '#3b82f6', sortOrder: order || 0 };
  }
  // The create lands, its answer is lost, and the entry waits to be tried again.
  async function addUnitAnswerLost() {
    seed('modules', []);
    server.loseAnswer('upsert_module');
    saveModules(CID, [unit('mLOCAL1', 'Unit 1')]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1']);
    expect(stored().map(e => [e.endpoint, e.attempts])).toEqual([['upsert_module', 1]]);
  }

  it('a unit, in the same page: deleted, once', async () => {
    await addUnitAnswerLost();
    saveModules(CID, []);
    await reconnect(window.v2Queue);

    expect(server.names('module')).toEqual([]);
    expect(server.count('delete_module')).toBe(1);
    expectAllLanded(window.v2Queue);
  });

  it('a unit, after a reload: deleted, once', async () => {
    await addUnitAnswerLost();
    var queue = reloadPage();
    saveModules(CID, []);
    await reconnect(queue);

    expect(server.names('module')).toEqual([]);
    expect(server.count('delete_module')).toBe(1);
    expectAllLanded(queue);
  });

  // (a) Only the record the teacher removed is deleted: the removal names the
  // create's local id, which is re-keyed to the id that create was given.
  it('deletes only the unit that was removed: one made beside it stays', async () => {
    await addUnitAnswerLost();
    // A second unit, made in the same minute: its create waits behind the first's.
    saveModules(CID, [unit('mLOCAL1', 'Unit 1'), unit('mLOCAL2', 'Unit 2', 1)]);
    var first = Object.keys(server.rows.module)[0];

    saveModules(CID, [structuredClone(getModules(CID)[1])]);
    await reconnect(window.v2Queue);

    expect(server.names('module')).toEqual(['Unit 2']);
    expect(server.calls.filter(c => c.name === 'delete_module').map(c => c.params.p_id)).toEqual([first]);
    expect(getModules(CID).map(m => m.name)).toEqual(['Unit 2']);
    expectAllLanded(window.v2Queue);
  });

  // (b) The create never reached the server. It is sent again, and then the
  // removal: nothing refused, nothing on the failed list.
  it('a unit whose create never arrived: created and deleted, with nothing failed', async () => {
    seed('modules', []);
    server.dropOnce('upsert_module');
    saveModules(CID, [unit('mLOCAL1', 'Unit 1')]);
    await settle();
    expect(server.calls).toEqual([]);
    expect(stored().map(e => e.attempts)).toEqual([1]);

    saveModules(CID, []);
    await reconnect(window.v2Queue);

    expect(server.calls.map(c => c.name)).toEqual(['upsert_module', 'delete_module']);
    expect(server.names('module')).toEqual([]);
    expectAllLanded(window.v2Queue);
  });

  // (b) The create is refused in the end, so there is nothing to remove. The
  // removal is dropped quietly: only the create is on the failed list.
  it('a unit whose create is then refused: the removal is not sent and is not a failure', async () => {
    seed('modules', []);
    server.dropOnce('upsert_module');
    saveModules(CID, [unit('mLOCAL1', 'Unit 1')]);
    await settle();
    server.refuseOnce('upsert_module');
    saveModules(CID, []);
    await reconnect(window.v2Queue);

    expect(server.count('delete_module')).toBe(0);
    expect(window.v2Queue.stats().queued).toBe(0);
    expect(window.v2Queue.deadLetter().map(e => e.endpoint)).toEqual(['upsert_module']);
    expect(server.names('module')).toEqual([]);
  });

  // Not fixed here (the same on main, within one page): the create is on the
  // failed list, and the next page gives everything on that list one more try.
  // The removal that waited on it was dropped, so the unit is made and stays.
  // Follow-up: a create whose record was removed is not tried again.
  it.fails('a unit removed, whose create the server then refused, is not made at the next load', async () => {
    // A signed-in teacher: the next page tries only that teacher's failed writes.
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: 'teacher-1' } }));
    seed('modules', []);
    server.dropOnce('upsert_module');
    saveModules(CID, [unit('mLOCAL1', 'Unit 1')]);
    await settle();
    server.refuseOnce('upsert_module');
    saveModules(CID, []);
    await reconnect(window.v2Queue);
    expect(server.names('module')).toEqual([]);

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual([]);
  });

  // (c) The removal is an entry of its own, kept in storage, and safe to send
  // twice. delete_module takes no idempotency key (the database function has
  // one argument); a second delete finds nothing, which the outbox counts as
  // done.
  it('the removal is its own entry, outlasts a reload, and may be sent twice', async () => {
    await addUnitAnswerLost();
    saveModules(CID, []);
    var entries = stored();
    expect(entries.map(e => e.endpoint)).toEqual(['upsert_module', 'delete_module']);
    expect(entries[1].id).not.toBe(entries[0].id);
    expect(entries[1].payload.p_id).toBe('mLOCAL1');
    expect(entries[1].blocked_on).toEqual(['mLOCAL1']);

    var queue = reloadPage();
    expect(stored().map(e => e.endpoint)).toEqual(['upsert_module', 'delete_module']);
    server.loseAnswer('delete_module');
    await reconnect(queue);

    expect(server.names('module')).toEqual([]);
    expect(server.count('delete_module')).toBe(2);
    expect(queue.stats().queued).toBe(0);
    expect(queue.deadLetter()).toEqual([]);
  });

  // Not fixed here: the page closed while the create was on its way for the
  // first time. It landed, but the entry has no attempts and the next owner of
  // the outbox clears the mark that it was sent, so nothing says it was tried,
  // and removing the unit cancels it. Follow-up: a mark that outlasts the
  // reload. Then this becomes a plain `it`.
  it.fails('a unit whose create was on its way when the page closed: deleted', async () => {
    seed('modules', []);
    server.neverAnswer('upsert_module');
    saveModules(CID, [unit('mLOCAL1', 'Unit 1')]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1']);

    var queue = reloadPage();
    await settle(); // the new page owns the outbox, and has cleared the mark
    saveModules(CID, []);
    await reconnect(queue);

    expect(server.names('module')).toEqual([]);
  });

  it('a rubric: deleted, once', async () => {
    seed('rubrics', []);
    _rememberServerState('rubrics', CID, []);
    server.loseAnswer('upsert_rubric');
    var criterion = { id: 'critLOCAL1', name: 'Method', tagIds: [], levels: {}, weight: 1 };
    saveRubrics(CID, [{ id: 'rubLOCAL1', name: 'Lab Report', criteria: [criterion] }]);
    await settle();
    expect(Object.keys(server.rubrics).length).toBe(1);

    saveRubrics(CID, []);
    await reconnect(window.v2Queue);

    expect(Object.keys(server.rubrics)).toEqual([]);
    expect(server.count('delete_rubric')).toBe(1);
    expectAllLanded(window.v2Queue);
  });

  it('a folder on the learning map: deleted, once; rows made with it and never sent are not made', async () => {
    seed('learningMaps', { subjects: [], sections: [], _customized: true, _version: 1, _flatVersion: 2 });
    _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
    var kept = structuredClone(getLearningMap(CID));
    server.loseAnswer('upsert_competency_group');
    var made = structuredClone(kept);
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
    expect(server.names('group')).toEqual(['Thinking']);

    saveLearningMap(CID, kept);
    await reconnect(window.v2Queue);

    expect(server.names('group')).toEqual([]);
    expect(server.names('subject')).toEqual([]);
    expect(server.names('section')).toEqual([]);
    expect(server.names('tag')).toEqual([]);
    expect(server.count('delete_competency_group')).toBe(1);
    expect(server.count('upsert_subject') + server.count('upsert_section') + server.count('upsert_tag')).toBe(0);
    expectAllLanded(window.v2Queue);
  });

  // A student is withdrawn, not deleted: withdraw_student takes a key, so a
  // second send gets the first answer again.
  it('a student: withdrawn, once, and a second send of the withdrawal is answered from its key', async () => {
    seed('students', []);
    server.loseAnswer('create_student_and_enroll');
    saveStudents(CID, [{ id: 'sLOCAL1', firstName: 'Ann', lastName: 'Lee', designations: [] }]);
    await settle();
    expect(Object.keys(server.students).length).toBe(1);

    saveStudents(CID, []);
    await settle(1);
    var withdrawal = stored().find(e => e.endpoint === 'withdraw_student');
    expect(withdrawal.payload.p_idempotency_key).toBeTruthy();
    expect(withdrawal.payload.p_idempotency_key).not.toBe(stored()[0].payload.p_idempotency_key);
    server.loseAnswer('withdraw_student');
    await reconnect(window.v2Queue);

    expect(Object.keys(server.students).map(id => server.students[id].withdrawn)).toEqual([true]);
    expect(server.count('withdraw_student')).toBe(2);
    expect(server.replays).toBe(2); // the enrol's, then the withdrawal's
    expectAllLanded(window.v2Queue);
  });

  it('an assessment: deleted, once', async () => {
    seed('students', [{ id: ENR_Y, personId: STU_Y, firstName: 'Yara', lastName: 'Young', designations: [] }]);
    seed('assessments', []);
    server.loseAnswer('create_assessment');
    saveAssessments(CID, [{ id: 'aLOCAL1', title: 'Lab', type: 'summative', tagIds: [TAG1] }]);
    await settle();
    expect(Object.keys(server.assessments).length).toBe(1);

    saveAssessments(CID, []);
    await reconnect(window.v2Queue);

    expect(Object.keys(server.assessments)).toEqual([]);
    expect(server.count('delete_assessment')).toBe(1);
    expectAllLanded(window.v2Queue);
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

// The saves of one list (units, categories, rubrics, the learning map) used
// to wait for one another in memory, each for the one before it to land. A
// second save made while the first waited was not in the outbox until then,
// so a page closed first took it along, whatever the record's id: offline,
// Add Module, type its name, close the tab. Each save is now handed to the
// outbox when it is made, behind the one before it.
//
// Each test saves twice in one page, reads the outbox as storage holds it
// (all that outlasts the page), closes the page (a reload), reconnects, and
// reads the server.
describe('a second save of a list made in the same page while the first still waits', () => {
  const MOD1 = '44444444-4444-4444-8444-444444444444';
  const MOD2 = '44444444-4444-4444-8444-444444444445';
  const CAT1 = '55555555-5555-4555-8555-555555555551';
  const RUB1 = '66666666-6666-4666-8666-666666666661';
  const RUB2 = '66666666-6666-4666-8666-666666666662';
  const CRIT1 = '66666666-6666-4666-8666-66666666c001';
  const CRIT2 = '66666666-6666-4666-8666-66666666c002';
  const SUB1 = '88888888-8888-4888-8888-888888888801';
  const GRP1 = '88888888-8888-4888-8888-888888888802';
  const SEC1 = '88888888-8888-4888-8888-888888888803';
  const TAGA = '88888888-8888-4888-8888-888888888804';

  // What storage holds for one call, oldest first.
  function waiting(endpoint) {
    return JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}')
      .entries.filter(e => e.endpoint === endpoint)
      .map(e => e.payload);
  }
  function unit(id, name, order) {
    return { id: id, name: name, color: '#3b82f6', sortOrder: order || 0 };
  }
  function serverHasUnits(units) {
    units.forEach(u => (server.rows.module[u.id] = { id: u.id, name: u.name, parent: null }));
    seed('modules', structuredClone(units));
  }
  function crit(id, name) {
    return { id: id, name: name, tagIds: [], levels: {}, weight: 1 };
  }
  function serverHasRubrics(rubrics) {
    rubrics.forEach(r => {
      server.rubrics[r.id] = {
        id: r.id,
        course_id: CID,
        name: r.name,
        created_at: '2026-09-01T00:00:00.000Z',
        criteria: r.criteria.map((c, i) => ({ id: c.id, name: c.name, display_order: i })),
      };
    });
    seed('rubrics', structuredClone(rubrics));
  }
  function serverRubrics() {
    return Object.keys(server.rubrics).map(id => server.rubrics[id]);
  }

  it('a unit the server has, renamed twice', async () => {
    serverHasUnits([unit(MOD1, 'Unit 1')]);
    setOnline(false);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells')]);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells and Systems')]);
    expect(waiting('upsert_module').map(p => p.p_name)).toEqual(['Unit 1: Cells', 'Unit 1: Cells and Systems']);

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells and Systems']);
    expect(server.calls.map(c => c.params.p_name)).toEqual(['Unit 1: Cells', 'Unit 1: Cells and Systems']);
    expectAllLanded(queue);
  });

  it('a new unit, then its name typed', async () => {
    seed('modules', []);
    setOnline(false);
    saveModules(CID, [unit('mLOCAL1', 'Module 1')]);
    saveModules(CID, [unit('mLOCAL1', 'Unit 1: Cells')]);
    expect(waiting('upsert_module').map(p => p.p_name)).toEqual(['Module 1', 'Unit 1: Cells']);
    expectNoSharedEntryId();

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    expect(server.count('upsert_module')).toBe(2);
    expectAllLanded(queue);
    expect(_isUuid(getModules(CID)[0].id)).toBe(true);
  });

  it('a unit renamed, then removed: deleted once', async () => {
    serverHasUnits([unit(MOD1, 'Unit 1'), unit(MOD2, 'Unit 2', 1)]);
    setOnline(false);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells'), unit(MOD2, 'Unit 2', 1)]);
    saveModules(CID, [unit(MOD2, 'Unit 2', 0)]);
    saveModules(CID, [unit(MOD2, 'Unit 2: Light', 0)]);
    expect(waiting('delete_module').map(p => p.p_id)).toEqual([MOD1]);

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 2: Light']);
    expect(server.count('delete_module')).toBe(1);
    expectAllLanded(queue);
  });

  it('a unit renamed while its first rename is on its way', async () => {
    serverHasUnits([unit(MOD1, 'Unit 1')]);
    await settle(1);
    server.neverAnswer('upsert_module');
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells')]);
    await settle();
    expect(server.names('module')).toEqual(['Unit 1: Cells']);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells and Systems')]);
    expect(waiting('upsert_module').map(p => p.p_name)).toEqual(['Unit 1: Cells', 'Unit 1: Cells and Systems']);

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('module')).toEqual(['Unit 1: Cells and Systems']);
    expectAllLanded(queue);
  });

  it('the category list saved twice, the second over the first', async () => {
    server.categories = [{ id: CAT1, name: 'Tests', weight: 100 }];
    seed('categories', [{ id: CAT1, name: 'Tests', weight: 100, displayOrder: 0 }]);
    setOnline(false);
    saveCategories(CID, [
      { id: CAT1, name: 'Tests', weight: 60, displayOrder: 0 },
      { id: 'catLOCAL2', name: 'Labs', weight: 40, displayOrder: 1 },
    ]);
    saveCategories(CID, [
      { id: CAT1, name: 'Tests and Quizzes', weight: 60, displayOrder: 0 },
      { id: 'catLOCAL2', name: 'Labs and Projects', weight: 40, displayOrder: 1 },
    ]);
    expect(waiting('save_categories').map(p => p.p_categories.map(c => c.name))).toEqual([
      ['Tests', 'Labs'],
      ['Tests and Quizzes', 'Labs and Projects'],
    ]);
    expectNoSharedEntryId();

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.categories.map(c => [c.name, c.weight])).toEqual([
      ['Tests and Quizzes', 60],
      ['Labs and Projects', 40],
    ]);
    expect(server.categories[0].id).toBe(CAT1);
    expect(server.count('save_categories')).toBe(2);
    expectAllLanded(queue);
  });

  it('a rubric the server has, edited twice; another removed in between: deleted once', async () => {
    serverHasRubrics([
      { id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] },
      { id: RUB2, name: 'Old Rubric', criteria: [crit(CRIT2, 'Ideas')] },
    ]);
    setOnline(false);
    saveRubrics(CID, [{ id: RUB1, name: 'Lab Report (Revised)', criteria: [crit(CRIT1, 'Method')] }]);
    saveRubrics(CID, [{ id: RUB1, name: 'Lab Report (Revised)', criteria: [crit(CRIT1, 'Method and Safety')] }]);
    expect(waiting('upsert_rubric').map(p => [p.p_name, p.p_criteria[0].name])).toEqual([
      ['Lab Report (Revised)', 'Method'],
      ['Lab Report (Revised)', 'Method and Safety'],
    ]);
    expect(waiting('delete_rubric').map(p => p.p_id)).toEqual([RUB2]);

    var queue = reloadPage();
    await reconnect(queue);

    expect(serverRubrics().map(r => [r.id, r.name, r.criteria.map(c => [c.id, c.name])])).toEqual([
      [RUB1, 'Lab Report (Revised)', [[CRIT1, 'Method and Safety']]],
    ]);
    expect(server.count('delete_rubric')).toBe(1);
    expectAllLanded(queue);
  });

  it('a new rubric, then an edit of it and of its criterion', async () => {
    seed('rubrics', []);
    setOnline(false);
    saveRubrics(CID, [{ id: 'rubLOCAL1', name: 'Lab Report', criteria: [crit('critLOCAL1', 'Method')] }]);
    saveRubrics(CID, [
      { id: 'rubLOCAL1', name: 'Lab Report (Revised)', criteria: [crit('critLOCAL1', 'Method and Safety')] },
    ]);
    expect(waiting('upsert_rubric').map(p => p.p_name)).toEqual(['Lab Report', 'Lab Report (Revised)']);
    expectNoSharedEntryId();

    var queue = reloadPage();
    await reconnect(queue);

    expect(serverRubrics().map(r => [r.name, r.criteria.map(c => c.name)])).toEqual([
      ['Lab Report (Revised)', ['Method and Safety']],
    ]);
    expect(server.count('upsert_rubric')).toBe(2);
    expectAllLanded(queue);
  });

  function serverHasMap() {
    server.rows.group[GRP1] = { id: GRP1, name: 'Thinking', parent: null };
    server.rows.subject[SUB1] = { id: SUB1, name: 'Science', parent: null };
    server.rows.section[SEC1] = { id: SEC1, name: 'Questioning', parent: SUB1 };
    server.rows.tag[TAGA] = { id: TAGA, name: 'Ask', parent: SEC1 };
    seed('learningMaps', {
      subjects: [{ id: SUB1, name: 'Science', color: '#6366f1' }],
      competencyGroups: [{ id: GRP1, name: 'Thinking' }],
      sections: [
        {
          id: SEC1,
          subject: SUB1,
          name: 'Questioning',
          shortName: 'Questioning',
          tags: [{ id: TAGA, label: 'Ask', subject: SUB1, name: 'Ask', shortName: 'Ask' }],
        },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    });
  }

  it('learning-map rows the server has: renamed, a folder removed, renamed again', async () => {
    serverHasMap();
    setOnline(false);
    var first = structuredClone(getLearningMap(CID));
    first.sections[0].name = 'Questioning and Predicting';
    first.competencyGroups = [];
    saveLearningMap(CID, first);
    var second = structuredClone(getLearningMap(CID));
    second.sections[0].tags[0].label = 'Ask Questions';
    second.subjects[0].name = 'Science 8';
    saveLearningMap(CID, second);
    expect(waiting('upsert_tag').map(p => p.p_label)).toContain('Ask Questions');
    expect(waiting('upsert_subject').map(p => p.p_name)).toContain('Science 8');
    expect(waiting('delete_competency_group').map(p => p.p_id)).toEqual([GRP1]);

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('section')).toEqual(['Questioning and Predicting']);
    expect(server.names('tag')).toEqual(['Ask Questions']);
    expect(server.names('subject')).toEqual(['Science 8']);
    expect(server.names('group')).toEqual([]);
    expect(server.count('delete_competency_group')).toBe(1);
    expectAllLanded(queue);
  });

  it('new learning-map rows, then their names changed', async () => {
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
    var map = structuredClone(getLearningMap(CID));
    map.competencyGroups[0].name = 'Critical Thinking';
    map.subjects[0].name = 'Science 8';
    map.sections[0].name = 'Questioning and Predicting';
    map.sections[0].tags[0].label = 'Ask Questions';
    saveLearningMap(CID, map);
    expect(waiting('upsert_competency_group').map(p => p.p_name)).toEqual(['Thinking', 'Critical Thinking']);
    expect(waiting('upsert_tag').map(p => p.p_label)).toEqual(['Ask', 'Ask Questions']);
    expectNoSharedEntryId();

    var queue = reloadPage();
    await reconnect(queue);

    expect(server.names('group')).toEqual(['Critical Thinking']);
    expect(server.names('subject')).toEqual(['Science 8']);
    expect(server.names('section')).toEqual(['Questioning and Predicting']);
    expect(server.names('tag')).toEqual(['Ask Questions']);
    expectAllLanded(queue);
  });

  /* Added and removed again in one page, offline. The removal used to wait in
     memory behind the create, so a tab closed then left the create alone in
     the outbox, and the server made a row the teacher had removed. */
  describe('a row added and then removed', () => {
    it('a new unit: nothing is left waiting, and nothing is created', async () => {
      seed('modules', []);
      setOnline(false);
      saveModules(CID, [unit('mLOCAL1', 'Module 1')]);
      saveModules(CID, []);
      expect(queuedIds()).toEqual([]);

      var queue = reloadPage();
      await reconnect(queue);

      expect(server.calls).toEqual([]);
      expectAllLanded(queue);
    });

    it('a new unit beside one the server has, renamed in between: only the rename is sent', async () => {
      serverHasUnits([unit(MOD1, 'Unit 1')]);
      _rememberServerState('modules', CID, structuredClone(_cache.modules[CID]));
      setOnline(false);
      saveModules(CID, [unit(MOD1, 'Unit 1'), unit('mLOCAL1', 'Module 2', 1)]);
      saveModules(CID, [unit(MOD1, 'Unit 1: Cells'), unit('mLOCAL1', 'Unit 2: Light', 1)]);
      saveModules(CID, [unit(MOD1, 'Unit 1: Cells')]);
      expect(waiting('upsert_module').map(p => p.p_name)).toEqual(['Unit 1: Cells']);

      var queue = reloadPage();
      await reconnect(queue);

      expect(server.names('module')).toEqual(['Unit 1: Cells']);
      expect(server.count('delete_module')).toBe(0);
      expectAllLanded(queue);
    });

    it('a new category: the list without it is the one the server ends with', async () => {
      server.categories = [{ id: CAT1, name: 'Tests', weight: 100 }];
      seed('categories', [{ id: CAT1, name: 'Tests', weight: 100, displayOrder: 0 }]);
      setOnline(false);
      saveCategories(CID, [
        { id: CAT1, name: 'Tests', weight: 60, displayOrder: 0 },
        { id: 'catLOCAL2', name: 'Labs', weight: 40, displayOrder: 1 },
      ]);
      saveCategories(CID, [{ id: CAT1, name: 'Tests', weight: 100, displayOrder: 0 }]);
      expect(waiting('save_categories').map(p => p.p_categories.map(c => c.name))).toEqual([
        ['Tests', 'Labs'],
        ['Tests'],
      ]);

      var queue = reloadPage();
      await reconnect(queue);

      expect(server.categories).toEqual([{ id: CAT1, name: 'Tests', weight: 100 }]);
      expectAllLanded(queue);
    });

    it('a new rubric beside one the server has: nothing is left waiting, and nothing is created', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      setOnline(false);
      var kept = { id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] };
      saveRubrics(CID, [kept, { id: 'rubLOCAL1', name: 'Debate', criteria: [crit('critLOCAL1', 'Evidence')] }]);
      saveRubrics(CID, [structuredClone(kept)]);
      expect(queuedIds()).toEqual([]);

      var queue = reloadPage();
      await reconnect(queue);

      expect(server.calls.filter(c => /rubric/.test(c.name))).toEqual([]);
      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report']);
      expectAllLanded(queue);
    });

    it('a new folder, subject and competency on the learning map: nothing is left waiting, and nothing is created', async () => {
      serverHasMap();
      _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
      setOnline(false);
      var kept = structuredClone(getLearningMap(CID));
      var made = structuredClone(kept);
      made.competencyGroups.push({ id: 'grpL9', name: 'Communicating' });
      made.subjects.push({ id: 'subL9', name: 'Math', color: '#10b981' });
      made.sections.push({
        id: 'stdL9',
        subject: 'subL9',
        name: 'Estimating',
        shortName: 'Estimating',
        tags: [{ id: 'stdL9', label: 'Estimate', subject: 'subL9', name: 'Estimate', shortName: 'Estimate' }],
      });
      saveLearningMap(CID, made);
      expect(queuedIds().length).toBe(4);
      saveLearningMap(CID, kept);
      expect(queuedIds()).toEqual([]);

      var queue = reloadPage();
      await reconnect(queue);

      expect(server.calls).toEqual([]);
      expect(server.names('subject')).toEqual(['Science']);
      expectAllLanded(queue);
    });
  });

  /* A save the server refuses. The baseline moved on when the save was handed
     over, so it has to go back: the next save sends again what did not land. */
  describe('when the server refuses one', () => {
    // Nothing waiting; only the refused calls on the failed list.
    function expectOnlyRefused(queue, names) {
      expect(queue.stats().queued).toBe(0);
      expect(server.refused.map(r => r.name)).toEqual(names);
    }
    function twoRubrics() {
      serverHasRubrics([
        { id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] },
        { id: RUB2, name: 'Essay', criteria: [crit(CRIT2, 'Ideas')] },
      ]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
    }
    function rubricsNamed(first, second, more) {
      return [
        { id: RUB1, name: first, criteria: [crit(CRIT1, 'Method')] },
        { id: RUB2, name: second, criteria: [crit(CRIT2, 'Ideas')] },
      ].concat(more || []);
    }

    it('a rubric edit refused: the next save of the list sends it again', async () => {
      twoRubrics();
      server.refuseOnce('upsert_rubric');
      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay'));
      await reconnect(window.v2Queue);
      expect(server.rubrics[RUB1].name).toBe('Lab Report');

      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay (Revised)'));
      await reconnect(window.v2Queue);

      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)', 'Essay (Revised)']);
      expectOnlyRefused(window.v2Queue, ['upsert_rubric']);
    });

    it('the first of two waiting rubric saves refused: the next save sends its edit again', async () => {
      twoRubrics();
      setOnline(false);
      server.refuseOnce('upsert_rubric', p => p.p_id === RUB1);
      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay'));
      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay (Revised)'));
      await reconnect(window.v2Queue);
      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report', 'Essay (Revised)']);

      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay (Final)'));
      await reconnect(window.v2Queue);

      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)', 'Essay (Final)']);
      expectOnlyRefused(window.v2Queue, ['upsert_rubric']);
    });

    it('a rubric made while a refused save waited is not deleted by the save after', async () => {
      twoRubrics();
      setOnline(false);
      var made = { id: 'rubLOCAL9', name: 'Debate', criteria: [crit('critLOCAL9', 'Evidence')] };
      saveRubrics(CID, rubricsNamed('Lab Report', 'Essay', [made]));
      server.refuseOnce('upsert_rubric', p => p.p_id === RUB1);
      saveRubrics(CID, rubricsNamed('Lab Report (Revised)', 'Essay', [structuredClone(made)]));
      await reconnect(window.v2Queue);
      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report', 'Essay', 'Debate']);

      var list = structuredClone(getRubrics(CID));
      expect(_isUuid(list[2].id)).toBe(true);
      list[1].name = 'Essay (Revised)';
      saveRubrics(CID, list);
      await reconnect(window.v2Queue);

      expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)', 'Essay (Revised)', 'Debate']);
      expect(server.count('delete_rubric')).toBe(0);
      expectOnlyRefused(window.v2Queue, ['upsert_rubric']);
    });

    it('a learning-map edit refused: the next save sends it again, and deletes nothing it holds', async () => {
      serverHasMap();
      _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
      setOnline(false);
      var first = structuredClone(getLearningMap(CID));
      first.competencyGroups.push({ id: 'grpL9', name: 'Communicating' });
      saveLearningMap(CID, first);
      server.refuseOnce('upsert_section');
      var second = structuredClone(getLearningMap(CID));
      second.sections[0].name = 'Questioning and Predicting';
      saveLearningMap(CID, second);
      await reconnect(window.v2Queue);
      expect(server.names('section')).toEqual(['Questioning']);
      expect(server.names('group')).toEqual(['Communicating', 'Thinking']);

      var third = structuredClone(getLearningMap(CID));
      third.subjects[0].name = 'Science 8';
      saveLearningMap(CID, third);
      await reconnect(window.v2Queue);

      expect(server.names('section')).toEqual(['Questioning and Predicting']);
      expect(server.names('subject')).toEqual(['Science 8']);
      expect(server.names('group')).toEqual(['Communicating', 'Thinking']);
      expect(server.count('delete_competency_group')).toBe(0);
      expectOnlyRefused(window.v2Queue, ['upsert_section']);
    });

    it('a category list refused: the next save sends the whole list', async () => {
      server.categories = [{ id: CAT1, name: 'Tests', weight: 100 }];
      seed('categories', [{ id: CAT1, name: 'Tests', weight: 100, displayOrder: 0 }]);
      _rememberServerState('categories', CID, structuredClone(_cache.categories[CID]));
      setOnline(false);
      server.refuseOnce('save_categories');
      saveCategories(CID, [{ id: CAT1, name: 'Tests and Quizzes', weight: 100, displayOrder: 0 }]);
      await reconnect(window.v2Queue);
      expect(server.categories.map(c => c.name)).toEqual(['Tests']);

      // The same list again: sent, because the server never took it.
      saveCategories(CID, [{ id: CAT1, name: 'Tests and Quizzes', weight: 100, displayOrder: 0 }]);
      await reconnect(window.v2Queue);

      expect(server.categories.map(c => c.name)).toEqual(['Tests and Quizzes']);
      expectOnlyRefused(window.v2Queue, ['save_categories']);
    });

    /* Two saves refused, one after the other, while an earlier save of the
       list is still on its way. The baseline was put back for the first and
       not for the second (only an earlier save than the one already put back
       for was), so it said the server held the second's edit, and no later
       save sent it. Each save now remembers which saves the baseline before it
       took as landed, and a refused save puts the baseline back to that one
       (shared/data-list-saves.js, _listSaveSettled). */
    describe('a second save refused while another is still on its way', () => {
      // The outbox at its limit: a write is refused, and nothing reaches the failed list. Filling it
      // writes the whole list 500 times, which is slow on a busy machine: those tests get FULL ms.
      const FULL = 30000;
      function fillOutbox() {
        var ids = [];
        for (var i = 0; window.v2Queue.stats().queued < window.v2Queue.MAX_ENTRIES; i++) {
          var id = 'bbbbbbbb-0000-4000-8000-' + String(i).padStart(12, '0');
          ids.push(window.v2Queue.enqueue('upsert_score', { p_enrollment_id: id, p_assessment_id: id, p_value: 1 }).id);
        }
        return ids;
      }
      // The writes that filled it have gone.
      function makeRoom(ids) {
        ids.forEach(id => window.v2Queue.remove(id));
      }

      it(
        'rubrics, the outbox full: a later save sends both edits',
        async () => {
          twoRubrics();
          setOnline(false);
          saveRubrics(CID, rubricsNamed('Lab Report 2', 'Essay')); // waits in the outbox
          var filler = fillOutbox();
          saveRubrics(CID, rubricsNamed('Lab Report 3', 'Essay')); // refused
          await settle();
          saveRubrics(CID, rubricsNamed('Lab Report 3', 'Essay 2')); // refused
          await settle();
          expect(stored().filter(e => e.endpoint === 'upsert_rubric').length).toBe(1);

          makeRoom(filler);
          var third = { id: 'rubLOCAL9', name: 'Debate', criteria: [crit('critLOCAL9', 'Evidence')] };
          saveRubrics(CID, rubricsNamed('Lab Report 3', 'Essay 2', [third]));
          await reconnect(window.v2Queue);

          expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report 3', 'Essay 2', 'Debate']);
          expectAllLanded(window.v2Queue);
        },
        FULL,
      );

      it('rubrics, the server refusing: a later save sends both edits', async () => {
        twoRubrics();
        // A save that stays out: its new criterion's id is a long time being read back.
        server.readTurns = 400;
        var first = rubricsNamed('Lab Report', 'Essay');
        first[0].criteria.push(crit('critLOCAL8', 'Plan'));
        saveRubrics(CID, first);
        await window.v2Queue.flush();
        await settle(2);
        server.readTurns = 0;

        var third = { id: 'rubLOCAL9', name: 'Debate', criteria: [crit('critLOCAL9', 'Evidence')] };
        server.refuseOnce('upsert_rubric', p => p.p_name === 'Debate');
        saveRubrics(CID, structuredClone(getRubrics(CID)).concat([third]));
        await window.v2Queue.flush();
        await settle(2);
        var list = structuredClone(getRubrics(CID));
        list[1].name = 'Essay 2';
        server.refuseOnce('upsert_rubric', p => p.p_name === 'Essay 2');
        saveRubrics(CID, list);
        await window.v2Queue.flush();
        await settle(2);
        // The second save sent the new rubric again, and its own edit was refused.
        expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report', 'Essay', 'Debate']);

        saveRubrics(CID, structuredClone(getRubrics(CID)));
        for (var i = 0; i < 4; i++) {
          await reconnect(window.v2Queue);
          await settle(500);
        }

        expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report', 'Essay 2', 'Debate']);
        expect(window.v2Queue.stats().queued).toBe(0);
        expect(server.keysReused).toEqual([]);
      });

      it(
        'the learning map, the outbox full: a later save sends both edits',
        async () => {
          serverHasMap();
          _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
          setOnline(false);
          var map = structuredClone(getLearningMap(CID));
          map.competencyGroups[0].name = 'Thinking 2';
          saveLearningMap(CID, structuredClone(map)); // waits in the outbox
          var filler = fillOutbox();
          map.sections[0].name = map.sections[0].shortName = 'Questioning 2';
          saveLearningMap(CID, structuredClone(map)); // refused
          await settle();
          map.sections[0].tags[0].label = map.sections[0].tags[0].name = 'Ask 2';
          saveLearningMap(CID, structuredClone(map)); // refused
          await settle();

          makeRoom(filler);
          map.competencyGroups[0].name = 'Thinking 3';
          saveLearningMap(CID, structuredClone(map));
          await reconnect(window.v2Queue);

          expect(server.names('group')).toEqual(['Thinking 3']);
          expect(server.names('section')).toEqual(['Questioning 2']);
          expect(server.names('tag')).toEqual(['Ask 2']);
          expectAllLanded(window.v2Queue);
        },
        FULL,
      );

      it(
        'categories, the outbox full: a later save sends the whole list',
        async () => {
          var cat = (name, weight) => ({ id: CAT1, name: name, weight: weight, displayOrder: 0 });
          server.categories = [{ id: CAT1, name: 'Tests', weight: 60 }];
          seed('categories', [cat('Tests', 60)]);
          _rememberServerState('categories', CID, [cat('Tests', 60)]);
          setOnline(false);
          saveCategories(CID, [cat('Tests', 50)]); // waits in the outbox
          var filler = fillOutbox();
          saveCategories(CID, [cat('Tests', 40)]); // refused
          await settle();
          saveCategories(CID, [cat('Unit Tests', 40)]); // refused
          await settle();

          makeRoom(filler);
          saveCategories(CID, [cat('Unit Tests', 40)]);
          await reconnect(window.v2Queue);

          expect(server.categories.map(c => [c.name, Number(c.weight)])).toEqual([['Unit Tests', 40]]);
          expect(window.v2Queue.stats().queued).toBe(0);
          expect(window.v2Queue.deadLetter()).toEqual([]);
        },
        FULL,
      );
    });
  });

  /* upsert_rubric leaves out a competency the server does not have yet, and
     the rubric is sent again when it lands (_resendRubricLinks). The baseline
     a save leaves must not say the server already has that link. */
  describe('a rubric linked to a competency whose create still waits', () => {
    function addPlanStandard() {
      serverHasMap();
      _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
      var map = structuredClone(getLearningMap(CID));
      map.sections.push({
        id: 'stdL2',
        subject: SUB1,
        name: 'Planning',
        shortName: 'Planning',
        tags: [{ id: 'stdL2', label: 'Plan', subject: SUB1, name: 'Plan', shortName: 'Plan' }],
      });
      saveLearningMap(CID, map);
    }
    // Back online. The rubrics are sent again on a 0 ms timer set when the
    // competency lands (_resendRubricLinks). A timer of this test's own, set
    // after it, fires after it: waiting by turns of the event loop instead
    // passed on a slow machine and failed on a fast one.
    async function landEverything() {
      await reconnect(window.v2Queue);
      await new Promise(resolve => setTimeout(resolve, 0));
      await reconnect(window.v2Queue);
      var planId = Object.keys(server.rows.tag).find(id => server.rows.tag[id].name === 'Plan');
      expect(_isUuid(planId)).toBe(true);
      return planId;
    }

    it('a rubric the server has: its criterion gets the link when the competency lands', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      setOnline(false);
      addPlanStandard();
      var linked = Object.assign(crit(CRIT1, 'Method'), { tagIds: ['stdL2'] });
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [linked] }]);

      var planId = await landEverything();

      expect(server.rubrics[RUB1].criteria[0].linked).toEqual([planId]);
      expectAllLanded(window.v2Queue);
    });

    // Found and not fixed here (it failed before this change too): a NEW rubric
    // linked to a competency made in the same offline spell. The rubric's create
    // lands before the competency's; the page then takes the server's copy of
    // the rubric, which has no link, over its own (_persistRubricsToCanonical,
    // the read-back after an insert), so there is no link left to send when the
    // competency lands. Follow-up: the read-back keeps a link the server does
    // not have yet. Then this becomes a plain `it`. A new criterion on a rubric
    // the server has loses its link the same way when the competency lands
    // after the criterion's id has been read back: pinned in the next describe.
    it.fails('a new rubric: it gets the link when the competency lands', async () => {
      seed('rubrics', []);
      _rememberServerState('rubrics', CID, []);
      setOnline(false);
      addPlanStandard();
      saveRubrics(CID, [
        { id: 'rubLOCAL5', name: 'Fair Test', tagIds: ['stdL2'], criteria: [crit('critLOCAL5', 'Variables')] },
      ]);

      var planId = await landEverything();

      expect(serverRubrics().map(r => [r.name, r.linked])).toEqual([['Fair Test', [planId]]]);
      expectAllLanded(window.v2Queue);
    });
  });

  /* upsert_rubric answers with the rubric's id only; a new criterion's id is
     read back from the rubric tables, which takes several round trips
     (_resolveRubricCriteria). Until it returns, the criterion's create has
     landed and its id is still local. A save made in that time took the
     landed create's entry id as its own, so it went out under a key the
     server had already answered, and the server answered it again with the
     first answer: the edit never landed, with nothing waiting and nothing
     failed. Before saves were handed over at once, a save waited for the one
     before it, read-back and all.

     The rule: such a save is its own entry, naming the criterion by its local
     id. It is in the outbox at once and waits there for the read-back, which
     gives it the criterion's id, as a write waits for a create. */
  describe('a rubric saved again while a new criterion’s id is still being read back', () => {
    // Everything goes, however long the read-back takes, and what it frees goes too.
    async function landAll() {
      for (var i = 0; i < 4; i++) {
        await reconnect(window.v2Queue);
        await new Promise(resolve => setTimeout(resolve, 0));
        await settle(60);
      }
    }
    function newCriterion(tagIds) {
      return Object.assign(crit('critLOCAL7', 'Plan'), { tagIds: tagIds || [] });
    }

    // The teacher's steps: offline, add a competency; open a rubric the server
    // has, add a criterion linked to that competency, save; reconnect. The
    // competency lands while the criterion is read back, and the rubric is
    // sent again for the link (_resendRubricLinks).
    it.each([1, 2, 3, 5, 9])(
      'the link to a competency that lands meanwhile reaches the server (a read takes %i turns)',
      async turns => {
        serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
        _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
        serverHasMap();
        _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
        setOnline(false);
        var map = structuredClone(getLearningMap(CID));
        map.sections.push({
          id: 'stdL2',
          subject: SUB1,
          name: 'Planning',
          shortName: 'Planning',
          tags: [{ id: 'stdL2', label: 'Plan', subject: SUB1, name: 'Plan', shortName: 'Plan' }],
        });
        saveLearningMap(CID, map);
        saveRubrics(CID, [
          { id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion(['stdL2'])] },
        ]);
        server.readTurns = turns;

        await landAll();

        var planId = Object.keys(server.rows.tag).find(id => server.rows.tag[id].name === 'Plan');
        expect(server.rubrics[RUB1].criteria.map(c => [c.name, c.linked])).toEqual([
          ['Method', []],
          ['Plan', [planId]],
        ]);
        expect(getRubrics(CID)[0].criteria.map(c => [c.name, c.tagIds])).toEqual([
          ['Method', []],
          ['Plan', [planId]],
        ]);
        expectAllLanded(window.v2Queue);
      },
    );

    // Not fixed here (the link was lost before this change too): the same
    // steps, with the competency landing AFTER the read-back has returned. The
    // page takes the server's copy of the rubric, which has no link, over its
    // own (the read-back after a criterion is inserted), so there is no link
    // left to send when the competency lands. The same loss as a new rubric's,
    // pinned above. Follow-up: the read-back keeps a link the server does not
    // have yet. Then this becomes a plain `it`.
    it.fails('a new criterion: it gets the link when the competency lands after the read-back', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      serverHasMap();
      _rememberServerState('learningMaps', CID, structuredClone(_cache.learningMaps[CID]));
      setOnline(false);
      var map = structuredClone(getLearningMap(CID));
      map.sections.push({
        id: 'stdL2',
        subject: SUB1,
        name: 'Planning',
        shortName: 'Planning',
        tags: [{ id: 'stdL2', label: 'Plan', subject: SUB1, name: 'Plan', shortName: 'Plan' }],
      });
      saveLearningMap(CID, map);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion(['stdL2'])] }]);
      // The competency's folder is lost on its way once, so it lands a pass later than the rubric.
      server.dropOnce('upsert_section');

      await landAll();

      var planId = Object.keys(server.rows.tag).find(id => server.rows.tag[id].name === 'Plan');
      expect(_isUuid(planId)).toBe(true);
      expectAllLanded(window.v2Queue);
      expect(server.rubrics[RUB1].criteria.map(c => [c.name, c.linked])).toEqual([
        ['Method', []],
        ['Plan', [planId]],
      ]);
    });

    it.each([1, 3, 9])(
      'online, an edit made before the read-back returns lands, and the criterion is the same row (a read takes %i turns)',
      async turns => {
        serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
        _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
        server.readTurns = turns;
        saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
        await window.v2Queue.flush();
        await settle(2);
        // The criterion is on the server; this page does not know its id yet.
        var made = server.rubrics[RUB1].criteria[1].id;
        expect(_isUuid(made)).toBe(true);
        expect(getRubrics(CID)[0].criteria[1].id).toBe('critLOCAL7');

        var edited = structuredClone(getRubrics(CID));
        edited[0].name = 'Lab Report (Revised)';
        edited[0].criteria[1].name = 'Plan and Predict';
        saveRubrics(CID, edited);
        // In the outbox at once, as its own entry, waiting for the criterion's id.
        var waits = stored().filter(e => e.endpoint === 'upsert_rubric');
        expect(waits.map(e => e.payload.p_name)).toEqual(['Lab Report (Revised)']);
        expect(waits[0].blocked_on).toEqual(['critLOCAL7']);

        await landAll();

        expect(server.rubrics[RUB1].name).toBe('Lab Report (Revised)');
        expect(server.rubrics[RUB1].criteria.map(c => [c.id, c.name])).toEqual([
          [CRIT1, 'Method'],
          [made, 'Plan and Predict'],
        ]);
        expect(getRubrics(CID)[0].criteria.map(c => c.id)).toEqual([CRIT1, made]);
        expectAllLanded(window.v2Queue);
      },
    );

    // The page closes while the id is being read back. The create has landed and
    // its entry is gone; the edit waits in the outbox, naming the criterion by a
    // local id. The next page reads the id back itself. Before, it forgot the
    // create and let the edit go with the local id in it, which the server refuses.
    it('the page closes mid read-back: the next page reads the id back, and the edit that waited lands', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      server.readsHang = true;
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      await window.v2Queue.flush();
      await settle(2);
      var made = server.rubrics[RUB1].criteria[1].id;
      var edited = structuredClone(getRubrics(CID));
      edited[0].criteria[1].name = 'Plan and Predict';
      saveRubrics(CID, edited);
      expect(stored().map(e => [e.endpoint, e.blocked_on])).toEqual([['upsert_rubric', ['critLOCAL7']]]);

      var queue = reloadPage();
      server.readsHang = false;
      // Still offline: the edit goes on waiting, and is not let go with the local id.
      await settle();
      expect(stored().map(e => [e.endpoint, e.blocked_on])).toEqual([['upsert_rubric', ['critLOCAL7']]]);
      for (var i = 0; i < 3; i++) {
        await reconnect(queue);
        await settle(30);
      }

      expect(server.rubrics[RUB1].criteria.map(c => [c.id, c.name])).toEqual([
        [CRIT1, 'Method'],
        [made, 'Plan and Predict'],
      ]);
      expect(getRubrics(CID)[0].criteria.map(c => c.id)).toEqual([CRIT1, made]);
      expectAllLanded(queue);
    });

    // The review's steps: offline, make a rubric, rename it, reconnect, and close
    // the tab after the create lands and before the read-back returns.
    it('a new rubric renamed offline, the page closed mid read-back: the rename lands, and no local id is sent', async () => {
      seed('rubrics', []);
      _rememberServerState('rubrics', CID, []);
      setOnline(false);
      saveRubrics(CID, [{ id: 'rubLOCAL7', name: 'Fair Test', criteria: [newCriterion()] }]);
      saveRubrics(CID, [{ id: 'rubLOCAL7', name: 'Fair Test (Revised)', criteria: [newCriterion()] }]);
      server.readsHang = true;
      setOnline(true);
      window.v2Queue.flush();
      await settle(4);
      expect(serverRubrics().map(r => r.name)).toEqual(['Fair Test']);
      // The rename waits for the criterion's id; the rubric's it already has.
      expect(stored().map(e => [e.payload.p_id, e.blocked_on])).toEqual([[serverRubrics()[0].id, ['critLOCAL7']]]);

      var queue = reloadPage();
      server.readsHang = false;
      for (var i = 0; i < 3; i++) {
        await reconnect(queue);
        await settle(30);
      }

      expect(serverRubrics().map(r => [r.name, r.criteria.map(c => c.name)])).toEqual([
        ['Fair Test (Revised)', ['Plan']],
      ]);
      expect(getRubrics(CID)[0].criteria.every(c => _isUuid(c.id))).toBe(true);
      expectAllLanded(queue);
    });

    // The review's steps (PR #2634, item 2): add a criterion and save; edit the
    // rubric again; reconnect on a connection that drops one of the reads; reload.
    // The read used to give up: the edit that waited went to the failed list, and
    // the next page load emptied that list with it in it. The server kept "Lab
    // Report", the device showed "Lab Report 2", and nothing said so.
    it('a read-back lost on a dropped connection is tried again: the edit that waited lands, after a reload', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      setOnline(false);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report 2', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      await settle();
      server.readsFail = 1;
      // One send, and the page closes before the outbox sends again.
      setOnline(true);
      await window.v2Queue.flush();
      await settle(30);
      // The edit waits on in the outbox, where the sync dot counts it; nothing is on the failed list.
      expect(server.rubrics[RUB1].name).toBe('Lab Report');
      expect(stored().map(e => [e.payload.p_name, e.blocked_on])).toEqual([['Lab Report 2', ['critLOCAL7']]]);
      expect(window.v2Queue.deadLetter()).toEqual([]);

      var queue = reloadPage();
      for (var i = 0; i < 3; i++) {
        await reconnect(queue);
        await settle(30);
      }

      expect(server.rubrics[RUB1].name).toBe('Lab Report 2');
      var made = server.rubrics[RUB1].criteria[1].id;
      expect(server.rubrics[RUB1].criteria.map(c => [c.id, c.name])).toEqual([
        [CRIT1, 'Method'],
        [made, 'Plan'],
      ]);
      expect(getRubrics(CID)[0].criteria.map(c => c.id)).toEqual([CRIT1, made]);
      expectAllLanded(queue);
    });

    it('a read-back lost on a dropped connection is tried again in the same page', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      setOnline(false);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report 2', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      await settle();
      server.readsFail = 2;
      for (var i = 0; i < 4; i++) {
        await reconnect(window.v2Queue);
        await settle(30);
      }

      expect(server.rubrics[RUB1].name).toBe('Lab Report 2');
      expect(server.rubrics[RUB1].criteria.map(c => c.name)).toEqual(['Method', 'Plan']);
      expect(getRubrics(CID)[0].criteria.every(c => _isUuid(c.id))).toBe(true);
      expectAllLanded(window.v2Queue);
    });

    // The create was refused, and the page closed before it heard: there is no
    // row to read back, so the record is forgotten as before.
    it('the page closes on a create the server refused: nothing is read back', async () => {
      serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
      _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
      setOnline(false);
      saveRubrics(CID, [{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method'), newCriterion()] }]);
      await settle();
      // As the outbox leaves a refused entry: on the failed list, and out of the queue.
      var q = JSON.parse(localStorage.getItem('fv-sync-queue-v1'));
      localStorage.setItem('fv-sync-dead-letter-v1', JSON.stringify(q.entries));
      localStorage.setItem('fv-sync-queue-v1', JSON.stringify({ entries: [] }));

      reloadPage();
      await settle();

      expect(_pendingCreateFor('criterion', 'critLOCAL7')).toBeFalsy();
    });

    it('a new rubric: an edit made before its criterion’s id is read back lands on the same rows', async () => {
      seed('rubrics', []);
      _rememberServerState('rubrics', CID, []);
      server.readTurns = 3;
      saveRubrics(CID, [{ id: 'rubLOCAL7', name: 'Fair Test', criteria: [newCriterion()] }]);
      await window.v2Queue.flush();
      await settle(2);
      var rubricId = Object.keys(server.rubrics)[0];
      var made = server.rubrics[rubricId].criteria[0].id;
      expect(getRubrics(CID)[0].id).toBe(rubricId);
      expect(getRubrics(CID)[0].criteria[0].id).toBe('critLOCAL7');

      var edited = structuredClone(getRubrics(CID));
      edited[0].criteria[0].name = 'Plan and Predict';
      saveRubrics(CID, edited);
      await landAll();

      expect(serverRubrics().map(r => [r.id, r.name, r.criteria.map(c => [c.id, c.name])])).toEqual([
        [rubricId, 'Fair Test', [[made, 'Plan and Predict']]],
      ]);
      expectAllLanded(window.v2Queue);
    });
  });

  /* The baseline moved at hand-over is the one the next save reads. */
  it('online, a new rubric saved and edited back to back: each sent once, and an unchanged list sends nothing', async () => {
    seed('rubrics', []);
    _rememberServerState('rubrics', CID, []);
    saveRubrics(CID, [{ id: 'rubLOCAL1', name: 'Lab Report', criteria: [crit('critLOCAL1', 'Method')] }]);
    saveRubrics(CID, [{ id: 'rubLOCAL1', name: 'Lab Report (Revised)', criteria: [crit('critLOCAL1', 'Method')] }]);
    await reconnect(window.v2Queue);
    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)']);
    expect(server.count('upsert_rubric')).toBe(2);

    saveRubrics(CID, structuredClone(getRubrics(CID)));
    await reconnect(window.v2Queue);

    expect(server.count('upsert_rubric')).toBe(2);
    expectAllLanded(window.v2Queue);
  });

  /* After a rubric is inserted the page reads the class's rubrics back. With
     another save of the list still on its way, that copy is behind it. */
  it('an edit still on its way is not undone by the read-back after a new rubric lands', async () => {
    serverHasRubrics([{ id: RUB1, name: 'Lab Report', criteria: [crit(CRIT1, 'Method')] }]);
    _rememberServerState('rubrics', CID, structuredClone(_cache.rubrics[CID]));
    server.dropOnce('upsert_rubric', p => p.p_id === RUB1);
    var edited = { id: RUB1, name: 'Lab Report (Revised)', criteria: [crit(CRIT1, 'Method')] };
    saveRubrics(CID, [edited]);
    var list = [
      structuredClone(edited),
      { id: 'rubLOCAL7', name: 'Debate', criteria: [crit('critLOCAL7', 'Evidence')] },
    ];
    saveRubrics(CID, list);
    await settle(5);

    // The new rubric has landed and been read back; the edit has not arrived yet.
    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report', 'Debate']);
    expect(getRubrics(CID).map(r => r.name)).toEqual(['Lab Report (Revised)', 'Debate']);

    await reconnect(window.v2Queue);
    expect(serverRubrics().map(r => r.name)).toEqual(['Lab Report (Revised)', 'Debate']);
    expect(getRubrics(CID).map(r => r.name)).toEqual(['Lab Report (Revised)', 'Debate']);
    // And the baseline is what the server holds: the same list again sends nothing.
    var sent = server.count('upsert_rubric');
    saveRubrics(CID, structuredClone(getRubrics(CID)));
    await reconnect(window.v2Queue);
    expect(server.count('upsert_rubric')).toBe(sent);
    expectAllLanded(window.v2Queue);
  });

  it('online, a unit renamed twice back to back: sent in order, and an unchanged list sends nothing', async () => {
    serverHasUnits([unit(MOD1, 'Unit 1')]);
    _rememberServerState('modules', CID, structuredClone(_cache.modules[CID]));
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells')]);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells and Systems')]);
    await reconnect(window.v2Queue);
    saveModules(CID, [unit(MOD1, 'Unit 1: Cells and Systems')]);
    await reconnect(window.v2Queue);

    expect(server.calls.filter(c => c.name === 'upsert_module').map(c => c.params.p_name)).toEqual([
      'Unit 1: Cells',
      'Unit 1: Cells and Systems',
    ]);
    expectAllLanded(window.v2Queue);
  });
});
